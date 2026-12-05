import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { Escola, pausa, sqlstate, tentar, TX, um } from './anexos.fixture.js';

// Ordem de travas e deadlocks: função L1 (anexo_travar_lote), G3 e repetição única em 40P01.
vi.setConfig({ testTimeout: 90000 });
let E: Escola;
beforeAll(async () => {
  E = await Escola.criar();
}, 60000);
afterAll(async () => {
  await E?.limpar();
  await db.$disconnect();
}, 60000);

// Dois objetos liberados de uma versão em rascunho, com IDs explícitos: um menor (lo) e um maior (hi).
async function par() {
  const { a, v } = await E.atividade();
  const x = await E.objeto('liberado');
  const y = await E.objeto('liberado');
  const [lo, hi] = x < y ? [x, y] : [y, x];
  await E.anexar(v, x, 1);
  await E.anexar(v, y, 2);
  return { a, v, lo, hi };
}
const bloquear = (id: string) => `UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual' WHERE id = '${id}'::uuid`;

// Lote em duas instruções, na ordem recebida, sem a função L1 (fora da regra).
const loteSemFuncao = (primeiro: string, segundo: string) =>
  db
    .$transaction(async (tx) => {
      await tx.$executeRawUnsafe(bloquear(primeiro));
      await pausa(1500);
      await tx.$executeRawUnsafe(bloquear(segundo));
    }, TX)
    .then(() => 'OK', sqlstate);
// Lote pela função L1: trava em ordem crescente de id qualquer que seja a ordem recebida.
const loteComFuncao = (ids: string[]) =>
  db
    .$transaction(async (tx) => {
      const travados = await tx.$queryRawUnsafe<{ anexo_travar_lote: string }[]>('SELECT anexo_travar_lote($1::uuid[])', ids);
      const ordem = travados.map((r) => r.anexo_travar_lote);
      await pausa(1500);
      await tx.$executeRawUnsafe(`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual' WHERE id = ANY($1::uuid[])`, ids);
      return ordem;
    }, TX)
    .then(
      (ordem) => ({ resultado: 'OK', ordem }),
      (e) => ({ resultado: sqlstate(e), ordem: [] as string[] }),
    );
// Submissão sem trava da atividade (como no caso D2 do ensaio): o G3 trava os objetos em ordem de id.
const submeter = async (v: string, atraso: number) => {
  await pausa(atraso);
  return tentar(() => E.enviar(v));
};

describe('anexo_travar_lote (L1) e G3', () => {
  it('D2 (ordem física crescente, IDs explícitos): lote em ordem crescente x submissão → OM009 sempre', async () => {
    const p = await par();
    const [lote, envio] = await Promise.all([loteSemFuncao(p.lo, p.hi), submeter(p.v, 500)]);
    expect([lote, envio]).toEqual(['OK', 'OM009']);
  });

  it('teste negativo: lote em ordem decrescente sem a função → um dos dois recebe 40P01', async () => {
    // O deadlock depende de tempo; sob carga o cenário é repetido (até 3 vezes) até ocorrer.
    let r: string[] = [];
    for (let tentativa = 0; tentativa < 3 && !r.includes('40P01'); tentativa++) {
      const p = await par();
      r = await Promise.all([loteSemFuncao(p.hi, p.lo), submeter(p.v, 500)]);
    }
    expect(r.filter((x) => x === '40P01')).toHaveLength(1);
  });

  it('com a função L1, IDs recebidos em ordem inversa: travados em ordem crescente, sem deadlock', async () => {
    const p = await par();
    const [lote, envio] = await Promise.all([loteComFuncao([p.hi, p.lo]), submeter(p.v, 500)]);
    expect(lote.resultado).toBe('OK');
    expect(lote.ordem).toEqual([p.lo, p.hi]);
    expect(envio).toBe('OM009');
  });

  it('lote acima de 100 objetos é recusado (OM013)', async () => {
    const ids = Array.from({ length: 101 }, () => randomUUID());
    expect(await tentar(() => db.$queryRawUnsafe('SELECT anexo_travar_lote($1::uuid[])', ids))).toBe('OM013');
    expect(await tentar(() => db.$queryRawUnsafe('SELECT anexo_travar_lote($1::uuid[])', ids.slice(0, 100)))).toBe('OK');
  });
});

describe('repetição única da transação inteira em 40P01', () => {
  // Um cenário: editar (herança com travas em ordem de id) x lote fora da regra (ordem decrescente).
  async function cenario() {
    const { a, v } = await E.atividade();
    const x = await E.objeto('quarentena');
    const y = await E.objeto('quarentena');
    const [lo, hi] = x < y ? [x, y] : [y, x];
    await E.anexar(v, x, 1);
    await E.anexar(v, y, 2);
    const prorrogar = (id: string) => `UPDATE anexo_objetos SET prazo_inspecao = prazo_inspecao + interval '1 hour' WHERE id = '${id}'::uuid`;
    const lote = db
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(prorrogar(hi));
        await pausa(1000);
        await tx.$executeRawUnsafe(prorrogar(lo)); // fora da regra: ordem decrescente
      }, TX)
      .then(() => 'OK', sqlstate);
    const editar = (async () => {
      await pausa(400);
      const tentativas: string[] = [];
      for (let i = 1; i <= 2; i++) {
        const r = await E.novaVersao(a).then(() => 'OK', sqlstate); // transação inteira desde o início
        tentativas.push(r);
        if (r !== '40P01') break; // repetição única, só em 40P01
      }
      return tentativas;
    })();
    const [resultadoLote, tentativas] = await Promise.all([lote, editar]);
    return { a, resultadoLote, tentativas };
  }

  it('editar x lote fora da regra: a segunda tentativa conclui e o estado final é consistente', async () => {
    // Quem perde o deadlock depende de qual espera completa o deadlock_timeout primeiro, e o cenário depende de tempo;
    // sob carga ele é repetido (até 3 vezes) até ocorrer um 40P01. Em todos os cenários o serviço conclui em até 2 tentativas.
    let c = await cenario();
    for (let rodada = 1; rodada < 3 && ![c.resultadoLote, ...c.tentativas].includes('40P01'); rodada++) c = await cenario();
    expect([c.resultadoLote, ...c.tentativas]).toContain('40P01');
    expect(c.tentativas.length).toBeLessThanOrEqual(2);
    expect(c.tentativas.at(-1)).toBe('OK');
    const r = um(
      await db.$queryRaw<{ ultima: number; herdados: bigint }[]>`
        SELECT t.ultima_versao AS ultima,
               (SELECT count(*) FROM versao_anexos va JOIN atividade_versoes ve ON ve.id = va.versao_id WHERE ve.atividade_id = t.id AND va.herdado_de IS NOT NULL) AS herdados
          FROM atividades t WHERE t.id = ${c.a}::uuid`,
    );
    expect([Number(r.ultima), Number(r.herdados)]).toEqual([2, 2]);
  });
});