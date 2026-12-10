import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Usuario } from '@prisma/client';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';
import { env } from '../../config.js';

// Refresh tokens são aleatórios: basta guardar seu hash para comparação.
// Senhas humanas usam bcrypt, que torna tentativas de adivinhação mais custosas.
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const unauthorized = () => new AppError(401, 'UNAUTHENTICATED', 'Credenciais ou sessão inválidas.');
// Seleciona explicitamente o que pode sair pela API, evitando expor senhaHash.
export const usuarioSeguro = (u: Usuario) => ({ id: u.id, nome: u.nome, email: u.email, perfil: u.perfil });
// Hash válido para manter a verificação de senha também quando o e-mail não existe.
const dummyHash = bcrypt.hashSync('non-user-comparison-only', 12);

// O JWT identifica usuário (sub) e sessão (sid); o perfil vem do banco.
function tokenAcesso(usuarioId: string, sessaoId: string) {
  return jwt.sign({ sid: sessaoId }, env.JWT_SECRET, {
    subject: usuarioId, algorithm: 'HS256', expiresIn: '15m', issuer: 'omnia-api', audience: 'omnia-client',
  });
}

// Mesmo no serviço, o cadastro público fixa o perfil para impedir elevação de privilégios.
export async function cadastrar(input: { nome: string; email: string; senha: string; perfil?: 'aluno' }) {
  const usuario = await db.usuario.create({ data: {
    nome: input.nome, email: input.email, senhaHash: await bcrypt.hash(input.senha, 12), perfil: 'aluno',
  } });
  return usuarioSeguro(usuario);
}

// Cada login cria uma sessão independente: acesso por 15 minutos e renovação por 7 dias.
export async function login(email: string, senha: string) {
  const usuario = await db.usuario.findUnique({ where: { email } });
  const correta = await bcrypt.compare(senha, usuario?.senhaHash ?? dummyHash);
  if (!usuario || !correta || !usuario.ativo) throw unauthorized();
  const refreshToken = randomBytes(48).toString('hex');
  const sessao = await db.$transaction(async tx => {
    const rows = await tx.$queryRaw<{ativo: boolean; senha_hash: string}[]>`SELECT ativo, senha_hash FROM usuarios WHERE id=${usuario.id}::uuid FOR UPDATE`;
    if (!rows[0]?.ativo || rows[0].senha_hash !== usuario.senhaHash) throw unauthorized();
    return tx.sessao.create({ data: {
      usuarioId: usuario.id, tokenHash: hash(refreshToken), expiraEm: new Date(Date.now() + 7 * 86400_000),
    } });
  });
  return { token: tokenAcesso(usuario.id, sessao.id), refreshToken, expiresIn: 900, usuario: usuarioSeguro(usuario) };
}

// Revoga a sessão antiga e cria a substituta na mesma transação.
// Se qualquer etapa falhar, o banco desfaz a operação inteira.
export async function renovar(refreshToken: string) {
  const novoToken = randomBytes(48).toString('hex');
  const sessao = await db.$transaction(async tx => {
    const candidata = await tx.sessao.findUnique({ where: { tokenHash: hash(refreshToken) }, select: {usuarioId: true} });
    if (!candidata) throw unauthorized();
    await tx.$queryRaw`SELECT id FROM usuarios WHERE id=${candidata.usuarioId}::uuid FOR UPDATE`;
    const atual = await tx.sessao.findUnique({ where: { tokenHash: hash(refreshToken) }, include: { usuario: true } });
    if (!atual || atual.revogadaEm || atual.expiraEm <= new Date() || !atual.usuario.ativo) throw unauthorized();
    // Consumo condicional impede duas renovações simultâneas do mesmo token.
    const consumed = await tx.sessao.updateMany({
      where: { id: atual.id, revogadaEm: null, expiraEm: { gt: new Date() } }, data: { revogadaEm: new Date() },
    });
    if (consumed.count !== 1) throw unauthorized();
    // Mantém o prazo original: renovar não prolonga indefinidamente a sessão.
    return tx.sessao.create({ data: {
      usuarioId: atual.usuarioId, tokenHash: hash(novoToken), expiraEm: atual.expiraEm,
    } });
  });
  return { token: tokenAcesso(sessao.usuarioId, sessao.id), refreshToken: novoToken, expiresIn: 900 };
}

// Verifica a assinatura/validade do JWT antes de consultar a sessão persistida.
export async function autenticar(token: string) {
  let claims: jwt.JwtPayload;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'omnia-api', audience: 'omnia-client' });
    if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || typeof decoded.sid !== 'string') throw unauthorized();
    claims = decoded;
  } catch { throw unauthorized(); }
  // Consultar o banco permite rejeitar sessões revogadas e contas desativadas
  // mesmo quando o JWT ainda não expirou, além de obter o perfil atualizado.
  const sessao = await db.sessao.findUnique({ where: { id: claims.sid }, include: { usuario: true } });
  if (!sessao || sessao.usuarioId !== claims.sub || sessao.revogadaEm || sessao.expiraEm <= new Date() || !sessao.usuario.ativo) throw unauthorized();
  return { usuario: usuarioSeguro(sessao.usuario), sessaoId: sessao.id };
}

// Encerra apenas a sessão autenticada, preservando outros logins do usuário.
export async function logout(sessaoId: string) {
  await db.sessao.updateMany({ where: { id: sessaoId, revogadaEm: null }, data: { revogadaEm: new Date() } });
}

// Encerra a sessão do navegador mesmo com o access token expirado.
export async function logoutRefresh(refreshToken: string) {
  await db.sessao.updateMany({ where: { tokenHash: hash(refreshToken), revogadaEm: null }, data: { revogadaEm: new Date() } });
}
