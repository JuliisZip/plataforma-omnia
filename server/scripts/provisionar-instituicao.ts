// Procedimento offline para o operador que controla o acesso ao PostgreSQL.
// A origem aprovada fornece UUIDs explícitos; nomes e e-mails não resolvem identidade.
import 'dotenv/config';
import { confirmado } from '../src/modules/instituicoes/contexto.js';
import bcrypt from 'bcryptjs';
import { readFile } from 'node:fs/promises';
import { z, uuidSchema as id } from '../src/shared/validation.js';
import { db } from '../src/shared/database.js';
const origem = z.string().trim().min(3).max(300);
const base = z.object({ instituicao: id, operador: id, fonte: origem });
const entrada = z.discriminatedUnion('operacao', [
  base.extend({ operacao: z.literal('bootstrap'), nome: origem, administrador: id }).strict(),
  base
    .extend({
      operacao: z.literal('importar-vinculo'),
      usuario: id,
      vinculo: id,
      papel: z.enum(['professor', 'psicologo', 'aluno']),
    })
    .strict(),
  base
    .extend({
      operacao: z.literal('importar-lote'),
      lote: id,
      itens: z
        .array(
          z
            .object({
              tabela: z.enum([
                'turma',
                'atividade',
                'versao',
                'parecer',
                'aplicacao',
                'destinatario',
                'progresso',
                'resposta',
                'feedback',
                'aviso',
                'favorito',
              ]),
              chave: z.record(z.string(), id),
            })
            .strict(),
        )
        .min(1)
        .max(1000),
    })
    .strict(),
]);
try {
  const local = new URL(process.env.DATABASE_URL!);
  if (
    !['localhost', '127.0.0.1'].includes(local.hostname) ||
    !local.pathname.endsWith('_test') ||
    process.env.NODE_ENV !== 'test'
  )
    throw Error();
  const m = entrada.parse(JSON.parse(await readFile(process.argv[2]!, 'utf8')));
  await db.$transaction(async (tx) => {
    const operador = await tx.usuario.findUniqueOrThrow({
      where: { id: m.operador, ativo: true, perfil: 'admin' },
      select: { senhaHash: true },
    });
    if (
      !process.env.OMNIA_OPERADOR_SENHA ||
      !(await bcrypt.compare(process.env.OMNIA_OPERADOR_SENHA, operador.senhaHash))
    )
      throw Error();
    if (m.operacao === 'bootstrap') {
      await tx.usuario.findUniqueOrThrow({ where: { id: m.administrador, perfil: 'admin', ativo: true } });
      await tx.instituicoes.create({ data: { id: m.instituicao, nome: m.nome } });
      await tx.vinculos_institucionais.create({
        data: {
          instituicao_id: m.instituicao,
          usuario_id: m.administrador,
          papel: 'admin',
          referencia_fonte: m.fonte,
          confirmado_em: new Date(),
          confirmado_por: m.operador,
        },
      });
    } else {
      await tx.$queryRaw`SELECT id FROM instituicoes WHERE id=${m.instituicao}::uuid AND ativa FOR UPDATE`;
      await tx.instituicoes.findUniqueOrThrow({ where: { id: m.instituicao, ativa: true } });
      await tx.vinculos_institucionais.findFirstOrThrow({
        where: { instituicao_id: m.instituicao, usuario_id: m.operador, papel: 'admin', ...confirmado() },
      });
      if (m.operacao === 'importar-vinculo') {
        await tx.usuario.findUniqueOrThrow({ where: { id: m.usuario, perfil: m.papel, ativo: true } });
        await tx.vinculos_institucionais.create({
          data: {
            id: m.vinculo,
            usuario_id: m.usuario,
            papel: m.papel,
            instituicao_id: m.instituicao,
            referencia_fonte: m.fonte,
          },
        });
      } else {
        const rows = m.itens.map((i) => ({
          lote_id: m.lote,
          tabela_origem: i.tabela,
          chave_origem: JSON.stringify(
            Object.fromEntries(Object.entries(i.chave).sort(([a], [b]) => a.localeCompare(b))),
          ),
          referencia_fonte: m.fonte,
          instituicao_candidata_id: m.instituicao,
          estado: 'pendente',
        }));
        if (new Set(rows.map((r) => r.tabela_origem + '|' + r.chave_origem)).size !== rows.length)
          throw Error();
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${m.lote}::text, 0))`;
        const anterior = await tx.conciliacao_legado.findMany({ where: { lote_id: m.lote } });
        if (anterior.length) {
          if (
            anterior.length !== rows.length ||
            !rows.every((r) =>
              anterior.some(
                (a) =>
                  a.instituicao_candidata_id === r.instituicao_candidata_id &&
                  a.referencia_fonte === r.referencia_fonte &&
                  a.tabela_origem === r.tabela_origem &&
                  a.chave_origem === r.chave_origem,
              ),
            )
          )
            throw Error();
          return;
        }
        await tx.conciliacao_legado.createMany({ data: rows });
      }
    }
    await tx.eventos_gestao.create({
      data: {
        instituicao_id: m.instituicao,
        ator_usuario_id: m.operador,
        operacao: m.operacao,
        entidade: 'provisionamento',
        chave_recurso:
          m.operacao === 'importar-lote' ? m.lote : m.operacao === 'bootstrap' ? m.administrador : m.vinculo,
        motivo: m.fonte,
      },
    });
  });
  console.log('Procedimento institucional concluído.');
} catch {
  console.error('Procedimento recusado. Confira ambiente, referências e autorização do manifesto.');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
