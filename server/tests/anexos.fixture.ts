import { createHash, randomUUID } from 'node:crypto';
import { db } from '../src/shared/database.js';
import { escolaFixture, limparEscola, titular } from './escola.fixture.js';

if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test'))
  throw new Error('Use um banco terminado em _test.');

type Estado = 'quarentena' | 'liberado' | 'bloqueado';

// O adaptador do Prisma entrega o SQLSTATE em meta.driverAdapterError.cause.originalCode
// (confirmado no ensaio da etapa 4A); o código do Prisma (P2010, P2039, P2002) não identifica a regra.
interface ErroPrisma {
  code?: string;
  meta?: { driverAdapterError?: { cause?: { originalCode?: string; kind?: string; constraint?: { index?: string } } } };
  cause?: { originalCode?: string };
}
export function sqlstate(e: unknown): string {
  const x = e as ErroPrisma;
  return x?.meta?.driverAdapterError?.cause?.originalCode ?? x?.cause?.originalCode ?? x?.code ?? 'SEM_CODIGO';
}
export function restricao(e: unknown): string | undefined {
  return (e as ErroPrisma)?.meta?.driverAdapterError?.cause?.constraint?.index;
}
export async function tentar(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return 'OK';
  } catch (e) {
    return sqlstate(e);
  }
}
export const um = <T>(linhas: readonly T[]): T => {
  const x = linhas[0];
  if (x === undefined) throw new Error('consulta sem linhas');
  return x;
};
export const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
export const TX = { maxWait: 15000, timeout: 30000 };
export const hashDe = (texto: string) => createHash('sha256').update(texto).digest();

// Limpeza de dados de teste que incluem tabelas históricas (biblioteca e anexos). Só em banco cujo nome termina em _test.
// As tabelas históricas têm gatilhos que impedem DELETE; elas são removidas numa transação própria com
// session_replication_role = replica (exige superusuário, como o papel usado nos testes locais). O restante
// segue o caminho normal (limparEscola e exclusão dos usuários), que depende das ações em cascata das FKs.
export async function limparEscolas(escolas: string[], usuarios: string[]) {
  if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test'))
    throw new Error('Limpeza com session_replication_role só é permitida em banco terminado em _test.');
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
    await tx.$executeRawUnsafe('DELETE FROM biblioteca_favoritos WHERE publicacao_id IN (SELECT id FROM biblioteca_publicacoes WHERE escola_origem = ANY($1::uuid[]))', escolas);
    await tx.$executeRawUnsafe('DELETE FROM anexo_proveniencias WHERE escola_destino = ANY($1::uuid[])', escolas);
    await tx.$executeRawUnsafe('DELETE FROM biblioteca_anexo_direitos WHERE escola_origem = ANY($1::uuid[])', escolas);
    await tx.$executeRawUnsafe('DELETE FROM versao_anexos WHERE instituicao_id = ANY($1::uuid[])', escolas);
    await tx.$executeRawUnsafe('DELETE FROM biblioteca_origens WHERE escola_destino = ANY($1::uuid[])', escolas);
    await tx.$executeRawUnsafe('DELETE FROM biblioteca_publicacoes WHERE escola_origem = ANY($1::uuid[])', escolas);
    await tx.$executeRawUnsafe('DELETE FROM anexo_objetos WHERE instituicao_id = ANY($1::uuid[])', escolas);
  }, TX);
  for (const escola of escolas) await limparEscola(escola);
  await db.usuario.deleteMany({ where: { id: { in: usuarios } } });
}
export class Escola {
  private constructor(
    readonly id: string,
    readonly prof: string,
    readonly vinculo: string,
  ) {}

  static async criar(): Promise<Escola> {
    const id = randomUUID();
    const prof = randomUUID();
    await db.usuario.create({
      data: { id: prof, nome: 'Professor de anexos', email: prof + '@example.test', senhaHash: 'inutilizavel', perfil: 'professor' },
    });
    await escolaFixture(id, [prof]);
    const vinculo = await titular(id, prof);
    return new Escola(id, prof, vinculo.id);
  }

  async limpar() {
    await limparEscolas([this.id], [this.prof]);
  }

  async atividade(titulo = 'Atividade de anexos'): Promise<{ a: string; v: string }> {
    const a = randomUUID();
    const v = randomUUID();
    await db.atividade.create({
      data: {
        id: a,
        autorId: this.prof,
        instituicao_id: this.id,
        autor_vinculo_id: this.vinculo,
        versoes: {
          create: {
            id: v,
            instituicao_id: this.id,
            numero: 1,
            status: 'rascunho',
            titulo,
            disciplina: 'Ciências',
            nivelEnsino: '5',
            tempoEstimadoMinutos: 30,
            atipicidade: 'geral',
            descricao: 'Fixture fictícia',
            instrucoesAplicacao: ['instrução'],
            objetivosAprendizagem: ['objetivo'],
            adaptacoesPropostas: [],
          },
        },
      },
    });
    return { a, v };
  }

  async atual(a: string): Promise<string> {
    const r = um(await db.$queryRaw<{ id: string }[]>`
      SELECT v.id FROM atividade_versoes v JOIN atividades t ON t.id = v.atividade_id
       WHERE t.id = ${a}::uuid AND v.numero = t.ultima_versao`);
    return r.id;
  }

  async objeto(estado: Estado = 'quarentena', mime = 'application/pdf', sha?: Buffer): Promise<string> {
    const id = randomUUID();
    const h = sha ?? hashDe(randomUUID());
    await db.$executeRaw`INSERT INTO anexo_objetos (id, instituicao_id, mime, bytes, sha256)
      VALUES (${id}::uuid, ${this.id}::uuid, ${mime}, 1000, ${h}::bytea)`;
    if (estado === 'liberado') await db.$executeRaw`UPDATE anexo_objetos SET estado = 'liberado', inspecionado_em = now() WHERE id = ${id}::uuid`;
    if (estado === 'bloqueado') await db.$executeRaw`UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'malware' WHERE id = ${id}::uuid`;
    return id;
  }

  async anexar(v: string, o: string, slot: number, alt: string | null = null, operacao: string = randomUUID()): Promise<string> {
    const r = um(await db.$queryRaw<{ id: string }[]>`
      INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome, alternativo)
      VALUES (${this.id}::uuid, ${v}::uuid, ${o}::uuid, ${operacao}::uuid, ${slot}, 'arquivo-ficticio', ${alt})
      RETURNING id`);
    return r.id;
  }

  async enviar(v: string) {
    await db.$executeRaw`UPDATE atividade_versoes SET status = 'em_analise', enviada_em = now() WHERE id = ${v}::uuid`;
  }

  async validar(v: string) {
    await this.enviar(v);
    await db.$executeRaw`UPDATE atividade_versoes SET status = 'validada' WHERE id = ${v}::uuid`;
  }

  async estadoObjeto(o: string): Promise<string> {
    const r = um(await db.$queryRaw<{ e: string }[]>`SELECT estado AS e FROM anexo_objetos WHERE id = ${o}::uuid`);
    return r.e;
  }

  // Ordem da proposta para editar e reenviar, dentro de uma transação: trava a atividade (FOR UPDATE),
  // trava os objetos dos itens ativos em ordem de id, cria N+1 em rascunho, incrementa ultima_versao,
  // herda os itens utilizáveis (M2) e, em reenviar, passa a em_analise (G3 valida o conjunto).
  async novaVersao(a: string, statusFinal: 'rascunho' | 'em_analise' = 'rascunho', antesDeTravar?: () => Promise<void>): Promise<string> {
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM atividades WHERE id = ${a}::uuid FOR UPDATE`;
      const ant = um(await tx.$queryRaw<{ id: string; numero: number }[]>`
        SELECT v.id, v.numero FROM atividade_versoes v JOIN atividades t ON t.id = v.atividade_id
         WHERE t.id = ${a}::uuid AND v.numero = t.ultima_versao`);
      if (antesDeTravar) await antesDeTravar();
      await tx.$queryRaw`SELECT 1 FROM anexo_objetos
        WHERE id IN (SELECT objeto_id FROM versao_anexos WHERE versao_id = ${ant.id}::uuid AND removido_em IS NULL)
        ORDER BY id FOR SHARE`;
      const nova = randomUUID();
      const n = Number(ant.numero) + 1;
      await tx.$executeRaw`INSERT INTO atividade_versoes (id, atividade_id, numero, titulo, disciplina, nivel_ensino,
          tempo_estimado_minutos, atipicidade, descricao, objetivos_aprendizagem, instrucoes_aplicacao, adaptacoes_propostas, instituicao_id)
        SELECT ${nova}::uuid, atividade_id, ${n}::int, titulo, disciplina, nivel_ensino, tempo_estimado_minutos, atipicidade,
               descricao, objetivos_aprendizagem, instrucoes_aplicacao, adaptacoes_propostas, instituicao_id
          FROM atividade_versoes WHERE id = ${ant.id}::uuid`;
      await tx.$executeRaw`UPDATE atividades SET ultima_versao = ${n}::int WHERE id = ${a}::uuid`;
      await tx.$executeRaw`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, herdado_de, slot, nome, alternativo)
        SELECT va.instituicao_id, ${nova}::uuid, va.objeto_id, va.operacao, va.id, va.slot, va.nome, va.alternativo
          FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
         WHERE va.versao_id = ${ant.id}::uuid AND va.removido_em IS NULL AND o.estado IN ('quarentena','liberado')`;
      if (statusFinal !== 'rascunho')
        await tx.$executeRaw`UPDATE atividade_versoes SET status = 'em_analise', enviada_em = now() WHERE id = ${nova}::uuid`;
      return nova;
    }, TX);
  }

  async publicacao(v: string): Promise<string> {
    const pub = randomUUID();
    await db.$executeRaw`INSERT INTO biblioteca_publicacoes (id, escola_origem, versao_origem, vinculo_publicador, chave_operacao, versao_numero,
        credito, origem_publica, termos_versao, termos_aceitos, permite_copia_adaptacao, titulo, descricao, disciplina, nivel, objetivos, instrucoes)
      VALUES (${pub}::uuid, ${this.id}::uuid, ${v}::uuid, ${this.vinculo}::uuid, gen_random_uuid(), 1, 'Crédito fictício', 'Escola de teste', '1', 'aceitos', true,
        'Publicação de teste', 'Teste', 'Ciências', '5º Ano', ARRAY['o'], ARRAY['i'])`;
    return pub;
  }
}

// TRUNCATE exige trava exclusiva de tabela. Para não bloquear outras suítes que rodam em paralelo, cada tentativa
// usa lock_timeout curto e é repetida em 55P03. A transação sempre termina em erro, então nada é truncado de verdade.
export async function truncarDesfeito(sql: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const r = await tentar(() =>
      db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '300ms'");
        await tx.$executeRawUnsafe(sql);
        throw new Error('desfazer');
      }, TX),
    );
    if (r !== '55P03') return r;
    await pausa(150);
  }
  return '55P03';
}
