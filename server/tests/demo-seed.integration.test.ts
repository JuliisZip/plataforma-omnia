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
const NOME5 = `omnia_demoseed5_${process.pid}_test`; // segundo banco: 5 professores a partir do zero
const URL_DEMO5 = urlDe(NOME5);
let pasta: string;
let admin: PrismaClient;
let db: PrismaClient;
let db5: PrismaClient;
let semear: typeof import('../scripts/demo-seed.js');
const raiz = process.cwd();
const tsx = path.join(raiz, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const rodarScript = (arquivo: string | undefined, args: string[] = [], extraEnv: Record<string, string> = {}, url = URL_DEMO) =>
  spawnSync(process.execPath, [tsx, 'scripts/demo-seed.ts', ...args], {
    cwd: raiz,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, DATABASE_URL: url, OMNIA_DEMO_CREDENCIAIS: arquivo ?? '', CHECKPOINT_DISABLE: '1', OMNIA_DEMO_PROFESSORES: '', ...extraEnv },
  });
const contas = (txt: string) =>
  txt
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [perfil, email, senha] = l.split('\t');
      return { perfil, email, senha };
    });
const contagemEm = async (cli: PrismaClient, tabela: string) => Number((await cli.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM ${tabela}`))[0]!.n);
const contagem = (tabela: string) => contagemEm(db, tabela);

beforeAll(async () => {
  pasta = mkdtempSync(path.join(tmpdir(), 'omnia-demo-cred-'));
  admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlDe('postgres') }) });
  await admin.$executeRawUnsafe(`CREATE DATABASE ${NOME}`);
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const r = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], { cwd: raiz, encoding: 'utf8', timeout: 120_000, env: { ...process.env, DATABASE_URL: URL_DEMO, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' } });
  expect(r.status, r.stderr).toBe(0);
  // O segundo banco (5 professores a partir do zero) nasce como cópia do primeiro, ainda vazio e sem conexões: evita migrar duas vezes.
  await admin.$executeRawUnsafe(`CREATE DATABASE ${NOME5} TEMPLATE ${NOME}`);
  db = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_DEMO }) });
  db5 = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_DEMO5 }) });
  semear = await import('../scripts/demo-seed.js');
}, 120_000);
afterAll(async () => {
  await db?.$disconnect();
  await db5?.$disconnect();
  await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
  await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NOME5} WITH (FORCE)`);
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
    expect(lidas.map((c) => c.email)).toEqual(['professor01', 'aluno', 'psicologo', 'admin'].map((p) => `${p}@demo.omnia.example`));
    const senhas = lidas.map((c) => c.senha!);
    expect(new Set(senhas).size).toBe(4);
    for (const s of senhas) expect(s).toMatch(/^[A-Za-z0-9_-]{24}$/);
    // A saída do programa nunca traz senha.
    for (const s of senhas) {
      expect(r.stdout).not.toContain(s);
      expect(r.stderr).not.toContain(s);
    }
    expect(r.stdout).toContain('NÃO são exibidas');
    expect(r.stdout).toContain('1 de professor');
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
    // Estrutura: 1 instituição, 4 vínculos confirmados, 1 turma com 1 aluno e 1 professor, 9 atividades validadas e aprovadas (uma por material), 9 materiais.
    expect(await contagem('instituicoes')).toBe(1);
    expect(await contagem('vinculos_institucionais')).toBe(4);
    expect(await contagem('turmas')).toBe(1);
    expect(await contagem('periodos_matricula')).toBe(1);
    expect(await contagem('responsabilidades_docentes')).toBe(1);
    expect(await contagem('atividades')).toBe(9);
    expect(await contagem('curadorias')).toBe(9);
    expect(await contagem('biblioteca_publicacoes')).toBe(9);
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
    expect(await contagem('biblioteca_publicacoes')).toBe(9);
    // Arquivo existente nunca é sobrescrito.
    const mesmo = rodarScript(arquivo);
    expect(mesmo.status).toBe(2);
    expect(readFileSync(arquivo, 'utf8')).toContain(novas[0]!.senha!);
  }, 120_000);

  it('--professores=5 em banco novo: 5 contas de professor com senhas únicas, cada uma com a sua turma e atividades; materiais e matrícula uma vez só', async () => {
    const arquivo = path.join(pasta, 'credenciais-5.txt');
    const r = rodarScript(arquivo, ['--professores=5'], {}, URL_DEMO5);
    expect(r.status, r.stderr).toBe(0);
    const lidas = contas(readFileSync(arquivo, 'utf8'));
    expect(lidas.map((c) => c.email)).toEqual([...[1, 2, 3, 4, 5].map((n) => `professor0${n}`), 'aluno', 'psicologo', 'admin'].map((p) => `${p}@demo.omnia.example`));
    expect(lidas.map((c) => c.perfil)).toEqual(['professor', 'professor', 'professor', 'professor', 'professor', 'aluno', 'psicologo', 'admin']);
    const senhas = lidas.map((c) => c.senha!);
    expect(new Set(senhas).size).toBe(8);
    for (const s of senhas) {
      expect(s).toMatch(/^[A-Za-z0-9_-]{24}$/);
      expect(r.stdout).not.toContain(s);
      expect(r.stderr).not.toContain(s);
    }
    expect(r.stdout).toContain('8 contas');
    expect(r.stdout).toContain('5 de professor');
    // Cada senha confere com o hash da própria conta e com nenhuma outra.
    const usuarios = await db5.usuario.findMany({ select: { id: true, email: true, perfil: true, senhaHash: true, ativo: true } });
    expect(usuarios).toHaveLength(8);
    for (const c of lidas) {
      const u = usuarios.find((x) => x.email === c.email)!;
      expect(u.perfil).toBe(c.perfil);
      expect(u.ativo).toBe(true);
      expect(await bcrypt.compare(c.senha!, u.senhaHash)).toBe(true);
      for (const outra of lidas.filter((o) => o !== c)) expect(await bcrypt.compare(outra.senha!, u.senhaHash)).toBe(false);
    }
    // Estrutura coerente: 1 instituição; 8 vínculos confirmados; 1 turma, 1 responsabilidade e 9 atividades validadas e aprovadas POR professor;
    // 1 aluno matriculado (só na turma do professor01); 9 materiais na biblioteca (publicados pelo professor01).
    const n = (tabela: string) => contagemEm(db5, tabela);
    expect(await n('instituicoes')).toBe(1);
    expect(await n('vinculos_institucionais')).toBe(8);
    expect(await n('turmas')).toBe(5);
    expect(await n('responsabilidades_docentes')).toBe(5);
    expect(await n('periodos_matricula')).toBe(1);
    expect(await n('atividades')).toBe(45);
    expect(await n('curadorias')).toBe(45);
    expect(await n('biblioteca_publicacoes')).toBe(9);
    const porProfessor = await db5.$queryRaw<{ email: string; turmas: bigint; atividades: bigint; validadas: bigint }[]>`
      SELECT u.email,
        (SELECT count(*) FROM turmas t WHERE t.professor_id = u.id) AS turmas,
        (SELECT count(*) FROM atividades a WHERE a.autor_id = u.id) AS atividades,
        (SELECT count(*) FROM atividades a JOIN atividade_versoes v ON v.atividade_id = a.id WHERE a.autor_id = u.id AND v.status = 'validada') AS validadas
      FROM usuarios u WHERE u.perfil = 'professor' ORDER BY u.email`;
    expect(porProfessor).toHaveLength(5);
    for (const p of porProfessor) expect([Number(p.turmas), Number(p.atividades), Number(p.validadas)]).toEqual([1, 9, 9]);
    const matricula = await db5.$queryRaw<{ email: string }[]>`
      SELECT u.email FROM periodos_matricula pm JOIN turmas t ON t.id = pm.turma_id JOIN usuarios u ON u.id = t.professor_id`;
    expect(matricula.map((m) => m.email)).toEqual(['professor01@demo.omnia.example']);
    const publicadores = await db5.$queryRaw<{ email: string; n: bigint }[]>`
      SELECT u.email, count(*) AS n FROM biblioteca_publicacoes b JOIN vinculos_institucionais vi ON vi.id = b.vinculo_publicador JOIN usuarios u ON u.id = vi.usuario_id GROUP BY u.email`;
    expect(publicadores.map((p) => [p.email, Number(p.n)])).toEqual([['professor01@demo.omnia.example', 9]]);
    // Cobertura da biblioteca: 9 materiais em 4 níveis (4º ao 7º ano) e 6 disciplinas, no formato de nível já usado ("Nº ano"), sem título repetido.
    expect(semear.MATERIAIS_DEMO).toHaveLength(9);
    const cobertura = await db5.$queryRaw<{ disciplina: string; nivel: string; n: bigint }[]>`
      SELECT disciplina, nivel, count(*) AS n FROM biblioteca_publicacoes WHERE retirada_em IS NULL GROUP BY disciplina, nivel`;
    expect(cobertura.map((c) => `${c.disciplina} | ${c.nivel} | ${c.n}`).sort((a, b) => a.localeCompare(b, 'pt'))).toEqual(
      [
        'Ciências | 4º ano | 1',
        'Ciências | 5º ano | 1',
        'Estratégias de estudo | 6º ano | 1',
        'Geografia | 6º ano | 1',
        'História | 7º ano | 1',
        'Língua Portuguesa | 7º ano | 1',
        'Matemática | 4º ano | 1',
        'Matemática | 5º ano | 1',
        'Matemática | 6º ano | 1',
      ].sort((a, b) => a.localeCompare(b, 'pt')),
    );
    expect(new Set(semear.MATERIAIS_DEMO.map((m) => m.titulo)).size).toBe(9);
    const titulos = await db5.$queryRaw<{ n: bigint }[]>`SELECT count(DISTINCT titulo) AS n FROM biblioteca_publicacoes`;
    expect(Number(titulos[0]!.n)).toBe(9);
  }, 180_000);

  it('número de professores inválido (0, 61, 1,5, texto, negativo): recusado com código 2, nada criado e nenhum arquivo', async () => {
    for (const valor of ['0', '61', '1.5', 'abc', '-1', '999999']) {
      const arquivo = path.join(pasta, `invalido-${valor.replace(/\W/g, '_')}.txt`);
      const r = rodarScript(arquivo, [`--professores=${valor}`], {}, URL_DEMO5);
      expect(r.status, `valor ${valor}: ${r.stderr}`).toBe(2);
      expect(r.stderr).toContain('1 a 60');
      expect(existsSync(arquivo)).toBe(false);
    }
    // Pela variável de ambiente e com o argumento no formato "--professores 61" também.
    const viaEnv = rodarScript(path.join(pasta, 'invalido-env.txt'), [], { OMNIA_DEMO_PROFESSORES: '61' }, URL_DEMO5);
    expect(viaEnv.status).toBe(2);
    const separado = rodarScript(path.join(pasta, 'invalido-sep.txt'), ['--professores', '0'], {}, URL_DEMO5);
    expect(separado.status).toBe(2);
    expect(existsSync(path.join(pasta, 'invalido-env.txt'))).toBe(false);
    expect(await contagemEm(db5, 'usuarios')).toBe(8);
    // Pela função (API): o mesmo limite.
    for (const n of [0, 61, 1.5, Number.NaN]) await expect(semear.semearDemonstracao({ db: db5, arquivo: path.join(pasta, 'api.txt'), professores: n, custoBcrypt: 4 })).rejects.toThrow(/1 a 60/);
  }, 120_000);

  it('o limite de 60 funciona; variável OMNIA_DEMO_PROFESSORES vale quando não há argumento, e o argumento vence a variável', () => {
    expect(semear.lerNumeroDeProfessores([], {})).toBe(1);
    expect(semear.lerNumeroDeProfessores([], { OMNIA_DEMO_PROFESSORES: '' })).toBe(1);
    expect(semear.lerNumeroDeProfessores([], { OMNIA_DEMO_PROFESSORES: '60' })).toBe(60);
    expect(semear.lerNumeroDeProfessores(['--professores=7'], { OMNIA_DEMO_PROFESSORES: '60' })).toBe(7);
    expect(semear.lerNumeroDeProfessores(['--professores', '3'], {})).toBe(3);
    expect(() => semear.lerNumeroDeProfessores(['--professores'], {})).toThrow(/1 a 60/);
    expect(semear.contasDaDemonstracao(60).filter((c) => c.perfil === 'professor').map((c) => c.email).at(-1)).toBe('professor60@demo.omnia.example');
    expect(semear.contasDaDemonstracao(60)).toHaveLength(63);
  });

  it('reexecutar com mais professores (1 para 3) acrescenta só os novos e gira todas as senhas; com menos (3 para 2) não apaga nem duplica', async () => {
    // O primeiro banco já tem 1 professor (testes anteriores). Cresce para 3.
    const f3 = path.join(pasta, 'credenciais-3.txt');
    const r3 = rodarScript(f3, ['--professores=3']);
    expect(r3.status, r3.stderr).toBe(0);
    expect(r3.stdout).toContain('2 professor(es) com turma');
    expect(await contagem('usuarios')).toBe(6);
    expect(await contagem('turmas')).toBe(3);
    expect(await contagem('atividades')).toBe(27);
    expect(await contagem('curadorias')).toBe(27);
    expect(await contagem('periodos_matricula')).toBe(1);
    expect(await contagem('biblioteca_publicacoes')).toBe(9);
    expect(await contagem('vinculos_institucionais')).toBe(6);
    const c3 = contas(readFileSync(f3, 'utf8'));
    for (const c of c3) {
      const u = await db.usuario.findUniqueOrThrow({ where: { email: c.email! }, select: { senhaHash: true } });
      expect(await bcrypt.compare(c.senha!, u.senhaHash)).toBe(true);
    }
    // Reduz para 2: nada some (professor03 continua, com a senha de antes) e nada se duplica.
    const f2 = path.join(pasta, 'credenciais-2b.txt');
    const r2 = rodarScript(f2, ['--professores=2']);
    expect(r2.status, r2.stderr).toBe(0);
    expect(r2.stdout).toContain('preservada');
    expect(await contagem('usuarios')).toBe(6);
    expect(await contagem('turmas')).toBe(3);
    const c2 = contas(readFileSync(f2, 'utf8'));
    expect(c2.map((c) => c.email)).toEqual(['professor01', 'professor02', 'aluno', 'psicologo', 'admin'].map((p) => `${p}@demo.omnia.example`));
    const p3 = c3.find((c) => c.email === 'professor03@demo.omnia.example')!;
    const u3 = await db.usuario.findUniqueOrThrow({ where: { email: p3.email! }, select: { senhaHash: true, ativo: true } });
    expect(u3.ativo).toBe(true);
    expect(await bcrypt.compare(p3.senha!, u3.senhaHash)).toBe(true);
    // As senhas das duas contas pedidas giraram.
    for (const c of c2) {
      const u = await db.usuario.findUniqueOrThrow({ where: { email: c.email! }, select: { senhaHash: true } });
      expect(await bcrypt.compare(c.senha!, u.senhaHash)).toBe(true);
    }
  }, 180_000);

  it('sem as variáveis: sai com 2 e não toca no banco', () => {
    const r = rodarScript(undefined);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('OMNIA_DEMO_CREDENCIAIS');
  });
});
