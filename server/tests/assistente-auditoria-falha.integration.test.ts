import { randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { db } from '../src/shared/database.js';
import { logger } from '../src/shared/logger.js';
import { substituirConfiguracaoAssistenteParaTeste } from '../src/shared/assistente-config.js';
import { login } from '../src/modules/auth/auth.service.js';
import { registrarAuditoria, type DadosDeAuditoria } from '../src/modules/assistente/assistente.service.js';
import { limparValoresPublicadosParaTeste } from '../src/modules/assistente/valores-publicados.js';

// Auditoria do assistente (ajuste 5.34-b). Prova, com banco real e falha simulada, que:
//  1. registrarAuditoria() NUNCA rejeita (falha real do banco e falha simulada, inclusive valor que não é Error);
//  2. na rota, a resposta já foi entregue quando a gravação falha, nada fica sem tratamento (unhandledRejection) e o processo segue atendendo;
//  3. o log da falha leva só o NOME do erro e o resultado, nunca a mensagem (que pode trazer SQL, URL ou texto);
//  4. se o cliente ABORTAR a conexão, TODOS os caminhos gravam a linha: o de sucesso (chamada na hora) e os de erro (429 e 500 por falha do serviço),
//     que gravam em 'close' desde a 5.35. Na 5.34 os caminhos de erro gravavam em 'finish', que o Node não emite quando a resposta não chega a ser
//     escrita no socket, e a linha se perdia (medido). Sem aborto, a linha é gravada UMA só vez ('close' é emitido uma vez por resposta).
// Só dados do próprio arquivo, banco terminado em _test, valores fictícios.
vi.setConfig({ testTimeout: 90000 });

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Exige banco descartável');

const ROTA = '/api/biblioteca/assistente/pesquisa';
const app = createApp();
const senha = randomUUID();
const ESCOLA = randomUUID(), PUBLICADOR = randomUUID(), VINCULO = randomUUID();
const usuarios: string[] = [PUBLICADOR];
const tokens = new Map<string, string>();
const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const naoTratadas: unknown[] = [];
const aoNaoTratar = (e: unknown) => { naoTratadas.push(e); };

async function criar(perfil: 'professor' | 'aluno'): Promise<string> {
  const id = randomUUID();
  await db.usuario.create({ data: { id, perfil, nome: 'Pessoa fictícia', email: `${id}@example.test`, senhaHash: await bcrypt.hash(senha, 4) } });
  usuarios.push(id);
  tokens.set(id, (await login(`${id}@example.test`, senha)).token);
  return id;
}
const ligar = (extra: Parameters<typeof substituirConfiguracaoAssistenteParaTeste>[0] = {}) =>
  substituirConfiguracaoAssistenteParaTeste({ ativo: true, limitePorMinuto: 100, limitePorDia: 1000, ...extra });
const post = (id: string, corpo: object) => request(app).post(ROTA).auth(tokens.get(id)!, { type: 'bearer' }).send(corpo);
const linhas = (id: string) =>
  db.$queryRaw<{ resultado: string }[]>`SELECT resultado FROM public.assistente_auditoria WHERE usuario_id = ${id}::uuid ORDER BY ocorrida_em, id`;
const textoDe = (a: unknown[]): string => (Array.isArray(a[0]) ? (a[0] as string[]).join('?') : String((a[0] as { sql?: string })?.sql ?? a[0]));
const dados = (usuarioId: string, resultado: DadosDeAuditoria['resultado'] = 'atendida'): DadosDeAuditoria => ({
  usuarioId, papel: 'aluno', resultado, tamanhoConsulta: 10, nTermos: 2, duracaoMs: 5, nInternos: 1, nExternos: 0, versaoSinonimosId: null,
});
// Registra (sem imprimir) o que o logger recebeu.
function capturarLog() {
  const registros: unknown[][] = [];
  for (const nivel of ['error', 'warn', 'info', 'fatal', 'debug'] as const) vi.spyOn(logger, nivel).mockImplementation(((...a: unknown[]) => { registros.push(a); }) as never);
  return registros;
}

beforeAll(async () => {
  process.on('unhandledRejection', aoNaoTratar);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`INSERT INTO instituicoes (id, nome) VALUES (${ESCOLA}::uuid, 'Escola de teste da auditoria')`;
    await tx.$executeRaw`INSERT INTO usuarios (id, nome, email, senha_hash, perfil, atualizado_em) VALUES (${PUBLICADOR}::uuid, 'Professor publicador', ${`${randomUUID()}@example.test`}, 'inutilizavel', 'professor', now())`;
    await tx.$executeRaw`INSERT INTO vinculos_institucionais (id, instituicao_id, usuario_id, papel, confirmado_em, referencia_fonte) VALUES (${VINCULO}::uuid, ${ESCOLA}::uuid, ${PUBLICADOR}::uuid, 'professor', now() - interval '1 day', 'teste')`;
    await tx.$executeRaw`
      INSERT INTO biblioteca_publicacoes (id,escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
      VALUES (gen_random_uuid(),${ESCOLA}::uuid,gen_random_uuid(),${VINCULO}::uuid,gen_random_uuid(),1,'Teste','Escola de teste','1','termos',false,'Frações equivalentes na reta','','Matemática','6º ano','{}','{}')`;
  });
  limparValoresPublicadosParaTeste();
}, 120000);

afterEach(() => { substituirConfiguracaoAssistenteParaTeste(undefined); vi.restoreAllMocks(); });

afterAll(async () => {
  process.off('unhandledRejection', aoNaoTratar);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRaw`DELETE FROM public.assistente_auditoria WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM public.assistente_uso WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM biblioteca_publicacoes WHERE escola_origem = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM vinculos_institucionais WHERE instituicao_id = ${ESCOLA}::uuid`;
    await tx.$executeRaw`DELETE FROM sessoes WHERE usuario_id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM usuarios WHERE id = ANY(${usuarios}::uuid[])`;
    await tx.$executeRaw`DELETE FROM instituicoes WHERE id = ${ESCOLA}::uuid`;
  });
  await db.$disconnect();
}, 120000);

describe('registrarAuditoria(): nunca rejeita', () => {
  it('falha REAL do banco (uuid inválido, SQLSTATE 22P02): a promessa resolve e o log traz só o nome do erro e o resultado', async () => {
    const registros = capturarLog();
    await expect(registrarAuditoria(dados('isto-nao-e-um-uuid'))).resolves.toBeUndefined();
    const erro = registros.find((a) => a[1] === 'Falha ao gravar a auditoria do assistente');
    expect(erro, 'o log da falha').toBeTruthy();
    expect(Object.keys(erro![0] as object).sort()).toEqual(['erro', 'resultado']);
    expect(erro![0]).toMatchObject({ resultado: 'atendida' });
    expect(JSON.stringify(registros)).not.toContain('isto-nao-e-um-uuid'); // nem o valor que causou a falha
  });

  it('falha simulada: Error com mensagem sensível e valor que nem é Error: resolve nos dois casos; a mensagem nunca vai ao log', async () => {
    const registros = capturarLog();
    const espiao = vi.spyOn(db, '$executeRaw');
    espiao.mockRejectedValueOnce(Object.assign(new Error('connect postgresql://usuario:SEGREDO123@servidor.exemplo:5432/banco falhou'), { name: 'ErroDeConexaoFalso' }));
    await expect(registrarAuditoria(dados(randomUUID()))).resolves.toBeUndefined();
    espiao.mockRejectedValueOnce('texto solto, não é um Error');
    await expect(registrarAuditoria(dados(randomUUID(), 'erro'))).resolves.toBeUndefined();
    const falhas = registros.filter((a) => a[1] === 'Falha ao gravar a auditoria do assistente').map((a) => a[0]);
    expect(falhas).toEqual([{ erro: 'ErroDeConexaoFalso', resultado: 'atendida' }, { erro: 'desconhecido', resultado: 'erro' }]);
    const tudo = JSON.stringify(registros);
    for (const segredo of ['SEGREDO123', 'servidor.exemplo', 'texto solto']) expect(tudo).not.toContain(segredo);
  });
});

describe('rota: a gravação da auditoria falha DEPOIS de a resposta ser entregue', () => {
  it('sucesso: a resposta 200 chega antes de a gravação falhar (a rota não a espera), nada fica sem tratamento e o processo segue atendendo', async () => {
    ligar();
    const u = await criar('aluno');
    naoTratadas.length = 0;
    const registros = capturarLog();
    let tentouEm = 0, falhouEm = 0, tentativas = 0;
    const original = db.$executeRaw.bind(db);
    vi.spyOn(db, '$executeRaw').mockImplementation(((...a: unknown[]) => {
      if (!textoDe(a).includes('assistente_auditoria')) return (original as (...x: unknown[]) => unknown)(...a);
      tentativas++;
      tentouEm = Date.now();
      return pausa(400).then(() => { falhouEm = Date.now(); throw Object.assign(new Error('o banco caiu: SEGREDO-AUDITORIA'), { name: 'ErroDeBancoFalso' }); });
    }) as never);
    const r = await post(u, { busca: 'frações equivalentes' });
    const chegouEm = Date.now();
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe('interno');
    expect(tentativas).toBe(1);
    expect(falhouEm, 'a falha ainda não tinha acontecido quando a resposta chegou').toBe(0);
    await pausa(700);
    expect(falhouEm).toBeGreaterThan(chegouEm); // a gravação falhou depois de a resposta ter chegado ao cliente
    expect(tentouEm).toBeLessThanOrEqual(chegouEm + 50);
    expect(naoTratadas).toEqual([]);
    const falhas = registros.filter((a) => a[1] === 'Falha ao gravar a auditoria do assistente').map((a) => a[0]);
    expect(falhas).toEqual([{ erro: 'ErroDeBancoFalso', resultado: 'atendida' }]);
    expect(JSON.stringify(registros)).not.toContain('SEGREDO-AUDITORIA');
    // o processo continua vivo: a próxima busca é atendida e, sem o simulado, a linha é gravada
    vi.restoreAllMocks();
    const depois = await post(u, { busca: 'frações equivalentes' });
    expect(depois.status).toBe(200);
    for (let i = 0; i < 80 && (await linhas(u)).length < 1; i++) await pausa(50);
    expect((await linhas(u)).map((l) => l.resultado)).toEqual(['atendida']); // a da primeira busca (falhou) não existe; a da segunda sim
  });

  it('limite (429, gravação em "close"): a resposta 429 chega, a gravação falha sem derrubar nada', async () => {
    ligar({ limitePorMinuto: 1 });
    const u = await criar('professor');
    expect((await post(u, { busca: 'frações equivalentes' })).status).toBe(200);
    naoTratadas.length = 0;
    const registros = capturarLog();
    const original = db.$executeRaw.bind(db);
    let tentativas = 0;
    vi.spyOn(db, '$executeRaw').mockImplementation(((...a: unknown[]) => {
      if (!textoDe(a).includes('assistente_auditoria')) return (original as (...x: unknown[]) => unknown)(...a);
      tentativas++;
      return Promise.reject(Object.assign(new Error('falha simulada'), { name: 'ErroDeBancoFalso' }));
    }) as never);
    const r = await post(u, { busca: 'frações equivalentes' });
    expect(r.status).toBe(429);
    expect(r.headers['retry-after']).toBeTruthy();
    await pausa(300);
    expect(tentativas).toBeGreaterThanOrEqual(1);
    expect(naoTratadas).toEqual([]);
    expect(registros.filter((a) => a[1] === 'Falha ao gravar a auditoria do assistente').map((a) => (a[0] as { resultado: string }).resultado)).toContain('limite_minuto');
  });
});

describe('rota: o cliente ABORTA a conexão antes da resposta', () => {
  // Servidor real em porta livre e cliente cru (http.request). Uma "porta" segura a instrução de uso (a primeira do serviço) até o cliente
  // destruir o socket; só então ela é liberada e a rota segue como se nada tivesse acontecido.
  async function comAbortoDuranteOServico(u: string, soltarDepois: () => Promise<void>, abortar: boolean, falharServico = false) {
    const servidor = app.listen(0);
    const porta = (servidor.address() as AddressInfo).port;
    let chegou!: () => void, liberar!: () => void;
    const chegada = new Promise<void>((ok) => { chegou = ok; });
    const porteira = new Promise<void>((ok) => { liberar = ok; });
    const original = db.$queryRaw.bind(db);
    let segurou = false;
    vi.spyOn(db, '$queryRaw').mockImplementation(((...a: unknown[]) => {
      if (!segurou && textoDe(a).includes('INSERT INTO public.assistente_uso')) {
        segurou = true;
        chegou();
        return porteira.then(() => (original as (...x: unknown[]) => unknown)(...a));
      }
      // Falha do serviço DEPOIS do limite: a consulta dos valores publicados (primeira do serviço após a contagem) é rejeitada.
      if (falharServico && textoDe(a).includes('SELECT DISTINCT p.disciplina')) return Promise.reject(Object.assign(new Error('falha simulada do serviço: SEGREDO-SERVICO'), { name: 'ErroDeBancoFalso' }));
      return (original as (...x: unknown[]) => unknown)(...a);
    }) as never);
    const corpo = JSON.stringify({ busca: 'frações equivalentes' });
    const req = http.request({ host: '127.0.0.1', port: porta, path: ROTA, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(corpo), authorization: `Bearer ${tokens.get(u)!}` } });
    const terminou = new Promise<string>((ok) => {
      req.on('response', (res) => { res.resume(); res.on('end', () => ok('resposta ' + res.statusCode)); });
      req.on('error', () => ok('abortada'));
      req.on('close', () => ok('abortada'));
    });
    req.end(corpo);
    await chegada; // o servidor já está no meio do serviço
    if (abortar) { req.destroy(); await pausa(200); }
    liberar();
    const desfecho = await terminou;
    await pausa(1500); // tempo de sobra para qualquer gravação pendente
    await soltarDepois();
    await new Promise<void>((ok) => servidor.close(() => ok()));
    return desfecho;
  }

  it('sucesso: com o cliente abortado no meio da busca, a linha de auditoria É gravada (chamada na hora, sem depender do socket)', async () => {
    ligar();
    const u = await criar('aluno');
    const desfecho = await comAbortoDuranteOServico(u, async () => undefined, true);
    expect(desfecho).toBe('abortada');
    expect((await linhas(u)).map((l) => l.resultado)).toEqual(['atendida']);
  });

  it('controle sem aborto, caminho de limite: a linha limite_minuto é gravada (em "close")', async () => {
    ligar({ limitePorMinuto: 1 });
    const u = await criar('professor');
    expect((await post(u, { busca: 'frações equivalentes' })).status).toBe(200);
    const desfecho = await comAbortoDuranteOServico(u, async () => undefined, false);
    expect(desfecho).toBe('resposta 429');
    expect((await linhas(u)).map((l) => l.resultado).sort()).toEqual(['atendida', 'limite_minuto']);
  });

  it('limite (429) com o cliente ABORTADO antes da resposta: o uso foi contado e a linha limite_minuto É gravada (em "close")', async () => {
    ligar({ limitePorMinuto: 1 });
    const u = await criar('professor');
    expect((await post(u, { busca: 'frações equivalentes' })).status).toBe(200);
    const desfecho = await comAbortoDuranteOServico(u, async () => undefined, true);
    expect(desfecho).toBe('abortada');
    const uso = await db.$queryRaw<{ c: number }[]>`SELECT COALESCE(max(contagem), 0)::int AS c FROM public.assistente_uso WHERE usuario_id = ${u}::uuid AND janela = 'minuto'`;
    expect(uso[0]?.c).toBeGreaterThanOrEqual(2); // o limite continua contando a tentativa
    expect((await linhas(u)).map((l) => l.resultado).sort()).toEqual(['atendida', 'limite_minuto']); // exatamente uma linha de cada
  });

  it('limite (429) SEM aborto: a linha é gravada uma só vez (supertest, conexão que termina normalmente)', async () => {
    ligar({ limitePorMinuto: 1 });
    const u = await criar('professor');
    expect((await post(u, { busca: 'frações equivalentes' })).status).toBe(200);
    for (let i = 0; i < 3; i++) expect((await post(u, { busca: 'frações equivalentes' })).status).toBe(429);
    await pausa(1500);
    expect((await linhas(u)).map((l) => l.resultado).sort()).toEqual(['atendida', 'limite_minuto', 'limite_minuto', 'limite_minuto']); // três 429, três linhas
  });

  it('500 por FALHA DO SERVIÇO sem aborto: resposta 500 genérica e UMA linha "erro" (medido à parte, caminho FalhaDoAssistente)', async () => {
    ligar();
    const u = await criar('aluno');
    limparValoresPublicadosParaTeste();
    const registros = capturarLog();
    const desfecho = await comAbortoDuranteOServico(u, async () => undefined, false, true);
    expect(desfecho).toBe('resposta 500');
    expect((await linhas(u)).map((l) => l.resultado)).toEqual(['erro']);
    expect(JSON.stringify(registros)).not.toContain('SEGREDO-SERVICO'); // a mensagem do erro nunca vai ao log
  });

  it('500 por FALHA DO SERVIÇO com o cliente ABORTADO: a linha "erro" É gravada (em "close")', async () => {
    ligar();
    const u = await criar('aluno');
    limparValoresPublicadosParaTeste();
    capturarLog();
    const desfecho = await comAbortoDuranteOServico(u, async () => undefined, true, true);
    expect(desfecho).toBe('abortada');
    expect((await linhas(u)).map((l) => l.resultado)).toEqual(['erro']);
  });
});
