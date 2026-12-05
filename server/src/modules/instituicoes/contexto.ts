import { AsyncLocalStorage } from 'node:async_hooks';
import type { Request, RequestHandler, Response } from 'express';
import { Prisma } from '@prisma/client';
import type { Perfil } from '@prisma/client';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';
import { uuidSchema } from '../../shared/validation.js';

type Contexto = {
  tx: Prisma.TransactionClient;
  escola: string;
  vinculo: string;
  ator: string;
  papel: Perfil;
};
const atual = new AsyncLocalStorage<Contexto>();
export function contexto() {
  const valor = atual.getStore();
  if (!valor) throw new Error('Contexto escolar ausente.');
  return valor;
}
export function vigente(agora = new Date()) {
  return { inicio_em: { lte: agora }, OR: [{ fim_em: null }, { fim_em: { gt: agora } }] };
}
export function confirmado() {
  return { ...vigente(), confirmado_em: { lte: new Date() } };
}

type Resposta = {
  locals: Response['locals'];
  status(codigo: number): Resposta;
  json(corpo: unknown): void;
  end(): void;
};
export type OperacaoEscolar = (req: Request, res: Resposta) => Promise<unknown>;

// Operações escolares compartilham o lock da escola. Alterações administrativas
// de vínculo, designação e responsabilidade o obtêm com exclusividade.
export function escolar(operacao: OperacaoEscolar): RequestHandler {
  return async (req, res) => {
    const id = uuidSchema.safeParse(req.get('X-Instituicao-Id'));
    if (!id.success) throw new AppError(400, 'INVALID_CONTEXT', 'Selecione uma instituição válida.');
    const usuario = res.locals.auth.usuario;
    const escola = id.data;
    let codigo = 200;
    let corpo: unknown;
    const resposta: Resposta = {
      locals: res.locals,
      status(n) {
        codigo = n;
        return this;
      },
      json(valor) {
        corpo = valor;
      },
      end() {},
    };
    await db.$transaction(
      async (tx) => {
        const modo =
          usuario.perfil === 'admin' && req.method !== 'GET' ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`;
        const escolas = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM instituicoes WHERE id=${escola}::uuid AND ativa ${modo}`;
        const vinculo =
          escolas.length &&
          (await tx.vinculos_institucionais.findFirst({
            where: { instituicao_id: escola, usuario_id: usuario.id, papel: usuario.perfil, ...confirmado() },
            select: { id: true },
          }));
        if (!vinculo) throw new AppError(403, 'FORBIDDEN', 'Sem acesso à instituição.');
        await atual.run({ tx, escola, vinculo: vinculo.id, ator: usuario.id, papel: usuario.perfil }, () =>
          operacao(req, resposta),
        );
      },
      { isolationLevel: 'ReadCommitted', timeout: 15000 },
    );
    if (codigo === 204) res.status(codigo).end();
    else res.status(codigo).json(corpo);
  };
}

// Como `escolar`, mas para quem precisa de mais de uma transação por requisição (por exemplo, o envio de arquivos, que não
// pode manter uma transação aberta enquanto recebe os bytes) ou da resposta em fluxo. Estabelece a mesma sessão, o mesmo
// bloqueio compartilhado da escola e o mesmo vínculo confirmado, executa `operacao` dentro de uma transação e devolve o
// resultado depois do commit. Não substitui `escolar`: as rotas certificadas continuam usando-o sem alteração.
export async function emEscola<T>(req: Request, res: { locals: Response['locals'] }, operacao: () => Promise<T>): Promise<T> {
  const id = uuidSchema.safeParse(req.get('X-Instituicao-Id'));
  if (!id.success) throw new AppError(400, 'INVALID_CONTEXT', 'Selecione uma instituição válida.');
  const usuario = res.locals.auth.usuario;
  const escola = id.data;
  let resultado!: T;
  await db.$transaction(
    async (tx) => {
      const modo = usuario.perfil === 'admin' && req.method !== 'GET' ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`;
      const escolas = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM instituicoes WHERE id=${escola}::uuid AND ativa ${modo}`;
      const vinculo =
        escolas.length &&
        (await tx.vinculos_institucionais.findFirst({
          where: { instituicao_id: escola, usuario_id: usuario.id, papel: usuario.perfil, ...confirmado() },
          select: { id: true },
        }));
      if (!vinculo) throw new AppError(403, 'FORBIDDEN', 'Sem acesso à instituição.');
      resultado = await atual.run({ tx, escola, vinculo: vinculo.id, ator: usuario.id, papel: usuario.perfil }, operacao);
    },
    { isolationLevel: 'ReadCommitted', timeout: 15000 },
  );
  return resultado;
}
