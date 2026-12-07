import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

// Seed da demonstração pública (scripts/demo-seed.ts). Usa um banco PRÓPRIO, criado aqui e apagado no fim: o seed recusa bancos com contas
// que não sejam de demonstração, e o banco compartilhado dos testes de integração sempre tem outras. As migrações são aplicadas com
// `prisma migrate deploy` (nunca migrate dev). Exige o mesmo PostgreSQL local descartável dos demais testes de integração.
const base = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(base.hostname) || !base.pathname.endsWith('_test')) throw new Error('Requer PostgreSQL local descartável (*_test).');
const NOME = `omnia_demoseed_${process.pid}_test`;
const urlDe = (banco: string) => {
  const u = new URL(base.href);
  u.pathname = '/' + banco;
  return u.href;
};
const URL_DEMO = urlDe(NOME);
let pasta: string;
let admin: PrismaClient;
let db: PrismaClient;
let semear: typeof import('../scripts/demo-seed.js');
const raiz = process.cwd();
const tsx = path.join(raiz, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const rodarScript = (arquivo: string | undefined) =>
  spawnSync(process.execPath, [tsx, 'scripts/demo-seed.ts'], {
    cwd: raiz,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, DATABASE_URL: URL_DEMO, OMNIA_DEMO_CREDENCIAIS: arquivo ?? '', CHECKPOINT_DISABLE: '1' },
  });
const contas = (txt: string) =>
  txt
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [perfil, email, senha] = l.split('\t');
      return { perfil, email, senha };
    });
const contagem = async (tabela: string) => Number((await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM ${tabela}`))[0]!.n);

beforeAll(async () => {
  pasta = mkdtempSync(path.join(tmpdir(), 'omnia-demo-cred-'));
  admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlDe('postgres') }) });
  await admin.$executeRawUnsafe(`CREATE DATABASE ${NOME}`);
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const r = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], { cwd: raiz, encoding: 'utf8', timeout: 120_000, env: { ...process.env, DATABASE_URL: URL_DEMO, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' } });
  expect(r.status, r.stderr).toBe(0);
  db = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_DEMO }) });
  semear = await import('../scripts/demo-seed.js');
}, 120_000);
afterAll(async () => {
  await db?.$disconnect();
  await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
  await admin?.$disconnect();
  if (pasta) rmSync(pasta, { recursive: true, force: true });
});

describe('seed da demonstração', () => {
  it('recusa banco com conta que não é de demonstração e não cria nada (nem o arquivo)', async () => {
    await db.usuario.create({ data: { nome: 'Pessoa Real', email: 'pessoa@exemplo.test', perfil: 'professor', senhaHash: 'x' } });
    const arquivo = path.join(pasta, 'recusado.txt');
    await expect(semear.semearDemonstracao({ db, arquivo, custoBcrypt: 4 })).rejects.toThrow(/não são de demonstração/);
    expect(existsSync(arquivo)).toBe(false);
    expect(await contagem('usuarios')).toBe(1);
    await db.usuario.deleteMany();
  });

  it('recusa caminho relativo e caminho dentro do repositório; não sobrescreve arquivo existente', async () => {
    await expect(semear.semearDemonstracao({ db, arquivo: 'cred.txt', custoBcrypt: 4 })).rejects.toThrow(/caminho absoluto/);
    const dentro = path.join(raiz, 'credenciais-demo.txt');
    await expect(semear.semearDemonstracao({ db, arquivo: dentro, custoBcrypt: 4 })).rejects.toThrow(/FORA do repositório/);
    expect(existsSync(dentro)).toBe(false);
    const r = rodarScript(path.join(raiz, 'dentro.txt'));
    expect(r.status).toBe(2);
    expect(existsSync(path.join(raiz, 'dentro.txt'))).toBe(false);
    expect(await contagem('usuarios')).toBe(0);
  });

  it('script real: cria 4 contas com senhas fortes e únicas, só em arquivo; nada de senha na saída; estrutura fictícia completa', async () => {
    const arquivo = path.join(pasta, 'credenciais-1.txt');
    const r = rodarScript(arquivo);
    expect(r.status, r.stderr).toBe(0);
    const lidas = contas(readFileSync(arquivo, 'utf8'));
    expect(lidas.map((c) => c.perfil)).toEqual(['professor', 'aluno', 'psicologo', 'admin']);
    expect(lidas.map((c) => c.email)).toEqual(['professor', 'aluno', 'psicologo', 'admin'].map((p) => `${p}@demo.omnia.example`));
    const senhas = lidas.map((c) => c.senha!);
    expect(new Set(senhas).size).toBe(4);
    for (const s of senhas) expect(s).toMatch(/^[A-Za-z0-9_-]{24}$/);
    // A saída do programa nunca traz senha.
    for (const s of senhas) {
      expect(r.stdout).not.toContain(s);
      expect(r.stderr).not.toContain(s);
    }
    expect(r.stdout).toContain('NÃO são exibidas');
    // Cada senha confere com o hash da própria conta e com nenhuma outra; nada em texto no banco.
    const usuarios = await db.usuario.findMany({ select: { email: true, perfil: true, senhaHash: true, ativo: true } });
    expect(usuarios).toHaveLength(4);
    for (const c of lidas) {
      const u = usuarios.find((x) => x.email === c.email)!;
      expect(u.perfil).toBe(c.perfil);
      expect(u.ativo).toBe(true);
      expect(await bcrypt.compare(c.senha!, u.senhaHash)).toBe(true);
      for (const outra of lidas.filter((o) => o !== c)) expect(await bcrypt.compare(outra.senha!, u.senhaHash)).toBe(false);
    }
    // Arquivo só do dono (nos sistemas que respeitam o modo).
    if (process.platform !== 'win32') expect(statSync(arquivo).mode & 0o077).toBe(0);
    // Estrutura: 1 instituição, 4 vínculos confirmados, 1 turma com 1 aluno e 1 professor, 3 atividades validadas e aprovadas, 3 materiais.
    expect(await contagem('instituicoes')).toBe(1);
    expect(await contagem('vinculos_institucionais')).toBe(4);
    expect(await contagem('turmas')).toBe(1);
    expect(await contagem('periodos_matricula')).toBe(1);
    expect(await contagem('responsabilidades_docentes')).toBe(1);
    expect(await contagem('atividades')).toBe(3);
    expect(await contagem('curadorias')).toBe(3);
    expect(await contagem('biblioteca_publicacoes')).toBe(3);
    expect(Number((await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM vinculos_institucionais WHERE confirmado_em IS NOT NULL`)[0]!.n)).toBe(4);
    // Conteúdo sem dado pessoal: nenhum e-mail, telefone nem identificador nos textos dos materiais.
    const textos = await db.$queryRaw<{ t: string }[]>`SELECT concat_ws(' ', titulo, descricao, credito, origem_publica, array_to_string(objetivos,' '), array_to_string(instrucoes,' ')) AS t FROM biblioteca_publicacoes`;
    for (const { t } of textos) expect(t).not.toMatch(/@|\d{4,}/);
  }, 120_000);

  it('reexecutar com outro arquivo GIRA as senhas e não duplica nada; as antigas deixam de valer', async () => {
    const antigas = contas(readFileSync(path.join(pasta, 'credenciais-1.txt'), 'utf8'));
    const arquivo = path.join(pasta, 'credenciais-2.txt');
    const r = rodarScript(arquivo);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('preservada');
    const novas = contas(readFileSync(arquivo, 'utf8'));
    for (const n of novas) expect(antigas.some((a) => a.senha === n.senha)).toBe(false);
    for (const a of antigas) {
      const u = await db.usuario.findUniqueOrThrow({ where: { email: a.email! }, select: { senhaHash: true } });
      expect(await bcrypt.compare(a.senha!, u.senhaHash)).toBe(false);
      expect(await bcrypt.compare(novas.find((n) => n.email === a.email)!.senha!, u.senhaHash)).toBe(true);
    }
    expect(await contagem('usuarios')).toBe(4);
    expect(await contagem('instituicoes')).toBe(1);
    expect(await contagem('biblioteca_publicacoes')).toBe(3);
    // Arquivo existente nunca é sobrescrito.
    const mesmo = rodarScript(arquivo);
    expect(mesmo.status).toBe(2);
    expect(readFileSync(arquivo, 'utf8')).toContain(novas[0]!.senha!);
  }, 120_000);

  it('sem as variáveis: sai com 2 e não toca no banco', () => {
    const r = rodarScript(undefined);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('OMNIA_DEMO_CREDENCIAIS');
  });
});
