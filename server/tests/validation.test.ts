import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { conteudo, parecer, versao } from '../src/modules/atividades/atividades.schemas.js';

// Estes cenários exercitam a borda HTTP sem sessão, segredo ou banco reais.
vi.mock('../src/shared/database.js', () => ({ db: {} }));
vi.mock('../src/config.js', () => ({
  env: { NODE_ENV: 'test', CORS_ORIGIN: 'http://localhost:5173' },
}));

const senha = 'teste-apenas-validacao';
const proposta = {
  titulo: ' Texto ', disciplina: 'Ciências', nivelEnsino: '5º Ano', tempoEstimadoMinutos: 30,
  atipicidade: 'tea', descricao: 'Comparar imagens', objetivosAprendizagem: ['Comparar'],
  instrucoesAplicacao: ['Observe'],
};

describe('Contratos de validação da API', () => {
  it('mantém envelope, mensagens por campo e erros do formulário', async () => {
    const res = await request(createApp()).post('/api/auth/register')
      .send({ nome: 'X', email: 'invalido', perfil: 'admin', extra: true });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false, code: 'VALIDATION_ERROR', message: 'Entrada inválida.',
      details: {
        fieldErrors: { nome: ['String must contain at least 2 character(s)'], email: ['Invalid email'],
          senha: ['Required'], perfil: ['Invalid literal value, expected "aluno"'] },
        formErrors: ["Unrecognized key(s) in object: 'extra'"],
      },
    });
  });

  it('preserva a regra da senha em bytes', async () => {
    const res = await request(createApp()).post('/api/auth/register')
      .send({ nome: 'Teste', email: 'teste@example.test', senha: 'á'.repeat(37) });
    expect(res.status).toBe(400);
    expect(res.body.details.fieldErrors.senha).toEqual(['Máximo de 72 bytes']);
  });

  it('preserva tipo e mensagem quando o e-mail não é texto', async () => {
    const res = await request(createApp()).post('/api/auth/login').send({ email: 123, senha });
    expect(res.status).toBe(400);
    expect(res.body.details.fieldErrors.email).toEqual(['Expected string, received number']);
  });

  it('mantém normalização e defaults da proposta', () => {
    expect(conteudo.parse(proposta)).toEqual({ ...proposta, titulo: 'Texto', adaptacoesPropostas: [] });
  });

  it('preserva o formato de UUID historicamente aceito, inclusive sem bits de versão', () => {
    const versaoId = '12345678-0000-0000-0000-000000000001';
    expect(versao.parse({ versaoId })).toEqual({ versaoId });
    const r = versao.safeParse({ versaoId: 'invalido' });
    expect(r.error?.flatten().fieldErrors.versaoId).toEqual(['Invalid uuid']);
  });

  it('preserva mensagens sobre inteiro, enumeração e quantidade de instruções', () => {
    const r = conteudo.safeParse({ ...proposta, tempoEstimadoMinutos: 1.5, atipicidade: 'outra', instrucoesAplicacao: [] });
    expect(r.error?.flatten().fieldErrors).toEqual({
      tempoEstimadoMinutos: ['Expected integer, received float'],
      atipicidade: ["Invalid enum value. Expected 'tdah' | 'tea' | 'dislexia' | 'geral', received 'outra'"],
      instrucoesAplicacao: ['Array must contain at least 1 element(s)'],
    });
  });

  it('mantém as mensagens de cardinalidade e de critérios distintos no parecer', () => {
    const r = parecer.safeParse({ versaoId: '12345678-0000-0000-0000-000000000001', avaliacoesCriterios: [] });
    expect(r.error?.flatten().fieldErrors.avaliacoesCriterios).toEqual([
      'Array must contain exactly 5 element(s)', 'Avalie cada critério uma única vez.',
    ]);
  });
});
