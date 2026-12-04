import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../src/shared/database.js';
import { Escola, pausa, restricao, sqlstate, tentar, truncarDesfeito, TX, um } from './anexos.fixture.js';

// Regras da 11ª migração (anexos de versão): G1 a G5, herança, FKs compostas e corridas de linha única.
// Cada regra deve devolver o SQLSTATE próprio (OM001 a OM013) pelo cliente Prisma.
// As corridas e os TRUNCATE esperam travas de outras suítes quando os arquivos rodam em paralelo.
vi.setConfig({ testTimeout: 90000 });
let E: Escola;
let F: Escola; // segunda instituição, para o isolamento
beforeAll(async () => {
  E = await Escola.criar();
  F = await Escola.criar();
}, 60000);
afterAll(async () => {
  await E?.limpar();
  await F?.limpar();
  await db.$disconnect();
}, 60000);

const q = <T>(strings: TemplateStringsArray, ...v: unknown[]) => db.$queryRaw<T[]>(strings, ...v);

describe('G1: itens de versão', () => {
  it('anexa na versão atual em rascunho e recusa slot ocupado, slot fora de 1..5 e objeto repetido', async () => {
    const { v } = await E.atividade();
    const o1 = await E.objeto('liberado');
    const o2 = await E.objeto('liberado');
    expect(await tentar(() => E.anexar(v, o1, 1))).toBe('OK');
    let erro: unknown;
    await E.anexar(v, o2, 1).catch((e) => (erro = e));
    expect(erro).toBeDefined();
    expect(await tentar(() => Promise.reject(erro))).toBe('23505');
    expect(restricao(erro)).toBe('versao_anexos_slot_ativo');
    expect(await tentar(() => E.anexar(v, o2, 6))).toBe('23514');
    let repetido: unknown;
    await E.anexar(v, o1, 2).catch((e) => (repetido = e));
    expect(restricao(repetido)).toBe('versao_anexos_objeto_ativo');
  });

  it('repetição idempotente: a mesma chave de operação na mesma versão é recusada e não duplica', async () => {
    const { v } = await E.atividade();
    const o = await E.objeto('liberado');
    const op = randomUUID();
    await E.anexar(v, o, 1, null, op);
    let erro: unknown;
    await E.anexar(v, await E.objeto('liberado'), 2, null, op).catch((e) => (erro = e));
    expect(restricao(erro)).toBe('versao_anexos_operacao_key');
    const n = um(await q<{ n: bigint }>`SELECT count(*) AS n FROM versao_anexos WHERE versao_id = ${v}::uuid`);
    expect(Number(n.n)).toBe(1);
  });

  it('herança copia a chave de operação: repetir na versão nova encontra o item herdado', async () => {
    const { a, v } = await E.atividade();
    const op = randomUUID();
    await E.anexar(v, await E.objeto('liberado'), 1, null, op);
    const v2 = await E.novaVersao(a);
    const h = um(await q<{ operacao: string; herdado: boolean }>`SELECT operacao::text, (herdado_de IS NOT NULL) AS herdado FROM versao_anexos WHERE versao_id = ${v2}::uuid`);
    expect(h).toEqual({ operacao: op, herdado: true });
    let erro: unknown;
    await E.anexar(v2, await E.objeto('liberado'), 2, null, op).catch((e) => (erro = e));
    expect(restricao(erro)).toBe('versao_anexos_operacao_key');
  });

  it('recusa objeto bloqueado, inexistente e de outra instituição (OM004) e versão inexistente (OM002)', async () => {
    const { v } = await E.atividade();
    expect(await tentar(async () => E.anexar(v, await E.objeto('bloqueado'), 1))).toBe('OM004');
    expect(await tentar(() => E.anexar(v, randomUUID(), 1))).toBe('OM004');
    expect(await tentar(async () => E.anexar(v, await F.objeto('liberado'), 1))).toBe('OM004');
    expect(await tentar(async () => E.anexar(randomUUID(), await E.objeto('liberado'), 1))).toBe('OM002');
  });

  it('item de versão é histórico: só descrição alternativa e remoção mudam (OM001, OM003)', async () => {
    const { v } = await E.atividade();
    const i = await E.anexar(v, await E.objeto('liberado'), 1);
    expect(await tentar(() => db.$executeRaw`UPDATE versao_anexos SET alternativo = 'descrição' WHERE id = ${i}::uuid`)).toBe('OK');
    expect(await tentar(() => db.$executeRaw`UPDATE versao_anexos SET nome = 'outro' WHERE id = ${i}::uuid`)).toBe('OM003');
    expect(await tentar(() => db.$executeRaw`DELETE FROM versao_anexos WHERE id = ${i}::uuid`)).toBe('OM001');
    expect(await tentar(() => db.$executeRaw`UPDATE versao_anexos SET removido_em = now() WHERE id = ${i}::uuid`)).toBe('OK');
    expect(await tentar(() => db.$executeRaw`UPDATE versao_anexos SET alternativo = 'x' WHERE id = ${i}::uuid`)).toBe('OM003');
    expect(await tentar(() => db.$executeRaw`UPDATE versao_anexos SET removido_em = NULL WHERE id = ${i}::uuid`)).toBe('OM003');
  });

  it('rascunho substituído não aceita inserção nem alteração de item (OM002)', async () => {
    const { a, v } = await E.atividade();
    const i = await E.anexar(v, await E.objeto('liberado'), 1);
    await E.novaVersao(a);
    expect(await tentar(async () => E.anexar(v, await E.objeto('liberado'), 2))).toBe('OM002');
    expect(await tentar(() => db.$executeRaw`UPDATE versao_anexos SET alternativo = 'y' WHERE id = ${i}::uuid`)).toBe('OM002');
  });

  it('versão em análise não aceita anexo (OM002)', async () => {
    const { v } = await E.atividade();
    await E.enviar(v);
    expect(await tentar(async () => E.anexar(v, await E.objeto('liberado'), 1))).toBe('OM002');
  });

  it('dois envios simultâneos ao quinto slot: um vence e o outro recebe 23505 em versao_anexos_slot_ativo', async () => {
    const { v } = await E.atividade();
    for (let s = 1; s <= 4; s++) await E.anexar(v, await E.objeto('liberado'), s);
    const [o1, o2] = [await E.objeto('liberado'), await E.objeto('liberado')];
    const inserir = (o: string, atraso: number, mantem: number) =>
      db
        .$transaction(async (tx) => {
          await pausa(atraso);
          await tx.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome)
            VALUES (${E.id}::uuid, ${v}::uuid, ${o}::uuid, gen_random_uuid(), 5, 'quinto')`;
          await pausa(mantem);
        }, TX)
        .then(
          () => 'OK',
          (e) => (restricao(e) ? `${sqlstate(e)}:${restricao(e)}` : sqlstate(e)),
        );
    const r = await Promise.all([inserir(o1, 0, 900), inserir(o2, 250, 0)]);
    expect(r.sort()).toEqual(['23505:versao_anexos_slot_ativo', 'OK']);
    const n = um(await q<{ n: bigint }>`SELECT count(*) AS n FROM versao_anexos WHERE versao_id = ${v}::uuid AND slot = 5 AND removido_em IS NULL`);
    expect(Number(n.n)).toBe(1);
  });

  it('FKs cruzadas: direito de anexo de outra versão, proveniência incoerente e herança de outro objeto (23503)', async () => {
    const x = await E.atividade();
    const y = await E.atividade();
    const ix = await E.anexar(x.v, await E.objeto('liberado'), 1);
    const iy = await E.anexar(y.v, await E.objeto('liberado'), 1);
    await E.validar(x.v);
    const pub = await E.publicacao(x.v);
    // direito aponta para o item de outra versão: a FK composta (escola, versão, item) não encontra a linha
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO biblioteca_anexo_direitos (publicacao_id, escola_origem, versao_origem, anexo_id, credito, termos, download, copia)
        VALUES (${pub}::uuid, ${E.id}::uuid, ${x.v}::uuid, ${iy}::uuid, 'c', 't', true, true)`),
    ).toBe('23503');
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO biblioteca_anexo_direitos (publicacao_id, escola_origem, versao_origem, anexo_id, credito, termos, download, copia)
        VALUES (${pub}::uuid, ${E.id}::uuid, ${x.v}::uuid, ${ix}::uuid, 'c', 't', true, true)`),
    ).toBe('OK');
    // proveniência: atividade de destino incoerente com a versão do item
    const d = await E.atividade('derivada');
    await db.$executeRaw`INSERT INTO biblioteca_origens (atividade_derivada, escola_destino, vinculo_destino, publicacao_id, chave_operacao)
      VALUES (${d.a}::uuid, ${E.id}::uuid, ${E.vinculo}::uuid, ${pub}::uuid, gen_random_uuid())`;
    const id = await E.anexar(d.v, await E.objeto('quarentena'), 1);
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO anexo_proveniencias (anexo_destino, escola_destino, atividade_destino, versao_destino, publicacao_id, anexo_origem)
        VALUES (${id}::uuid, ${E.id}::uuid, ${y.a}::uuid, ${d.v}::uuid, ${pub}::uuid, ${ix}::uuid)`),
    ).toBe('23503');
    // herança: mesmo atividade, mas objeto diferente do item herdado
    const z = await E.atividade();
    const iz = await E.anexar(z.v, await E.objeto('liberado'), 1);
    const z2 = await E.novaVersao(z.a);
    const outro = await E.objeto('liberado');
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, herdado_de, slot, nome)
        VALUES (${E.id}::uuid, ${z2}::uuid, ${outro}::uuid, gen_random_uuid(), ${iz}::uuid, 2, 'x')`),
    ).toBe('23503');
  });

  it('remoção de item criado por transação concorrente não viola a CHECK de removido_em (G1 normaliza)', async () => {
    const { v } = await E.atividade();
    let liberaB!: () => void;
    const bTerminou = new Promise<void>((ok) => (liberaB = ok));
    let itemId = '';
    const A = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT now()`; // fixa o início da transação (now() não avança)
      await bTerminou; // o item só é confirmado depois do início desta transação
      await tx.$executeRaw`UPDATE versao_anexos SET removido_em = now() WHERE id = ${itemId}::uuid`;
    }, TX);
    await pausa(200);
    itemId = await E.anexar(v, await E.objeto('liberado'), 1);
    liberaB();
    expect(await A.then(() => 'OK', sqlstate)).toBe('OK');
    const r = um(await q<{ ok: boolean }>`SELECT (removido_em >= criado_em) AS ok FROM versao_anexos WHERE id = ${itemId}::uuid`);
    expect(r.ok).toBe(true);
  });
});

describe('herança entre versões (editar e reenviar)', () => {
  it('editar herda só os itens ativos, com mesma operação, objeto, slot e texto alternativo', async () => {
    const { a, v } = await E.atividade();
    const manter = await E.anexar(v, await E.objeto('liberado'), 1, 'texto');
    const tirar = await E.anexar(v, await E.objeto('liberado'), 2);
    await db.$executeRaw`UPDATE versao_anexos SET removido_em = now() WHERE id = ${tirar}::uuid`;
    const v2 = await E.novaVersao(a);
    const h = await q<{ herdado_de: string; alternativo: string; slot: number }>`SELECT herdado_de::text, alternativo, slot FROM versao_anexos WHERE versao_id = ${v2}::uuid AND removido_em IS NULL`;
    expect(h).toHaveLength(1);
    const herdado = um(h);
    expect(herdado.herdado_de).toBe(manter);
    expect(herdado.alternativo).toBe('texto');
    expect(Number(herdado.slot)).toBe(1);
  });

  it('reenviar: cria N+1 em rascunho, herda e passa a em_analise na mesma transação', async () => {
    const { a, v } = await E.atividade();
    await E.anexar(v, await E.objeto('liberado'), 1);
    await E.anexar(v, await E.objeto('liberado'), 2);
    const nova = await E.novaVersao(a, 'em_analise');
    const r = um(await q<{ status: string; n: bigint }>`SELECT v.status::text, (SELECT count(*) FROM versao_anexos WHERE versao_id = v.id AND removido_em IS NULL) AS n FROM atividade_versoes v WHERE v.id = ${nova}::uuid`);
    expect(r.status).toBe('em_analise');
    expect(Number(r.n)).toBe(2);
  });

  it('reenviar com item ainda em quarentena é recusado (OM009) e desfaz a nova versão inteira', async () => {
    const { a, v } = await E.atividade();
    await E.anexar(v, await E.objeto('quarentena'), 1);
    expect(await tentar(() => E.novaVersao(a, 'em_analise'))).toBe('OM009');
    const r = um(await q<{ ultima: number; versoes: bigint }>`SELECT t.ultima_versao AS ultima, (SELECT count(*) FROM atividade_versoes WHERE atividade_id = t.id) AS versoes FROM atividades t WHERE t.id = ${a}::uuid`);
    expect([Number(r.ultima), Number(r.versoes)]).toEqual([1, 1]);
  });

  it('M2: editar pula objeto bloqueado ou expurgado, e forçar a herança falha com OM004', async () => {
    const { a, v } = await E.atividade();
    const ok = await E.objeto('liberado');
    const bl = await E.objeto('liberado');
    const ex = await E.objeto('liberado');
    await E.anexar(v, ok, 1);
    const ib = await E.anexar(v, bl, 2);
    const ie = await E.anexar(v, ex, 3);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${bl}::uuid`;
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${ex}::uuid`;
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ${ex}::uuid`;
    const v2 = await E.novaVersao(a);
    const objs = (await q<{ o: string }>`SELECT objeto_id::text AS o FROM versao_anexos WHERE versao_id = ${v2}::uuid`).map((r) => r.o);
    expect(objs).toEqual([ok]);
    for (const [item, obj] of [[ib, bl], [ie, ex]]) {
      expect(
        await tentar(() => db.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, herdado_de, slot, nome)
          VALUES (${E.id}::uuid, ${v2}::uuid, ${obj}::uuid, gen_random_uuid(), ${item}::uuid, 4, 'x')`),
      ).toBe('OM004');
    }
  });

  it('herança só entre versões da mesma atividade (OM005)', async () => {
    const x = await E.atividade();
    const y = await E.atividade();
    const i = await E.anexar(x.v, await E.objeto('liberado'), 1);
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, herdado_de, slot, nome)
        SELECT instituicao_id, ${y.v}::uuid, objeto_id, gen_random_uuid(), id, 1, nome FROM versao_anexos WHERE id = ${i}::uuid`),
    ).toBe('OM005');
  });
});

describe('G2: transições do objeto', () => {
  const sobrescrito = async (o: string, antes: Date) => {
    const r = um(await q<{ ok: boolean }>`SELECT (inspecionado_em >= ${antes}) AS ok FROM anexo_objetos WHERE id = ${o}::uuid`);
    return r.ok;
  };
  const agora = async () => um(await q<{ t: Date }>`SELECT clock_timestamp() AS t`).t;

  it('transições permitidas', async () => {
    const q1 = await E.objeto();
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', inspecionado_em = now() WHERE id = ${q1}::uuid`)).toBe('OK');
    const q2 = await E.objeto();
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'formato_invalido' WHERE id = ${q2}::uuid`)).toBe('OK');
    const q3 = await E.objeto();
    expect(
      await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET lease_token = gen_random_uuid(), lease_ate = now() + interval '10 minutes', tentativas = tentativas + 1, prazo_inspecao = prazo_inspecao + interval '2 hours' WHERE id = ${q3}::uuid`),
    ).toBe('OK');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ${q2}::uuid`)).toBe('OK');
  });

  it('inspecionado_em é gravado pelo banco em toda transição para bloqueado, mesmo se o serviço enviar outro valor', async () => {
    const a = await E.objeto();
    const t1 = await agora();
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'formato_invalido' WHERE id = ${a}::uuid`;
    expect(await sobrescrito(a, t1)).toBe(true);
    const b = await E.objeto('liberado');
    const t2 = await agora();
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual', inspecionado_em = '2000-01-01' WHERE id = ${b}::uuid`;
    expect(await sobrescrito(b, t2)).toBe(true);
    const n = um(await q<{ n: bigint }>`SELECT count(*) AS n FROM anexo_objetos WHERE id IN (${a}::uuid, ${b}::uuid) AND (estado <> 'bloqueado' OR inspecionado_em IS NULL)`);
    expect(Number(n.n)).toBe(0);
  });

  it('transições proibidas devolvem OM006, OM007 ou OM008', async () => {
    const bl = await E.objeto('bloqueado');
    const lib = await E.objeto('liberado');
    const qua = await E.objeto();
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', motivo = NULL WHERE id = ${bl}::uuid`)).toBe('OM008');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'quarentena' WHERE id = ${lib}::uuid`)).toBe('OM008');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET inspecionado_em = now() WHERE id = ${lib}::uuid`)).toBe('OM008');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET inspecionado_em = now() WHERE id = ${qua}::uuid`)).toBe('OM008');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET sha256 = ${Buffer.alloc(32, 1)}::bytea WHERE id = ${qua}::uuid`)).toBe('OM007');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET bytes = 2 WHERE id = ${qua}::uuid`)).toBe('OM007');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET mime = 'text/plain' WHERE id = ${qua}::uuid`)).toBe('OM007');
    expect(await tentar(() => db.$executeRaw`DELETE FROM anexo_objetos WHERE id = ${qua}::uuid`)).toBe('OM006');
    const ex = await E.objeto('bloqueado');
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ${ex}::uuid`;
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', motivo = NULL, expurgado_em = NULL WHERE id = ${ex}::uuid`)).toBe('OM008');
    expect(await tentar(async () => E.anexar((await E.atividade()).v, ex, 1))).toBe('OM004');
  });

  it('expurgo: proibido para objeto de versão submetida ou ativo na versão mais recente; permitido só em rascunho substituído', async () => {
    const sub = await E.atividade();
    const o1 = await E.objeto('liberado');
    await E.anexar(sub.v, o1, 1);
    await E.enviar(sub.v);
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', motivo = 'retencao', expurgado_em = now() WHERE id = ${o1}::uuid`)).toBe('OM008');
    const ativ = await E.atividade();
    const o2 = await E.objeto('liberado');
    await E.anexar(ativ.v, o2, 1);
    const v2 = await E.novaVersao(ativ.a);
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', motivo = 'retencao', expurgado_em = now() WHERE id = ${o2}::uuid`)).toBe('OM008');
    await db.$executeRaw`UPDATE versao_anexos SET removido_em = now() WHERE versao_id = ${v2}::uuid AND objeto_id = ${o2}::uuid`;
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', motivo = 'retencao', expurgado_em = now() WHERE id = ${o2}::uuid`)).toBe('OK');
  });

  it('A2: liberado → bloqueado depois da validação é permitido, e o instante do bloqueio é posterior ao envio', async () => {
    const { v } = await E.atividade();
    const o = await E.objeto('liberado');
    await E.anexar(v, o, 1);
    await E.validar(v);
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${o}::uuid`)).toBe('OK');
    const r = um(await q<{ ok: boolean }>`SELECT (o.inspecionado_em > v.enviada_em) AS ok FROM anexo_objetos o, atividade_versoes v WHERE o.id = ${o}::uuid AND v.id = ${v}::uuid`);
    expect(r.ok).toBe(true);
  });
});

describe('G3: saída do rascunho', () => {
  it('recusa quarentena e bloqueado (OM009) e imagem sem texto alternativo (OM010); aceita com tudo pronto', async () => {
    const { v } = await E.atividade();
    const quar = await E.anexar(v, await E.objeto('quarentena'), 1);
    expect(await tentar(() => E.enviar(v))).toBe('OM009');
    await db.$executeRaw`UPDATE versao_anexos SET removido_em = now() WHERE id = ${quar}::uuid`;
    const bloq = await E.objeto('liberado');
    const ib = await E.anexar(v, bloq, 2);
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${bloq}::uuid`;
    expect(await tentar(() => E.enviar(v))).toBe('OM009');
    await db.$executeRaw`UPDATE versao_anexos SET removido_em = now() WHERE id = ${ib}::uuid`;
    const img = await E.anexar(v, await E.objeto('liberado', 'image/png'), 3);
    expect(await tentar(() => E.enviar(v))).toBe('OM010');
    await db.$executeRaw`UPDATE versao_anexos SET alternativo = 'Figura com duas formas' WHERE id = ${img}::uuid`;
    expect(await tentar(() => E.enviar(v))).toBe('OK');
  });

  it('atividade sem anexos segue o comportamento atual, e INSERT de versão já validada não dispara o G3', async () => {
    const { a, v } = await E.atividade('sem anexos');
    expect(await tentar(() => E.enviar(v))).toBe('OK');
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO atividade_versoes (id, atividade_id, numero, titulo, disciplina, nivel_ensino, tempo_estimado_minutos, atipicidade, descricao,
          objetivos_aprendizagem, instrucoes_aplicacao, adaptacoes_propostas, instituicao_id, status)
        SELECT gen_random_uuid(), atividade_id, 99, titulo, disciplina, nivel_ensino, 30, atipicidade, descricao, objetivos_aprendizagem, instrucoes_aplicacao,
               adaptacoes_propostas, instituicao_id, 'validada' FROM atividade_versoes WHERE atividade_id = ${a}::uuid LIMIT 1`),
    ).toBe('OK');
  });

  it('corrida entre upload e submissão: o upload termina primeiro e a submissão vê o item (OM009), sem deadlock', async () => {
    const { a, v } = await E.atividade();
    await E.anexar(v, await E.objeto('liberado'), 1);
    const quarentena = await E.objeto('quarentena');
    // Ordem de travas da proposta: atividades primeiro. O upload trava a atividade com FOR SHARE.
    const upload = db
      .$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR SHARE`;
        await pausa(900);
        await tx.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome) VALUES (${E.id}::uuid, ${v}::uuid, ${quarentena}::uuid, gen_random_uuid(), 2, 'upload')`;
      }, TX)
      .then(() => 'OK', sqlstate);
    await pausa(300);
    const envio = db
      .$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR UPDATE`; // espera o upload
        await tx.$executeRaw`UPDATE atividade_versoes SET status = 'em_analise', enviada_em = now() WHERE id = ${v}::uuid`;
      }, TX)
      .then(() => 'OK', sqlstate);
    expect(await Promise.all([upload, envio])).toEqual(['OK', 'OM009']);
    const r = um(await q<{ n: bigint; status: string }>`SELECT (SELECT count(*) FROM versao_anexos WHERE versao_id = ${v}::uuid) AS n, (SELECT status::text FROM atividade_versoes WHERE id = ${v}::uuid) AS status`);
    expect([Number(r.n), r.status]).toEqual([2, 'rascunho']);
  });
});

describe('G4: direitos e proveniência são históricos (OM011)', () => {
  it('registra, mas não altera nem apaga', async () => {
    const x = await E.atividade();
    const ix = await E.anexar(x.v, await E.objeto('liberado'), 1);
    await E.validar(x.v);
    const pub = await E.publicacao(x.v);
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO biblioteca_anexo_direitos (publicacao_id, escola_origem, versao_origem, anexo_id, credito, termos, download, copia)
        VALUES (${pub}::uuid, ${E.id}::uuid, ${x.v}::uuid, ${ix}::uuid, 'Crédito', '1', true, true)`),
    ).toBe('OK');
    expect(await tentar(() => db.$executeRaw`UPDATE biblioteca_anexo_direitos SET download = false WHERE publicacao_id = ${pub}::uuid`)).toBe('OM011');
    expect(await tentar(() => db.$executeRaw`DELETE FROM biblioteca_anexo_direitos WHERE publicacao_id = ${pub}::uuid`)).toBe('OM011');
    const d = await E.atividade('derivada');
    await db.$executeRaw`INSERT INTO biblioteca_origens (atividade_derivada, escola_destino, vinculo_destino, publicacao_id, chave_operacao)
      VALUES (${d.a}::uuid, ${E.id}::uuid, ${E.vinculo}::uuid, ${pub}::uuid, gen_random_uuid())`;
    const copia = await E.anexar(d.v, await E.objeto('quarentena'), 1);
    expect(
      await tentar(() => db.$executeRaw`INSERT INTO anexo_proveniencias (anexo_destino, escola_destino, atividade_destino, versao_destino, publicacao_id, anexo_origem)
        VALUES (${copia}::uuid, ${E.id}::uuid, ${d.a}::uuid, ${d.v}::uuid, ${pub}::uuid, ${ix}::uuid)`),
    ).toBe('OK');
    expect(await tentar(() => db.$executeRaw`UPDATE anexo_proveniencias SET copia = true WHERE anexo_destino = ${copia}::uuid`)).toBe('OM011');
    expect(await tentar(() => db.$executeRaw`DELETE FROM anexo_proveniencias WHERE anexo_destino = ${copia}::uuid`)).toBe('OM011');
  });
});

describe('G5: TRUNCATE', () => {
  const truncar = truncarDesfeito;
  it('TRUNCATE sem CASCADE em tabela referenciada: 0A000 do PostgreSQL', async () => {
    for (const t of ['anexo_objetos', 'versao_anexos', 'biblioteca_anexo_direitos']) expect(await truncar(`TRUNCATE ${t}`)).toBe('0A000');
  });
  it('TRUNCATE em tabela sem referências e TRUNCATE ... CASCADE que alcança as tabelas novas: OM012', async () => {
    expect(await truncar('TRUNCATE anexo_proveniencias')).toBe('OM012');
    expect(await truncar('TRUNCATE atividade_versoes CASCADE')).toBe('OM012');
  });
  it('os dados continuam intactos depois dos TRUNCATE recusados', async () => {
    const { v } = await E.atividade();
    await E.anexar(v, await E.objeto('liberado'), 1);
    await truncar('TRUNCATE atividade_versoes CASCADE');
    const r = um(await q<{ n: bigint }>`SELECT count(*) AS n FROM versao_anexos WHERE versao_id = ${v}::uuid`);
    expect(Number(r.n)).toBe(1);
  });
});
