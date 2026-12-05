import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { login } from '../src/modules/auth/auth.service.js';
import { executarCiclo, type DependenciasDoCiclo } from '../src/worker/ciclo.js';
import { substituirConfiguracaoParaTeste } from '../src/shared/anexos-config.js';
import { definirArmazenamentoParaTeste } from '../src/shared/anexos/armazenamento-global.js';
import { db } from '../src/shared/database.js';
import { Escola, limparEscolas, TX } from './anexos.fixture.js';
import { designar, escolaFixture, prepararTurma, titular } from './escola.fixture.js';
import { ScannerControlavel } from './scanner.controlavel.js';
import { LIMITES_DE_IMAGEM, raizEfemera, type RaizEfemera } from './worker.fixture.js';

// Rotas de anexos da etapa A2, contra o banco descartável e uma raiz de armazenamento efêmera. Roda SOZINHA (o worker de teste
// reivindica qualquer objeto em quarentena do banco): ver test:integration.
vi.setConfig({ testTimeout: 90000, hookTimeout: 90000 });
if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test')) throw new Error('Use um banco terminado em _test.');

const app = createApp();
const escola = randomUUID();
const escolaB = randomUUID();
const U = { prof: randomUUID(), prof2: randomUUID(), psi: randomUUID(), psiAntigo: randomUUID(), psiOutro: randomUUID(), admin: randomUUID(), aluno: randomUUID(), alunoFora: randomUUID(), profB: randomUUID(), alunoB: randomUUID() };
type Quem = keyof typeof U;
const tokens = new Map<Quem, string>();
let armaz: RaizEfemera;
const scanner = new ScannerControlavel();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const ATIVIDADE = { titulo: 'Atividade de anexos', disciplina: 'Ciências', nivelEnsino: '5º Ano', tempoEstimadoMinutos: 30, atipicidade: 'tea', descricao: 'Descrição', objetivosAprendizagem: ['Observar'], instrucoesAplicacao: ['Comparar'], adaptacoesPropostas: ['Apoio'] };
const unico = (rotulo = 'conteúdo') => Buffer.from(`${rotulo} ${randomUUID()}`);
const como = (quem: Quem, req: request.Test, onde = escola) => req.set('X-Instituicao-Id', onde).auth(tokens.get(quem)!, { type: 'bearer' });
const dep = (): DependenciasDoCiclo => ({ db, armazenamento: armaz.armazenamento, scanner, limitesDeImagem: LIMITES_DE_IMAGEM, timeoutDoScannerMs: 5000, tentativasMax: 5, recuoBaseMs: 1000, recuoMaxMs: 8000 });

beforeAll(async () => {
  armaz = await raizEfemera();
  definirArmazenamentoParaTeste(armaz.armazenamento);
  const senha = randomUUID();
  const hash = await bcrypt.hash(senha, 4);
  const perfil = (q: string) => (q.startsWith('prof') ? 'professor' : q.startsWith('psi') ? 'psicologo' : q === 'admin' ? 'admin' : 'aluno');
  for (const [q, id] of Object.entries(U)) {
    await db.usuario.create({ data: { id, nome: `Participante ${q}`, email: `${id}@example.test`, senhaHash: hash, perfil: perfil(q) } });
    tokens.set(q as Quem, (await login(`${id}@example.test`, senha)).token);
  }
  await escolaFixture(escola, [U.prof, U.prof2, U.psi, U.psiAntigo, U.psiOutro, U.admin, U.aluno, U.alunoFora]);
  await escolaFixture(escolaB, [U.profB, U.alunoB]);
}, 120000);
afterAll(async () => {
  scanner.liberar();
  await limparEscolas([escola, escolaB], Object.values(U));
  await armaz?.remover();
  definirArmazenamentoParaTeste(undefined);
  substituirConfiguracaoParaTeste(undefined);
  await db.$disconnect();
}, 120000);

async function novaAtividade(quem: Quem = 'prof') {
  const r = await como(quem, request(app).post('/api/atividades')).send(ATIVIDADE);
  expect(r.status).toBe(201);
  return r.body.data as { id: string; versaoId: string };
}
function enviar(quem: Quem, versaoId: string, o: { operacao?: string; nome?: string; tipo?: string; conteudo?: Buffer } = {}) {
  return como(quem, request(app).post(`/api/versoes/${versaoId}/anexos`))
    .field('operacao', o.operacao ?? randomUUID())
    .attach('arquivo', o.conteudo ?? unico(), { filename: o.nome ?? 'material.txt', contentType: o.tipo ?? 'text/plain' });
}
const lista = (quem: Quem, versaoId: string) => como(quem, request(app).get(`/api/versoes/${versaoId}/anexos`));
async function criarItem(versaoId: string, o: Parameters<typeof enviar>[2] = {}, quem: Quem = 'prof') {
  const r = await enviar(quem, versaoId, o);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as { id: string; nome: string; mime: string; bytes: number; estado: string; alternativo: string | null; slot: number; operacao: string };
}
// Antecipa o prazo dos objetos desta escola e roda o worker real (A1) até a fila esvaziar.
async function liberarFila() {
  await db.$executeRaw`UPDATE anexo_objetos SET prazo_inspecao = now() - interval '10 years' WHERE instituicao_id IN (${escola}::uuid, ${escolaB}::uuid) AND estado = 'quarentena'`;
  for (let i = 0; i < 30; i++) if ((await executarCiclo(dep())).resultado === 'ocioso') return;
}
const objetoDe = async (itemId: string) =>
  (await db.$queryRaw<{ id: string; estado: string; motivo: string | null; bytes: number; prazo: Date; criado: Date }[]>`SELECT o.id, o.estado, o.motivo, o.bytes, o.prazo_inspecao AS prazo, o.criado_em AS criado FROM anexo_objetos o JOIN versao_anexos va ON va.objeto_id = o.id WHERE va.id = ${itemId}::uuid`)[0]!;
const forcarEstado = (objetoId: string, estado: 'bloqueado' | 'liberado', motivo: string | null = 'revisao_manual') =>
  db.$executeRaw`UPDATE anexo_objetos SET estado = ${estado}, motivo = ${motivo}, lease_token = NULL, lease_ate = NULL, inspecionado_em = now() WHERE id = ${objetoId}::uuid`;
const arquivos = async (sub: string) => (await readdir(path.join(armaz.raiz, sub))).sort();
const contarObjetos = async () => Number((await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM anexo_objetos WHERE instituicao_id = ${escola}::uuid`)[0]!.n);
const usoDaEscola = async () => Number((await db.$queryRaw<{ n: bigint }[]>`SELECT coalesce(sum(bytes), 0) AS n FROM anexo_objetos WHERE instituicao_id = ${escola}::uuid AND estado <> 'expurgado'`)[0]!.n);
async function submeter(a: { id: string; versaoId: string }) {
  const r = await como('prof', request(app).patch(`/api/atividades/${a.id}/enviar-curadoria`)).send({ versaoId: a.versaoId });
  return r;
}

describe('CORS', () => {
  it('expõe Retry-After ao navegador (resposta a uma origem permitida)', async () => {
    const origem = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
    const r = await request(app).get('/api/health').set('Origin', origem);
    expect(r.headers['access-control-expose-headers']).toMatch(/Retry-After/i);
  });
});

describe('autorização (matriz)', () => {
  it('sessão ausente: 401; sem escola: 400', async () => {
    const a = await novaAtividade();
    expect((await request(app).get(`/api/versoes/${a.versaoId}/anexos`)).status).toBe(401);
    expect((await request(app).post(`/api/versoes/${a.versaoId}/anexos`)).status).toBe(401);
    expect((await request(app).get(`/api/minhas-aplicacoes/${randomUUID()}/anexos`)).status).toBe(401);
    expect((await request(app).get(`/api/versoes/${a.versaoId}/anexos`).auth(tokens.get('prof')!, { type: 'bearer' })).status).toBe(400);
  });

  it('autor lê e escreve; outro professor da mesma escola, professor de outra escola e versão inexistente recebem 404 uniforme', async () => {
    const a = await novaAtividade();
    const item = await criarItem(a.versaoId);
    expect((await lista('prof', a.versaoId)).status).toBe(200);
    const corpoDoInexistente = (await lista('prof', randomUUID())).body;
    for (const [quem, onde] of [['prof2', escola], ['profB', escolaB], ['profB', escola]] as const) {
      const rs = [
        await como(quem, request(app).get(`/api/versoes/${a.versaoId}/anexos`), onde),
        await como(quem, request(app).post(`/api/versoes/${a.versaoId}/anexos`), onde).field('operacao', randomUUID()).attach('arquivo', unico(), { filename: 'x.txt', contentType: 'text/plain' }),
        await como(quem, request(app).patch(`/api/versoes/${a.versaoId}/anexos/${item.id}`), onde).send({ alternativo: 'x' }),
        await como(quem, request(app).delete(`/api/versoes/${a.versaoId}/anexos/${item.id}`), onde),
        await como(quem, request(app).get(`/api/versoes/${a.versaoId}/anexos/${item.id}/conteudo`), onde),
      ];
      for (const r of rs) {
        if (quem === 'profB' && onde === escola) expect(r.status).toBe(403); // sem vínculo na escola
        else {
          expect(r.status).toBe(404);
          expect(r.body).toEqual(corpoDoInexistente); // mesma resposta de um recurso que não existe
        }
      }
    }
    expect(await contarObjetos()).toBeGreaterThan(0);
  });

  it('psicólogo: só com designação vigente, só leitura e só depois de a versão sair de rascunho; substituído perde o acesso', async () => {
    const a = await novaAtividade();
    const item = await criarItem(a.versaoId);
    await liberarFila();
    expect((await lista('psi', a.versaoId)).status).toBe(404); // sem designação
    expect((await submeter(a)).status).toBe(200);
    expect((await lista('psi', a.versaoId)).status).toBe(404); // ainda sem designação
    await designar(escola, a.versaoId, U.psi);
    const l = await lista('psi', a.versaoId);
    expect(l.status).toBe(200);
    expect(l.body.data[0].estado).toBe('liberado');
    expect((await como('psi', request(app).get(`/api/versoes/${a.versaoId}/anexos/${item.id}/conteudo`))).status).toBe(200);
    expect((await lista('psiOutro', a.versaoId)).status).toBe(404);
    // somente leitura: o psicólogo não envia, altera nem remove
    for (const r of [
      await como('psi', request(app).post(`/api/versoes/${a.versaoId}/anexos`)).field('operacao', randomUUID()).attach('arquivo', unico(), { filename: 'x.txt', contentType: 'text/plain' }),
      await como('psi', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${item.id}`)).send({ alternativo: 'x' }),
      await como('psi', request(app).delete(`/api/versoes/${a.versaoId}/anexos/${item.id}`)),
    ])
      expect(r.status).toBe(403);
    // substituído: designação encerrada
    const vinculo = await titular(escola, U.psi);
    await db.designacoes_curadoria.updateMany({ where: { versao_id: a.versaoId, vinculo_psicologo_id: vinculo.id }, data: { inicio_em: new Date(Date.now() - 7_200_000), fim_em: new Date(Date.now() - 3_600_000), motivo_fim: 'substituicao' } });
    expect((await lista('psi', a.versaoId)).status).toBe(404);
    expect((await como('psi', request(app).get(`/api/versoes/${a.versaoId}/anexos/${item.id}/conteudo`))).status).toBe(404);
  });

  it('administrador institucional e aluno não leem arquivos privados das versões (403)', async () => {
    const a = await novaAtividade();
    const item = await criarItem(a.versaoId);
    for (const quem of ['admin', 'aluno'] as const) {
      expect((await lista(quem, a.versaoId)).status).toBe(403);
      expect((await como(quem, request(app).get(`/api/versoes/${a.versaoId}/anexos/${item.id}/conteudo`))).status).toBe(403);
    }
  });
});

describe('envio: caminho feliz até liberado, formato do item e armazenamento', () => {
  it('201 com o item no contrato; objeto em quarentena com prazo configurado; temporário sob a chave do objeto; o worker libera', async () => {
    const a = await novaAtividade();
    const conteudo = unico('texto da aula');
    const r = await enviar('prof', a.versaoId, { nome: 'aula 1.txt', conteudo });
    expect(r.status).toBe(201);
    expect(r.body.success).toBe(true);
    const item = r.body.data;
    expect(Object.keys(item).sort()).toEqual(['alternativo', 'bytes', 'estado', 'id', 'mime', 'nome', 'operacao', 'slot']);
    expect(item).toMatchObject({ nome: 'aula 1.txt', mime: 'text/plain', bytes: conteudo.length, estado: 'em_verificacao', alternativo: null, slot: 1 });
    expect(JSON.stringify(item)).not.toMatch(/sha|hash|caminho|path|motivo/i);
    const o = await objetoDe(item.id);
    expect(o.estado).toBe('quarentena');
    const horas = (o.prazo.getTime() - o.criado.getTime()) / 3_600_000;
    expect(horas).toBeGreaterThan(23.9);
    expect(horas).toBeLessThan(24.1);
    expect(await arquivos('temporarios')).toContain(o.id); // chave que o worker espera
    await liberarFila();
    expect((await objetoDe(item.id)).estado).toBe('liberado');
    expect(await arquivos('finais')).toContain(o.id);
    const l = await lista('prof', a.versaoId);
    expect(l.body.data).toEqual([{ ...item, estado: 'liberado' }]);
  });

  it('repetição com a mesma chave e o mesmo conteúdo devolve o item (200) sem novo objeto; outro conteúdo é 409 OPERACAO_REUTILIZADA; nada sobra em temporários', async () => {
    const a = await novaAtividade();
    const operacao = randomUUID();
    const conteudo = unico();
    const primeiro = await criarItem(a.versaoId, { operacao, conteudo });
    const antes = await contarObjetos();
    const temporariosAntes = await arquivos('temporarios');
    const repetido = await enviar('prof', a.versaoId, { operacao, conteudo });
    expect(repetido.status).toBe(200);
    expect(repetido.body.data).toEqual(primeiro);
    const outro = await enviar('prof', a.versaoId, { operacao, conteudo: unico('outro') });
    expect(outro.status).toBe(409);
    expect(outro.body.code).toBe('OPERACAO_REUTILIZADA');
    expect(await contarObjetos()).toBe(antes);
    expect(await arquivos('temporarios')).toEqual(temporariosAntes);
  });

  it('duas requisições simultâneas com a mesma chave criam um só item (200 e 201)', async () => {
    const a = await novaAtividade();
    const operacao = randomUUID();
    const conteudo = unico();
    const antes = await contarObjetos();
    const rs = await Promise.all([enviar('prof', a.versaoId, { operacao, conteudo }), enviar('prof', a.versaoId, { operacao, conteudo })]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(await contarObjetos()).toBe(antes + 1);
  });

  it('o sexto arquivo é recusado (409 LIMITE_ANEXOS) e os slots preenchem 1 a 5', async () => {
    const a = await novaAtividade();
    const itens = [];
    for (let i = 0; i < 5; i++) itens.push(await criarItem(a.versaoId));
    expect(itens.map((i) => i.slot)).toEqual([1, 2, 3, 4, 5]);
    const antes = await contarObjetos();
    const sexto = await enviar('prof', a.versaoId);
    expect(sexto.status).toBe(409);
    expect(sexto.body.code).toBe('LIMITE_ANEXOS');
    expect(await contarObjetos()).toBe(antes);
    // remover libera o slot, que é reaproveitado
    expect((await como('prof', request(app).delete(`/api/versoes/${a.versaoId}/anexos/${itens[1]!.id}`))).status).toBe(204);
    expect((await criarItem(a.versaoId)).slot).toBe(2);
  });

  it('cota da instituição: recusa com 409 COTA_EXCEDIDA e não deixa temporário nem objeto', async () => {
    const a = await novaAtividade();
    await criarItem(a.versaoId, { conteudo: Buffer.alloc(2000, 97) });
    const uso = await usoDaEscola();
    substituirConfiguracaoParaTeste({ cotaPorInstituicaoBytes: uso + 10_000_000 - 1 }); // não cabe mais um arquivo de até 10 MB
    try {
      const antes = await contarObjetos();
      const temporariosAntes = await arquivos('temporarios');
      const r = await enviar('prof', a.versaoId);
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('COTA_EXCEDIDA');
      expect(await contarObjetos()).toBe(antes);
      expect(await arquivos('temporarios')).toEqual(temporariosAntes);
    } finally {
      substituirConfiguracaoParaTeste(undefined);
    }
  });
});

describe('limites e formato por conteúdo', () => {
  it('limite exato passa e um byte acima é 413, com Content-Length e sem ele (fluxo em partes)', async () => {
    const a = await novaAtividade();
    substituirConfiguracaoParaTeste({ bytesMaxPorArquivo: 1000, cotaPorInstituicaoBytes: 1_000_000_000 });
    try {
      expect((await enviar('prof', a.versaoId, { conteudo: Buffer.alloc(1000, 97) })).status).toBe(201); // exatamente o limite
      const antes = await contarObjetos();
      const temporariosAntes = await arquivos('temporarios');
      const acima = await enviar('prof', a.versaoId, { conteudo: Buffer.alloc(1001, 97) });
      expect(acima.status).toBe(413);
      expect(acima.body.code).toBe('ARQUIVO_MUITO_GRANDE');
      // sem Content-Length: corpo em pedaços (Transfer-Encoding: chunked) bem acima do limite
      const servidor = app.listen(0);
      try {
        const porta = (servidor.address() as AddressInfo).port;
        const limite = '----limite' + randomUUID();
        const status = await new Promise<number>((ok, falha) => {
          const req = http.request({ host: '127.0.0.1', port: porta, method: 'POST', path: `/api/versoes/${a.versaoId}/anexos`, headers: { 'Content-Type': `multipart/form-data; boundary=${limite}`, 'X-Instituicao-Id': escola, Authorization: `Bearer ${tokens.get('prof')}`, 'Transfer-Encoding': 'chunked' } }, (res) => {
            res.resume();
            res.on('end', () => ok(res.statusCode ?? 0));
          });
          req.on('error', falha);
          req.write(`--${limite}\r\nContent-Disposition: form-data; name="operacao"\r\n\r\n${randomUUID()}\r\n--${limite}\r\nContent-Disposition: form-data; name="arquivo"; filename="grande.txt"\r\nContent-Type: text/plain\r\n\r\n`);
          for (let i = 0; i < 20; i++) req.write(Buffer.alloc(500, 98));
          req.end(`\r\n--${limite}--\r\n`);
        });
        expect(status).toBe(413);
      } finally {
        servidor.close();
      }
      expect(await contarObjetos()).toBe(antes);
      expect(await arquivos('temporarios')).toEqual(temporariosAntes);
    } finally {
      substituirConfiguracaoParaTeste(undefined);
    }
  });

  it('formato disfarçado: HTML como .txt, PNG declarado como texto, executável com nome .png e arquivo vazio são 415 e não deixam nada', async () => {
    const a = await novaAtividade();
    const antes = await contarObjetos();
    const temporariosAntes = await arquivos('temporarios');
    const casos: [string, Buffer, string, string][] = [
      ['pagina.txt', Buffer.from('<html><body><script>alert(1)</script></body></html>'), 'text/plain', 'text/plain'],
      ['figura.txt', PNG, 'text/plain', 'text/plain'],
      ['foto.png', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 1)]), 'image/png', 'image/png'],
      ['vazio.txt', Buffer.alloc(0), 'text/plain', 'text/plain'],
      ['script.txt', Buffer.from('#!/bin/sh\necho oi\n'), 'text/plain', 'text/plain'],
    ];
    for (const [nome, conteudo, tipo] of casos) {
      const r = await enviar('prof', a.versaoId, { nome, conteudo, tipo });
      expect(r.status, nome).toBe(415);
      expect(r.body.code).toBe('FORMATO_INVALIDO');
    }
    expect(await contarObjetos()).toBe(antes);
    expect(await arquivos('temporarios')).toEqual(temporariosAntes);
  });

  it('nome de arquivo inválido (barra, bidirecional) é 422 e PNG e PDF válidos são aceitos com o tipo detectado', async () => {
    const a = await novaAtividade();
    expect((await enviar('prof', a.versaoId, { nome: 'a‮fdp.txt' })).status).toBe(422);
    const png = await criarItem(a.versaoId, { nome: 'mapa.png', conteudo: PNG, tipo: 'image/png' });
    expect(png.mime).toBe('image/png');
    const pdf = await criarItem(a.versaoId, { nome: 'regras.pdf', conteudo: Buffer.from('%PDF-1.7\n1 0 obj\n<< >>\nendobj\n%%EOF\n'), tipo: 'application/pdf' });
    expect(pdf.mime).toBe('application/pdf');
  });

  it('no máximo 2 transferências simultâneas por usuário: a terceira recebe 429 e as duas primeiras terminam', async () => {
    const a = await novaAtividade();
    const servidor = app.listen(0);
    const porta = (servidor.address() as AddressInfo).port;
    const abertas: { req: http.ClientRequest; limite: string; resposta: Promise<number> }[] = [];
    const abrir = () => {
      const limite = '----l' + randomUUID();
      let resolver!: (n: number) => void;
      const resposta = new Promise<number>((ok) => (resolver = ok));
      const req = http.request({ host: '127.0.0.1', port: porta, method: 'POST', path: `/api/versoes/${a.versaoId}/anexos`, headers: { 'Content-Type': `multipart/form-data; boundary=${limite}`, 'X-Instituicao-Id': escola, Authorization: `Bearer ${tokens.get('prof')}`, 'Transfer-Encoding': 'chunked' } }, (res) => {
        res.resume();
        res.on('end', () => resolver(res.statusCode ?? 0));
      });
      req.on('error', () => resolver(0));
      req.write(`--${limite}\r\nContent-Disposition: form-data; name="operacao"\r\n\r\n${randomUUID()}\r\n--${limite}\r\nContent-Disposition: form-data; name="arquivo"; filename="lento.txt"\r\nContent-Type: text/plain\r\n\r\nprimeira parte `);
      abertas.push({ req, limite, resposta });
      return abertas.at(-1)!;
    };
    try {
      abrir();
      abrir();
      await new Promise((ok) => setTimeout(ok, 800)); // as duas já passaram pela verificação inicial e seguram a vaga
      const terceira = abrir();
      expect(await terceira.resposta).toBe(429);
      for (const x of abertas.slice(0, 2)) x.req.end(`final\r\n--${x.limite}--\r\n`);
      expect(await Promise.all(abertas.slice(0, 2).map((x) => x.resposta))).toEqual([201, 201]);
    } finally {
      for (const x of abertas) x.req.destroy();
      servidor.close();
    }
  });
});

describe('versão: corrida upload × salvar (A1) e herança', () => {
  it('upload na versão antiga recebe 409 VERSAO_DESATUALIZADA com versaoAtual; repetir na atual com a mesma chave cria um item só', async () => {
    const a = await novaAtividade();
    const editar = await como('prof', request(app).patch(`/api/atividades/${a.id}`)).send({ ...ATIVIDADE, versaoId: a.versaoId });
    expect(editar.status).toBe(200);
    const atual = editar.body.data.versaoId as string;
    expect(atual).not.toBe(a.versaoId);
    const operacao = randomUUID();
    const conteudo = unico();
    const antes = await contarObjetos();
    const velho = await enviar('prof', a.versaoId, { operacao, conteudo });
    expect(velho.status).toBe(409);
    expect(velho.body).toMatchObject({ code: 'VERSAO_DESATUALIZADA', versaoAtual: atual });
    expect(await contarObjetos()).toBe(antes);
    const novo = await enviar('prof', atual, { operacao, conteudo });
    expect(novo.status).toBe(201);
    expect((await lista('prof', atual)).body.data).toHaveLength(1);
    // também PATCH e DELETE na versão antiga: 409 com a versão atual
    const p = await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${novo.body.data.id}`)).send({ alternativo: 'x' });
    expect(p.status).toBe(409);
    expect(p.body).toMatchObject({ code: 'VERSAO_DESATUALIZADA', versaoAtual: atual });
  });

  it('item confirmado antes do salvamento é herdado com a mesma chave; repetir na versão nova devolve o item herdado sem novo objeto nem cota', async () => {
    const a = await novaAtividade();
    const operacao = randomUUID();
    const conteudo = unico();
    const item = await criarItem(a.versaoId, { operacao, conteudo, nome: 'herdado.txt' });
    const editar = await como('prof', request(app).patch(`/api/atividades/${a.id}`)).send({ ...ATIVIDADE, versaoId: a.versaoId });
    const atual = editar.body.data.versaoId as string;
    const herdados = (await lista('prof', atual)).body.data;
    expect(herdados).toHaveLength(1);
    expect(herdados[0]).toMatchObject({ nome: 'herdado.txt', operacao, slot: item.slot, estado: 'em_verificacao' });
    expect(herdados[0].id).not.toBe(item.id); // novo item, mesmo objeto
    const objetos = await contarObjetos();
    const uso = await usoDaEscola();
    const repeticao = await enviar('prof', atual, { operacao, conteudo, nome: 'herdado.txt' });
    expect(repeticao.status).toBe(200);
    expect(repeticao.body.data.id).toBe(herdados[0].id);
    expect(await contarObjetos()).toBe(objetos);
    expect(await usoDaEscola()).toBe(uso);
    const h = await db.$queryRaw<{ herdado_de: string | null; objeto_id: string }[]>`SELECT herdado_de, objeto_id FROM versao_anexos WHERE id = ${herdados[0].id}::uuid`;
    expect(h[0]!.herdado_de).toBe(item.id);
  });

  it('editar herda quarentena e liberado e PULA bloqueado e expurgado; texto alternativo e slot são preservados; a versão nova fica em rascunho', async () => {
    const a = await novaAtividade();
    const liberado = await criarItem(a.versaoId, { nome: 'imagem.png', conteudo: PNG, tipo: 'image/png' });
    await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${liberado.id}`)).send({ alternativo: 'Um pixel azul.' });
    const quarentena = await criarItem(a.versaoId, { nome: 'quarentena.txt' });
    const bloqueado = await criarItem(a.versaoId, { nome: 'bloqueado.txt' });
    const expurgado = await criarItem(a.versaoId, { nome: 'expurgado.txt' });
    await forcarEstado((await objetoDe(liberado.id)).id, 'liberado', null);
    await forcarEstado((await objetoDe(bloqueado.id)).id, 'bloqueado');
    const oe = await objetoDe(expurgado.id);
    await forcarEstado(oe.id, 'bloqueado');
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ${oe.id}::uuid`;
    const editar = await como('prof', request(app).patch(`/api/atividades/${a.id}`)).send({ ...ATIVIDADE, versaoId: a.versaoId });
    expect(editar.status).toBe(200);
    expect(editar.body.data.status).toBe('rascunho');
    const nova = (await lista('prof', editar.body.data.versaoId)).body.data as { nome: string; slot: number; alternativo: string | null; estado: string }[];
    expect(nova.map((i) => i.nome)).toEqual(['imagem.png', 'quarentena.txt']);
    expect(nova[0]).toMatchObject({ alternativo: 'Um pixel azul.', slot: liberado.slot, estado: 'liberado' });
    expect(nova[1]).toMatchObject({ slot: quarentena.slot, estado: 'em_verificacao' });
    // o slot do item pulado fica livre na versão nova e a antiga continua intacta
    expect((await lista('prof', a.versaoId)).body.data).toHaveLength(4);
  });

  it('atividade sem anexos: editar e enviar se comportam como antes', async () => {
    const a = await novaAtividade();
    const e = await como('prof', request(app).patch(`/api/atividades/${a.id}`)).send({ ...ATIVIDADE, versaoId: a.versaoId });
    expect(e.status).toBe(200);
    expect(e.body.data.numeroVersao).toBe(2);
    expect((await lista('prof', e.body.data.versaoId)).body.data).toEqual([]);
    expect((await submeter({ id: a.id, versaoId: e.body.data.versaoId })).status).toBe(200);
  });
});

describe('portões de enviar-curadoria e reenviar', () => {
  it('anexo em quarentena: 409 ANEXO_PENDENTE com a lista; imagem sem texto alternativo: 422; liberado e descrito: 200', async () => {
    const a = await novaAtividade();
    const txt = await criarItem(a.versaoId, { nome: 'texto.txt' });
    const img = await criarItem(a.versaoId, { nome: 'figura.png', conteudo: PNG, tipo: 'image/png' });
    const pendente = await submeter(a);
    expect(pendente.status).toBe(409);
    expect(pendente.body.code).toBe('ANEXO_PENDENTE');
    expect(pendente.body.itens.map((i: { nome: string; estado: string }) => `${i.nome}:${i.estado}`).sort()).toEqual(['figura.png:em_verificacao', 'texto.txt:em_verificacao']);
    expect((await db.atividadeVersao.findUniqueOrThrow({ where: { id: a.versaoId } })).status).toBe('rascunho');
    await liberarFila();
    const semTexto = await submeter(a);
    expect(semTexto.status).toBe(422);
    expect(semTexto.body.code).toBe('TEXTO_ALTERNATIVO_OBRIGATORIO');
    expect(semTexto.body.itens.map((i: { nome: string }) => i.nome)).toEqual(['figura.png']);
    expect((await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${img.id}`)).send({ alternativo: '   ' })).status).toBe(400);
    const p = await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${img.id}`)).send({ alternativo: 'Um pixel.' });
    expect(p.status).toBe(200);
    expect(p.body.data.alternativo).toBe('Um pixel.');
    expect((await submeter(a)).status).toBe(200);
    // versão submetida congela o conjunto: nada de PATCH, DELETE ou novo envio
    expect((await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${img.id}`)).send({ alternativo: 'outro' })).status).toBe(409);
    expect((await como('prof', request(app).delete(`/api/versoes/${a.versaoId}/anexos/${txt.id}`))).status).toBe(409);
    expect((await enviar('prof', a.versaoId)).status).toBe(409);
  });

  it('objeto bloqueado também impede o envio (409 ANEXO_PENDENTE com estado "bloqueado"); remover o item resolve', async () => {
    const a = await novaAtividade();
    const item = await criarItem(a.versaoId, { nome: 'ruim.txt' });
    await forcarEstado((await objetoDe(item.id)).id, 'bloqueado');
    const r = await submeter(a);
    expect(r.status).toBe(409);
    expect(r.body.itens).toEqual([{ id: item.id, nome: 'ruim.txt', estado: 'bloqueado' }]);
    expect((await como('prof', request(app).delete(`/api/versoes/${a.versaoId}/anexos/${item.id}`))).status).toBe(204);
    expect((await submeter(a)).status).toBe(200);
  });

  it('reenviar: herda, pula bloqueado, 409 com herdado ainda em quarentena (sem criar versão) e 200 depois de liberado', async () => {
    const a = await novaAtividade();
    const bom = await criarItem(a.versaoId, { nome: 'bom.txt' });
    const ruim = await criarItem(a.versaoId, { nome: 'ruim.txt' });
    await liberarFila();
    expect((await submeter(a)).status).toBe(200);
    await designar(escola, a.versaoId, U.psi);
    const parecer = { versaoId: a.versaoId, avaliacoesCriterios: ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'].map((criterioId, i) => ({ criterioId, atendido: i < 3, parecer: 'Parecer justificado' })) };
    expect((await como('psi', request(app).post(`/api/curadoria/${a.id}/solicitar-ajustes`)).send(parecer)).status).toBe(200);
    // depois do parecer o objeto "ruim" é bloqueado (liberado → bloqueado, permitido em qualquer status de versão)
    await forcarEstado((await objetoDe(ruim.id)).id, 'bloqueado');
    const payload = { versaoId: a.versaoId, respostasAjustes: [{ criterioId: 'objetivos', resposta: 'Ajustado' }, { criterioId: 'adaptacoes', resposta: 'Ajustado' }], conteudoAtualizado: { descricao: 'Nova descrição', objetivosAprendizagem: ['Novo'], instrucoesAplicacao: ['Novo'] } };
    const ultimaAntes = (await db.atividade.findUniqueOrThrow({ where: { id: a.id } })).ultimaVersao;
    const ok = await como('prof', request(app).post(`/api/atividades/${a.id}/reenviar`)).send(payload);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data).toMatchObject({ status: 'em_analise', numeroVersao: 2 });
    const herdados = (await lista('prof', ok.body.data.versaoId)).body.data as { nome: string; estado: string }[];
    expect(herdados.map((i) => `${i.nome}:${i.estado}`)).toEqual(['bom.txt:liberado']); // o bloqueado foi pulado
    expect((await db.atividade.findUniqueOrThrow({ where: { id: a.id } })).ultimaVersao).toBe(ultimaAntes + 1);
    void bom;
    expect((await db.atividadeVersao.findUniqueOrThrow({ where: { id: ok.body.data.versaoId } })).enviadaEm).not.toBeNull();
  });

  it('reenviar com anexo herdado ainda em quarentena: 409 ANEXO_PENDENTE e nenhuma versão é criada (transação desfeita)', async () => {
    const a = await novaAtividade();
    const pend = await criarItem(a.versaoId, { nome: 'pendente.txt' });
    await liberarFila();
    expect((await submeter(a)).status).toBe(200);
    await designar(escola, a.versaoId, U.psi);
    const parecer = { versaoId: a.versaoId, avaliacoesCriterios: ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'].map((criterioId, i) => ({ criterioId, atendido: i < 3, parecer: 'Parecer justificado' })) };
    expect((await como('psi', request(app).post(`/api/curadoria/${a.id}/solicitar-ajustes`)).send(parecer)).status).toBe(200);
    // reinspeção de assinaturas: objeto liberado volta a estar pendente não é permitido; então o pendente vem de um objeto "em quarentena" criado antes
    // da submissão. Para o teste, recria a condição trocando o objeto herdável por um em quarentena via SQL com a réplica de gatilhos desligada.
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      await tx.$executeRaw`UPDATE anexo_objetos SET estado = 'quarentena', inspecionado_em = NULL WHERE id = ${(await objetoDe(pend.id)).id}::uuid`;
    }, TX);
    const antes = (await db.atividade.findUniqueOrThrow({ where: { id: a.id } })).ultimaVersao;
    const payload = { versaoId: a.versaoId, respostasAjustes: [{ criterioId: 'objetivos', resposta: 'Ajustado' }, { criterioId: 'adaptacoes', resposta: 'Ajustado' }], conteudoAtualizado: { descricao: 'Nova descrição', objetivosAprendizagem: ['Novo'], instrucoesAplicacao: ['Novo'] } };
    const r = await como('prof', request(app).post(`/api/atividades/${a.id}/reenviar`)).send(payload);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('ANEXO_PENDENTE');
    expect((await db.atividade.findUniqueOrThrow({ where: { id: a.id } })).ultimaVersao).toBe(antes);
    expect((await db.atividadeVersao.findUniqueOrThrow({ where: { id: a.versaoId } })).status).toBe('ajustes_solicitados');
  });
});

describe('texto alternativo e remoção', () => {
  it('PATCH e DELETE: só o autor na versão mais recente em rascunho; remoção idempotente e fora da lista; removido_em ≥ criado_em', async () => {
    const a = await novaAtividade();
    const item = await criarItem(a.versaoId);
    expect((await como('prof2', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${item.id}`)).send({ alternativo: 'x' })).status).toBe(404);
    expect((await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${randomUUID()}`)).send({ alternativo: 'x' })).status).toBe(404);
    expect((await como('prof', request(app).patch(`/api/versoes/${a.versaoId}/anexos/${item.id}`)).send({ alternativo: 'x', extra: 1 })).status).toBe(400);
    expect((await como('prof', request(app).delete(`/api/versoes/${a.versaoId}/anexos/${item.id}`))).status).toBe(204);
    expect((await como('prof', request(app).delete(`/api/versoes/${a.versaoId}/anexos/${item.id}`))).status).toBe(204); // idempotente
    expect((await lista('prof', a.versaoId)).body.data).toEqual([]);
    const r = await db.$queryRaw<{ ok: boolean }[]>`SELECT removido_em >= criado_em AS ok FROM versao_anexos WHERE id = ${item.id}::uuid`;
    expect(r[0]!.ok).toBe(true);
  });
});

describe('conteúdo: só objeto liberado, cabeçalhos e nenhum byte de objeto não liberado', () => {
  it('PNG e TXT inline; PDF só como download; nosniff, CSP restritiva e cache privado; bytes idênticos', async () => {
    const a = await novaAtividade();
    const texto = unico('conteúdo de texto');
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<< >>\nendobj\n%%EOF\n');
    const t = await criarItem(a.versaoId, { nome: 'aula ç.txt', conteudo: texto });
    const p = await criarItem(a.versaoId, { nome: 'figura.png', conteudo: PNG, tipo: 'image/png' });
    const d = await criarItem(a.versaoId, { nome: 'regras.pdf', conteudo: pdf, tipo: 'application/pdf' });
    await liberarFila();
    const baixar = (id: string) => como('prof', request(app).get(`/api/versoes/${a.versaoId}/anexos/${id}/conteudo`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); }));
    for (const [item, tipo, bytes, inline] of [[t, 'text/plain; charset=utf-8', texto, true], [p, 'image/png', PNG, true], [d, 'application/pdf', pdf, false]] as const) {
      const r = await baixar(item.id);
      expect(r.status).toBe(200);
      expect(r.headers['content-type']).toBe(tipo);
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['content-security-policy']).toBe("default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
      expect(r.headers['cache-control']).toBe('private, no-store');
      expect(r.headers['content-disposition']).toMatch(inline ? /^inline;/ : /^attachment;/);
      expect(r.headers['content-disposition']).toContain("filename*=UTF-8''");
      expect(r.headers['content-disposition']).not.toMatch(/[\\/]/);
      expect(Buffer.from(r.body).equals(bytes)).toBe(true);
    }
    expect((await baixar(t.id)).headers['content-disposition']).toContain(encodeURIComponent('aula ç.txt'));
  });

  it('quarentena, bloqueado e expurgado nunca são entregues (409 ANEXO_INDISPONIVEL), a nenhum perfil, e a resposta não carrega os bytes', async () => {
    const a = await novaAtividade();
    const segredo = 'SEGREDO-' + randomUUID();
    const q = await criarItem(a.versaoId, { nome: 'q.txt', conteudo: Buffer.from(segredo + ' q') });
    const b = await criarItem(a.versaoId, { nome: 'b.txt', conteudo: Buffer.from(segredo + ' b') });
    const x = await criarItem(a.versaoId, { nome: 'x.txt', conteudo: Buffer.from(segredo + ' x') });
    await liberarFila();
    await forcarEstado((await objetoDe(b.id)).id, 'bloqueado');
    const ox = await objetoDe(x.id);
    await forcarEstado(ox.id, 'bloqueado');
    await db.$executeRaw`UPDATE anexo_objetos SET estado = 'expurgado', expurgado_em = now() WHERE id = ${ox.id}::uuid`;
    // q é novo demais para o worker? ele também foi liberado; volta a quarentena para o teste
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      await tx.$executeRaw`UPDATE anexo_objetos SET estado = 'quarentena', inspecionado_em = NULL WHERE id = ${(await objetoDe(q.id)).id}::uuid`;
    }, TX);
    for (const item of [q, b, x]) {
      const r = await como('prof', request(app).get(`/api/versoes/${a.versaoId}/anexos/${item.id}/conteudo`));
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('ANEXO_INDISPONIVEL');
      expect(JSON.stringify(r.body) + JSON.stringify(r.headers)).not.toContain(segredo);
    }
    // o item é listado, mas nunca como liberado: o autor vê o estado real; expurgado vira "indisponivel"
    const estados = (await lista('prof', a.versaoId)).body.data.map((i: { nome: string; estado: string }) => `${i.nome}:${i.estado}`);
    expect(estados).toEqual(['q.txt:em_verificacao', 'b.txt:bloqueado', 'x.txt:indisponivel']);
  });
});

describe('aluno e psicólogo: leitura com item indisponível e a2', () => {
  async function distribuida(preparar?: (v: { id: string; versaoId: string }) => Promise<void>) {
    const a = await novaAtividade();
    await preparar?.(a);
    await liberarFila();
    expect((await submeter(a)).status, 'enviar à curadoria').toBe(200);
    await designar(escola, a.versaoId, U.psi);
    const parecer = { versaoId: a.versaoId, avaliacoesCriterios: ['perfil', 'instrucoes', 'carga_cognitiva', 'objetivos', 'adaptacoes'].map((criterioId) => ({ criterioId, atendido: true, parecer: 'Parecer justificado' })) };
    expect((await como('psi', request(app).post(`/api/curadoria/${a.id}/aprovar`)).send(parecer)).status).toBe(200);
    const turma = await db.turma.create({ data: { professorId: U.prof, nome: randomUUID(), serie: '5', anoLetivo: 2026, matriculas: { create: [{ alunoId: U.aluno }] } } });
    await prepararTurma(escola, turma.id, U.prof, [U.aluno]);
    const dist = () => como('prof', request(app).post('/api/aplicacoes')).send({ turmaId: turma.id, versaoId: a.versaoId, atividadeId: a.id, alunosIds: [U.aluno], tipoDestinatario: 'alunos_especificos', dataInicio: new Date(Date.now() - 60000), dataEncerramento: new Date(Date.now() + 3_600_000) });
    return { a, turma, dist };
  }

  it('A2: nova distribuição de versão com anexo não liberado é recusada com 409 ANEXO_INDISPONIVEL; a anterior continua válida; o aluno vê o item como indisponível', async () => {
    const { a, dist } = await distribuida(async (x) => {
      await criarItem(x.versaoId, { nome: 'ok.txt', conteudo: Buffer.from('ok ' + randomUUID()) });
      await criarItem(x.versaoId, { nome: 'vai-bloquear.txt' });
    });
    const primeira = await dist();
    expect(primeira.status, JSON.stringify(primeira.body)).toBe(201);
    const apId = primeira.body.data.id as string;
    // depois da validação um objeto é bloqueado (liberado → bloqueado, permitido em qualquer status de versão)
    const itens = (await lista('prof', a.versaoId)).body.data as { id: string; nome: string }[];
    await forcarEstado((await objetoDe(itens.find((i) => i.nome === 'vai-bloquear.txt')!.id)).id, 'bloqueado');
    const segunda = await dist();
    expect(segunda.status).toBe(409);
    expect(segunda.body.code).toBe('ANEXO_INDISPONIVEL');
    // a distribuição que já existia segue válida para o restante do material
    const doAluno = await como('aluno', request(app).get(`/api/minhas-aplicacoes/${apId}/anexos`));
    expect(doAluno.status).toBe(200);
    expect(doAluno.body.data.map((i: { nome: string; estado: string }) => `${i.nome}:${i.estado}`)).toEqual(['ok.txt:liberado', 'vai-bloquear.txt:indisponivel']);
    for (const i of doAluno.body.data) expect(Object.keys(i).sort()).toEqual(['alternativo', 'bytes', 'estado', 'id', 'mime', 'nome', 'operacao', 'slot']);
    const ok = doAluno.body.data[0];
    const ruim = doAluno.body.data[1];
    expect((await como('aluno', request(app).get(`/api/minhas-aplicacoes/${apId}/anexos/${ok.id}/conteudo`))).status).toBe(200);
    const negado = await como('aluno', request(app).get(`/api/minhas-aplicacoes/${apId}/anexos/${ruim.id}/conteudo`));
    expect(negado.status).toBe(409);
    expect(negado.body.code).toBe('ANEXO_INDISPONIVEL');
    // o psicólogo designado vê o item como indisponível na revisão
    const revisor = await lista('psi', a.versaoId);
    expect(revisor.body.data.map((i: { nome: string; estado: string }) => `${i.nome}:${i.estado}`)).toEqual(['ok.txt:liberado', 'vai-bloquear.txt:indisponivel']);
    expect((await como('psi', request(app).get(`/api/versoes/${a.versaoId}/anexos/${ruim.id}/conteudo`))).status).toBe(409);
  });

  it('o aluno vê somente a versão recebida e a autorização é revalidada a cada leitura (outra escola, fora do período, revogado)', async () => {
    const { a, turma, dist } = await distribuida(async (x) => void (await criarItem(x.versaoId, { nome: 'da-versao-1.txt' })));
    const ap = (await dist()).body.data.id as string;
    // o professor cria uma versão nova com outro arquivo: a distribuição continua apontando para a versão original
    const e = await como('prof', request(app).patch(`/api/atividades/${a.id}`)).send({ ...ATIVIDADE, versaoId: a.versaoId });
    await criarItem(e.body.data.versaoId, { nome: 'so-na-versao-2.txt' });
    const lido = await como('aluno', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`));
    expect(lido.body.data.map((i: { nome: string }) => i.nome)).toEqual(['da-versao-1.txt']);
    // outros alunos e perfis
    expect((await como('alunoFora', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`))).status).toBe(404);
    expect((await como('alunoB', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`), escolaB)).status).toBe(404);
    expect((await como('prof', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`))).status).toBe(403);
    expect((await como('aluno', request(app).get(`/api/minhas-aplicacoes/${randomUUID()}/anexos`))).status).toBe(404);
    // fora do período: a aplicação deixa de ser elegível
    await db.aplicacao.update({ where: { id: ap }, data: { dataEncerramento: new Date(Date.now() - 1000) } });
    expect((await como('aluno', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`))).status).toBe(404);
    await db.aplicacao.update({ where: { id: ap }, data: { dataEncerramento: new Date(Date.now() + 3_600_000) } });
    expect((await como('aluno', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`))).status).toBe(200);
    // revogação: o professor remove o aluno da turma
    expect((await como('prof', request(app).delete(`/api/turmas/${turma.id}/alunos/${U.aluno}`))).status).toBeLessThan(300);
    expect((await como('aluno', request(app).get(`/api/minhas-aplicacoes/${ap}/anexos`))).status).toBe(404);
  });
});
