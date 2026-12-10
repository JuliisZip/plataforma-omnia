import { pesquisar } from './pesquisa.js';
import { assistenteAtivo, assistenteExternoAtivo } from '../../shared/assistente-config.js';
import { pesquisarNaFonteExterna, validarCorpoDaBuscaExterna } from '../assistente/fonte-externa/externo.service.js';
import { logger } from '../../shared/logger.js';
import {
  ErroDeLimiteDoAssistente, FalhaDoAssistente, pesquisarComAssistente, registrarAuditoria, validarCorpoDoAssistente, type DadosDeAuditoria, type PapelDoAssistente,
} from '../assistente/assistente.service.js';
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';
import { z, uuidSchema } from '../../shared/validation.js';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { contexto, escolar } from '../instituicoes/contexto.js';
import { criar } from '../atividades/atividades.service.js';

export const bibliotecaRouter = Router();
bibliotecaRouter.use(requireAuth, requireRole('professor', 'aluno'));
const docente = requireRole('professor');
const ausente = () => new AppError(404, 'NOT_FOUND', 'Material indisponível.');
const conflito = () => new AppError(409, 'CONFLICT', 'A operação mudou. Atualize a página.');
const campos = Prisma.sql`p.id, p.titulo, p.descricao, p.disciplina, p.nivel, p.objetivos, p.instrucoes,
  p.credito, p.origem_publica, p.versao_numero, p.termos_aceitos, p.permite_copia_adaptacao`;
const ativo = Prisma.sql`p.retirada_em IS NULL AND EXISTS (SELECT FROM vinculos_institucionais v
  JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.id=p.vinculo_publicador AND i.ativa
  AND v.confirmado_em<=now() AND v.inicio_em<=now() AND (v.fim_em IS NULL OR v.fim_em>now()))`;
const leitura = 'Autorizo a leitura gratuita desta versão por professores e alunos do Omnia.';
const adaptacao =
  ' Além da leitura, autorizo professores de qualquer instituição no Omnia a copiar e adaptar esta versão para fins educacionais, com atribuição e nova curadoria antes da distribuição.';
const termos = (copia: boolean) => leitura + (copia ? adaptacao : '');
bibliotecaRouter.get('/termos', (_req, res) => res.json({ versao: '1', leitura, adaptacao: termos(true) }));
bibliotecaRouter.get(
  '/minhas/:versao',
  docente,
  escolar(async (req, res) => {
    const { tx, escola, vinculo } = contexto(),
      versao = uuidSchema.parse(req.params.versao);
    const [item] = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM biblioteca_publicacoes WHERE escola_origem=${escola}::uuid AND vinculo_publicador=${vinculo}::uuid AND versao_origem=${versao}::uuid AND retirada_em IS NULL`;
    res.json({ id: item?.id ?? null });
  }),
);
// Assistente de pesquisa (fase 5). Herda requireAuth e requireRole('professor','aluno') do bibliotecaRouter (psicólogo e administrador: 403).
// Com ASSISTENTE_ATIVO desligada a rota "não existe": segue para o 404 padrão de rota desconhecida, sem corpo nem cabeçalho próprios.
// O serviço recebe os MESMOS fragmentos de campos e de visibilidade que /pesquisa usa. A auditoria é gravada DEPOIS de responder, sem esperar.
// Nos caminhos de erro quem escreve a resposta é o tratador de erros, DEPOIS desta rota, e o cliente pode abortar a conexão antes disso.
// 'finish' não é emitido quando a resposta não chega a ser escrita (a linha de auditoria se perdia: medido na 5.34). 'close' é emitido nos dois
// casos, uma só vez por resposta, MAS já pode ter sido emitido antes de o ouvinte existir (cliente que abortou durante o serviço): nesse caso
// `res.destroyed` é verdadeiro (medido no Node v22: destroyed=true, closed=true, nenhum evento novo) e a gravação é feita na hora. Em qualquer
// dos caminhos a linha é gravada exatamente uma vez.
const depoisDeResponder = (res: import('express').Response, auditoria: DadosDeAuditoria) => {
  const gravar = () => void registrarAuditoria(auditoria);
  if (res.destroyed) gravar();
  else res.once('close', gravar);
};
bibliotecaRouter.post('/assistente/pesquisa', async (req, res, next) => {
  if (!assistenteAtivo()) return next(); // só a flag: com ela desligada, outra variável ASSISTENTE_* inválida não vira 500
  res.set('Cache-Control', 'no-store');
  const corpo = validarCorpoDoAssistente(req.body); // 400 sem auditoria
  const usuario = res.locals.auth.usuario;
  try {
    const { resposta, auditoria } = await pesquisarComAssistente(
      { usuarioId: usuario.id, papel: usuario.perfil as PapelDoAssistente, escola: req.get('X-Instituicao-Id') ?? '', ...corpo },
      { campos, ativo },
    );
    res.json(resposta);
    void registrarAuditoria(auditoria);
  } catch (erro) {
    if (erro instanceof ErroDeLimiteDoAssistente) {
      res.set('Retry-After', String(erro.retryAfter));
      depoisDeResponder(res, erro.auditoria);
    } else if (erro instanceof FalhaDoAssistente) {
      // Só o NOME e o CÓDIGO do erro: nunca a mensagem (pode trazer trecho do SQL ou da consulta) nem os parâmetros.
      const causa = erro.causa as { name?: unknown; code?: unknown } | null;
      logger.error({ erro: typeof causa?.name === 'string' ? causa.name : 'desconhecido', codigo: typeof causa?.code === 'string' ? causa.code : null }, 'Falha no assistente de pesquisa');
      depoisDeResponder(res, erro.auditoria);
    }
    throw erro;
  }
});
// Busca externa do assistente (fase 5, fatia 2). SÓ professor (aluno: 403), SÓ com ASSISTENTE_ATIVO e ASSISTENTE_EXTERNO_ATIVO (senão 404,
// sem corpo próprio). O corpo é só { busca }: os termos enviados à fonte são SEMPRE recalculados aqui no servidor. Limite de uso, 429 e
// auditoria seguem o mesmo caminho da busca interna.
bibliotecaRouter.post('/assistente/externa', async (req, res, next) => {
  if (!assistenteAtivo() || !assistenteExternoAtivo()) return next();
  const usuario = res.locals.auth.usuario;
  if (usuario.perfil !== 'professor') throw new AppError(403, 'FORBIDDEN', 'Perfil sem permissão.');
  res.set('Cache-Control', 'no-store');
  const corpo = validarCorpoDaBuscaExterna(req.body); // 400 sem auditoria
  try {
    const { resposta, auditoria } = await pesquisarNaFonteExterna({ usuarioId: usuario.id, papel: 'professor', busca: corpo.busca });
    res.json(resposta);
    void registrarAuditoria(auditoria);
  } catch (erro) {
    if (erro instanceof ErroDeLimiteDoAssistente) {
      res.set('Retry-After', String(erro.retryAfter));
      depoisDeResponder(res, erro.auditoria);
    } else if (erro instanceof FalhaDoAssistente) {
      const causa = erro.causa as { name?: unknown; code?: unknown } | null;
      logger.error({ erro: typeof causa?.name === 'string' ? causa.name : 'desconhecido', codigo: typeof causa?.code === 'string' ? causa.code : null }, 'Falha na busca externa do assistente');
      depoisDeResponder(res, erro.auditoria);
    }
    throw erro;
  }
});
bibliotecaRouter.post('/pesquisa', async (req,res) => {
  const p = z.object({busca:z.string().trim().min(1).max(200), disciplina:z.string().max(100).optional(),
    nivel:z.string().max(80).optional(), pagina:z.number().int().min(1).max(10000).default(1),
    favoritos:z.boolean().default(false)}).strict().parse(req.body);
  res.set('Cache-Control','no-store').json(await pesquisar(p.busca,p.disciplina,p.nivel,p.pagina,p.favoritos,
    res.locals.auth.usuario.id,req.get('X-Instituicao-Id') ?? '',campos,ativo));
});
bibliotecaRouter.get('/publicacoes', async (req, res) => {
  const { busca, disciplina, nivel, pagina, favoritos } = z
    .object({
      busca: z.string().trim().max(200).default(''),
      disciplina: z.string().max(100).optional(),
      nivel: z.string().max(80).optional(),
      pagina: z.coerce.number().int().min(1).max(10000).default(1),
      favoritos: z.enum(['sim']).optional(),
    })
    .strict()
    .parse(req.query);
  const usuario = res.locals.auth.usuario.id;
  const rows =
    await db.$queryRaw`SELECT ${campos}, f.usuario_id IS NOT NULL AS favorito, EXISTS (SELECT FROM vinculos_institucionais meu WHERE meu.id=p.vinculo_publicador AND meu.usuario_id=${usuario}::uuid AND meu.instituicao_id::text=${req.get('X-Instituicao-Id') ?? ''}) AS pode_retirar
    FROM biblioteca_publicacoes p LEFT JOIN biblioteca_favoritos f ON f.publicacao_id=p.id AND f.usuario_id=${usuario}::uuid
    WHERE ${ativo} AND strpos(lower(concat_ws(' ',p.titulo,p.descricao,p.disciplina,p.nivel,p.credito)),lower(${busca}))>0
    ${disciplina ? Prisma.sql`AND p.disciplina=${disciplina}` : Prisma.empty}
    ${nivel ? Prisma.sql`AND p.nivel=${nivel}` : Prisma.empty}
    ${favoritos ? Prisma.sql`AND f.usuario_id IS NOT NULL` : Prisma.empty}
    ORDER BY p.publicada_em DESC,p.id LIMIT 20 OFFSET ${(pagina - 1) * 20}`;
  res.json(rows);
});
bibliotecaRouter.get('/publicacoes/:id', async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const rows = await db.$queryRaw<
    unknown[]
  >`SELECT ${campos} FROM biblioteca_publicacoes p WHERE p.id=${id}::uuid AND ${ativo}`;
  if (!rows.length) throw ausente();
  res.json(rows[0]);
});
bibliotecaRouter.put('/favoritos/:id', async (req, res) => {
  const id = uuidSchema.parse(req.params.id),
    usuario = res.locals.auth.usuario.id;
  await db.$transaction(async (tx) => {
    if (
      !(
        await tx.$queryRaw<
          unknown[]
        >`SELECT p.id FROM biblioteca_publicacoes p WHERE p.id=${id}::uuid AND ${ativo} FOR SHARE OF p`
      ).length
    )
      throw ausente();
    await tx.$executeRaw`INSERT INTO biblioteca_favoritos VALUES (${usuario}::uuid,${id}::uuid) ON CONFLICT DO NOTHING`;
  });
  res.status(204).end();
});
bibliotecaRouter.delete('/favoritos/:id', async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  await db.$executeRaw`DELETE FROM biblioteca_favoritos WHERE publicacao_id=${id}::uuid AND usuario_id=${res.locals.auth.usuario.id}::uuid`;
  res.status(204).end();
});
bibliotecaRouter.post(
  '/publicacoes',
  docente,
  escolar(async (req, res) => {
    const input = z
      .object({
        versaoId: uuidSchema,
        chave: uuidSchema,
        credito: z.string().trim().min(2).max(160),
        origem: z.string().trim().min(1).max(200),
        permiteCopia: z.boolean(),
        termosVersao: z.literal('1'),
        aceito: z.literal(true),
      })
      .strict()
      .parse(req.body);
    const { tx, escola, vinculo, ator } = contexto();
    await tx.$queryRaw`SELECT id FROM atividade_versoes WHERE id=${input.versaoId}::uuid AND instituicao_id=${escola}::uuid FOR UPDATE`;
    const v = await tx.atividadeVersao.findFirst({
      where: {
        id: input.versaoId,
        instituicao_id: escola,
        atividade: { autorId: ator, autor_vinculo_id: vinculo },
      },
      include: { parecer: true },
    });
    if (!v) throw ausente();
    const existentes = await tx.$queryRaw<
      { id: string; igual: boolean; encerrada: boolean }[]
    >`SELECT id,retirada_em IS NOT NULL AS encerrada,(versao_origem=${v.id}::uuid AND credito=${input.credito}
    AND origem_publica=${input.origem} AND permite_copia_adaptacao=${input.permiteCopia}) AS igual FROM biblioteca_publicacoes
    WHERE escola_origem=${escola}::uuid AND vinculo_publicador=${vinculo}::uuid AND chave_operacao=${input.chave}::uuid`;
    if (existentes[0]) {
      if (!existentes[0].igual || existentes[0].encerrada) throw conflito();
      return res.json({ id: existentes[0].id });
    }
    // Verificação conservadora complementa a revisão humana do texto pedagógico.
    const textoPublico = [
      input.credito,
      input.origem,
      v.titulo,
      v.descricao,
      v.disciplina,
      v.nivelEnsino,
      ...v.objetivosAprendizagem,
      ...v.instrucoesAplicacao,
    ].join('\n');
    if (
      /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b|\b(?:\(\d{2}\)\s*|\d{2}[ -])\d{4,5}[- ]\d{4}\b/i.test(
        textoPublico,
      )
    )
      throw new AppError(
        422,
        'PRIVATE_DATA',
        'Revise a prévia e remova contatos ou identificadores antes de publicar.',
      );
    const inst = await tx.instituicoes.findUniqueOrThrow({ where: { id: escola } });
    if (input.origem !== inst.nome || v.status !== 'validada' || v.parecer?.decisao !== 'aprovada')
      throw conflito();
    if (
      (
        await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM biblioteca_origens WHERE atividade_derivada=${v.atividadeId}::uuid`
      ).length
    )
      throw conflito();
    const revisao = await tx.eventos_gestao.findFirst({
      where: { instituicao_id: escola, entidade: 'biblioteca_versao', chave_recurso: v.id },
      orderBy: [{ ocorrido_em: 'desc' }, { id: 'desc' }],
    });
    if (revisao && revisao.operacao !== 'liberar_nova_autorizacao') throw conflito();
    const rows = await tx.$queryRaw<{ id: string }[]>`INSERT INTO biblioteca_publicacoes
    (escola_origem,versao_origem,vinculo_publicador,chave_operacao,versao_numero,credito,origem_publica,termos_versao,termos_aceitos,permite_copia_adaptacao,titulo,descricao,disciplina,nivel,objetivos,instrucoes)
    VALUES (${escola}::uuid,${v.id}::uuid,${vinculo}::uuid,${input.chave}::uuid,${v.numero},${input.credito},${inst.nome},'1',${termos(input.permiteCopia)},${input.permiteCopia},${v.titulo},${v.descricao},${v.disciplina},${v.nivelEnsino},${v.objetivosAprendizagem}::text[],${v.instrucoesAplicacao}::text[]) ON CONFLICT DO NOTHING RETURNING id`;
    if (!rows.length) throw conflito();
    res.status(201).json(rows[0]);
  }),
);
bibliotecaRouter.delete(
  '/publicacoes/:id',
  docente,
  escolar(async (req, res) => {
    const { tx, escola, vinculo, ator } = contexto(),
      id = uuidSchema.parse(req.params.id);
    const row = await tx.$queryRaw<
      { retirada_em: Date | null }[]
    >`SELECT retirada_em FROM biblioteca_publicacoes WHERE id=${id}::uuid
    AND escola_origem=${escola}::uuid AND vinculo_publicador=${vinculo}::uuid FOR UPDATE`;
    if (!row[0]) throw ausente();
    if (!row[0].retirada_em) {
      await tx.$executeRaw`UPDATE biblioteca_publicacoes SET retirada_em=clock_timestamp() WHERE id=${id}::uuid`;
      await tx.eventos_gestao.create({
        data: {
          instituicao_id: escola,
          ator_usuario_id: ator,
          ator_vinculo_id: vinculo,
          operacao: 'retirar',
          entidade: 'biblioteca_publicacao',
          chave_recurso: id,
          motivo: 'Retirada voluntária pelo autor',
        },
      });
    }
    res.status(204).end();
  }),
);
bibliotecaRouter.post(
  '/publicacoes/:id/copias',
  docente,
  escolar(async (req, res) => {
    const { tx, escola, vinculo } = contexto(),
      id = uuidSchema.parse(req.params.id);
    const { chave, minutos } = z
      .object({ chave: uuidSchema, minutos: z.number().int().min(1).max(1440) })
      .strict()
      .parse(req.body);
    await tx.$queryRaw`SELECT id FROM vinculos_institucionais WHERE id=${vinculo}::uuid FOR UPDATE`;
    const prev = await tx.$queryRaw<
      { atividade_derivada: string; publicacao_id: string; tempo_estimado_minutos: number }[]
    >`SELECT o.atividade_derivada,o.publicacao_id,v.tempo_estimado_minutos FROM biblioteca_origens o JOIN atividade_versoes v
    ON v.atividade_id=o.atividade_derivada AND v.numero=1 WHERE o.escola_destino=${escola}::uuid AND o.vinculo_destino=${vinculo}::uuid AND o.chave_operacao=${chave}::uuid`;
    if (prev[0]) {
      if (prev[0].publicacao_id !== id || prev[0].tempo_estimado_minutos !== minutos) throw conflito();
      return res.json({ id: prev[0].atividade_derivada });
    }
    const rows = await tx.$queryRaw<
      {
        titulo: string;
        descricao: string;
        disciplina: string;
        nivel: string;
        objetivos: string[];
        instrucoes: string[];
      }[]
    >`SELECT ${campos} FROM biblioteca_publicacoes p WHERE p.id=${id}::uuid AND ${ativo} AND p.permite_copia_adaptacao FOR SHARE OF p`;
    const p = rows[0];
    if (!p) throw ausente();
    const nova = await criar(res.locals.auth.usuario, {
      titulo: p.titulo,
      descricao: p.descricao,
      disciplina: p.disciplina,
      nivelEnsino: p.nivel,
      objetivosAprendizagem: p.objetivos,
      instrucoesAplicacao: p.instrucoes,
      tempoEstimadoMinutos: minutos,
      atipicidade: 'geral',
      adaptacoesPropostas: [],
    });
    await tx.$executeRaw`INSERT INTO biblioteca_origens (atividade_derivada,escola_destino,vinculo_destino,publicacao_id,chave_operacao)
    VALUES (${nova.id}::uuid,${escola}::uuid,${vinculo}::uuid,${id}::uuid,${chave}::uuid)`;
    res.status(201).json({ id: nova.id });
  }),
);
