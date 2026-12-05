import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { sqlstateDe } from '../src/shared/erros-banco.js';
import {
  CLASSES_DE_TRAVA,
  travarConteudoPorHash,
  travarCotaDaInstituicao,
  travarCreditoDePrazo,
  travarNotificacaoDaAtividade,
} from '../src/shared/travas.js';
import { Escola, hashDe, pausa, TX } from './anexos.fixture.js';

// Travas consultivas da fase 4: chaves distintas não se bloqueiam, a mesma chave serializa e a ordem de travas da proposta
// (atividades, depois as consultivas) não forma ciclo.
vi.setConfig({ testTimeout: 60000 });
let E: Escola;
beforeAll(async () => {
  E = await Escola.criar();
}, 60000);
afterAll(async () => {
  await E?.limpar();
  await db.$disconnect();
}, 60000);

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
// Segura a trava durante `mantem` ms e devolve quando começou a segurar e quando soltou (relógio do banco não é necessário).
async function segurar(trava: (tx: Tx) => Promise<void>, mantem: number, antes = 0) {
  await pausa(antes);
  return db.$transaction(async (tx) => {
    const pediu = Date.now();
    await trava(tx);
    const obteve = Date.now();
    await pausa(mantem);
    return { pediu, obteve, esperou: obteve - pediu };
  }, TX);
}
const hex = (s: string) => hashDe(s).toString('hex');

describe('chaves e hash', () => {
  it('cada trava usa a classe e o hashtext da proposta (confere em pg_locks)', async () => {
    const id = randomUUID();
    const sha = hashDe('conteudo-' + id);
    await db.$transaction(async (tx) => {
      await travarCotaDaInstituicao(tx, id);
      await travarNotificacaoDaAtividade(tx, id);
      await travarCreditoDePrazo(tx);
      await travarConteudoPorHash(tx, sha);
      const linhas = await tx.$queryRaw<{ classe: number; ok: boolean }[]>`
        SELECT classid::int AS classe,
               CASE classid::int
                 WHEN 7411 THEN objid::bigint = (hashtext(${id}::text)::bigint & 4294967295)
                 WHEN 7412 THEN objid::bigint = (hashtext(${id}::text)::bigint & 4294967295)
                 WHEN 7413 THEN objid::bigint = 0
                 WHEN 7414 THEN objid::bigint = (hashtext(encode(${sha}::bytea, 'hex'))::bigint & 4294967295)
               END AS ok
          FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid() AND objsubid = 2 ORDER BY classid`;
      expect(linhas.map((l) => l.classe)).toEqual([7411, 7412, 7413, 7414]);
      expect(linhas.every((l) => l.ok)).toBe(true);
    }, TX);
    expect(CLASSES_DE_TRAVA).toEqual({ COTA_INSTITUICAO: 7411, NOTIFICACAO_ATIVIDADE: 7412, CREDITO_DE_PRAZO: 7413, CONTEUDO_POR_HASH: 7414 });
  });

  it('a trava por hash recusa SHA-256 malformado', async () => {
    await expect(db.$transaction((tx) => travarConteudoPorHash(tx, 'não-é-hexadecimal'), TX)).rejects.toThrow(/SHA-256 inválido/);
    await expect(db.$transaction((tx) => travarConteudoPorHash(tx, Buffer.alloc(31)), TX)).rejects.toThrow(/SHA-256 inválido/);
  });
});

describe('serialização', () => {
  it('a mesma chave serializa (cota, notificação, crédito de prazo e hash)', async () => {
    const id = randomUUID();
    const sha = hashDe('serializa-' + id);
    const casos: [string, (tx: Tx) => Promise<void>][] = [
      ['7411', (tx) => travarCotaDaInstituicao(tx, id)],
      ['7412', (tx) => travarNotificacaoDaAtividade(tx, id)],
      ['7413', (tx) => travarCreditoDePrazo(tx)],
      ['7414', (tx) => travarConteudoPorHash(tx, sha)],
    ];
    for (const [nome, trava] of casos) {
      const [primeira, segunda] = await Promise.all([segurar(trava, 900), segurar(trava, 0, 250)]);
      expect(segunda.esperou, nome).toBeGreaterThan(400); // esperou a primeira soltar
      expect(segunda.obteve, nome).toBeGreaterThanOrEqual(primeira.obteve + 700);
    }
  });

  it('o SHA-256 como bytes e como texto hexadecimal travam a mesma chave', async () => {
    const sha = hashDe('mesma-chave-' + randomUUID());
    const [a, b] = await Promise.all([segurar((tx) => travarConteudoPorHash(tx, sha), 900), segurar((tx) => travarConteudoPorHash(tx, sha.toString('hex').toUpperCase()), 0, 250)]);
    expect(b.esperou).toBeGreaterThan(400);
    expect(b.obteve).toBeGreaterThanOrEqual(a.obteve + 700);
  });

  it('chaves distintas não se bloqueiam: outra instituição, outro hash, outra classe', async () => {
    const id = randomUUID();
    const sha = hashDe('distintas-' + id);
    const segurada = segurar((tx) => travarCotaDaInstituicao(tx, id), 1200);
    await pausa(200);
    const outras = await Promise.all([
      segurar((tx) => travarCotaDaInstituicao(tx, randomUUID()), 0), // mesma classe, outro texto
      segurar((tx) => travarNotificacaoDaAtividade(tx, id), 0), // mesmo texto, outra classe
      segurar((tx) => travarConteudoPorHash(tx, sha), 0),
      segurar((tx) => travarCreditoDePrazo(tx), 0),
    ]);
    for (const o of outras) expect(o.esperou).toBeLessThan(300);
    await segurada;
  });
});

describe('ordem de travas da proposta', () => {
  // Ordem documentada: 1) linha de atividades, 2) trava consultiva, 3) atividade_versoes, 4) anexo_objetos em ordem de id.
  const comAtividadeDepoisCota = (a: string, mantem: number, instituicao: string, modo: 'UPDATE' | 'SHARE') => async (tx: Tx) => {
    if (modo === 'UPDATE') await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR UPDATE`;
    else await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR SHARE`;
    await travarCotaDaInstituicao(tx, instituicao);
    await pausa(mantem);
  };
  const tentar = (p: Promise<unknown>) => p.then(() => 'OK', (e) => String(sqlstateDe(e)));

  it('seguindo a ordem (atividades e depois a consultiva) em todas as transações, nunca há deadlock', async () => {
    const { a } = await E.atividade();
    const r = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        tentar(db.$transaction(async (tx) => comAtividadeDepoisCota(a, 150, E.id, i % 2 ? 'UPDATE' : 'SHARE')(tx), TX)),
      ),
    );
    expect(r).toEqual(Array(6).fill('OK'));
  });

  it('contra-exemplo: a ordem invertida (consultiva e depois atividades) em uma transação gera 40P01', async () => {
    let r: string[] = [];
    for (let tentativa = 0; tentativa < 3 && !r.includes('40P01'); tentativa++) {
      const { a } = await E.atividade();
      const noOrdem = tentar(db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR UPDATE`;
        await pausa(300);
        await travarCotaDaInstituicao(tx, E.id);
      }, TX));
      const invertida = tentar(db.$transaction(async (tx) => {
        await travarCotaDaInstituicao(tx, E.id);
        await pausa(300);
        await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR UPDATE`;
      }, TX));
      r = await Promise.all([noOrdem, invertida]);
    }
    expect(r.filter((x) => x === '40P01')).toHaveLength(1);
  });
});
