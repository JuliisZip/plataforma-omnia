import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import { db } from '../../shared/database.js';
import { env } from '../../config.js';
import { AppError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { enviarEmailBrevo } from './brevo.service.js';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const indisponivel = () => new AppError(503, 'MAIL_UNAVAILABLE', 'Recuperação temporariamente indisponível.');
const invalido = () => new AppError(410, 'INVALID_RESET_TOKEN', 'Link inválido ou expirado.');

// Conta profissional permanece inativa até a decisão de um administrador da escola.
export async function solicitarAcesso(input: { nome: string; email: string; senha: string; perfil: 'professor' | 'psicologo'; instituicao: string }) {
  const senhaHash = await bcrypt.hash(input.senha, 12);
  await db.$transaction(async tx => {
    const escolas = await tx.$queryRaw<{id: string}[]>`SELECT id FROM instituicoes WHERE ativa AND (codigo_origem=${input.instituicao} OR id::text=${input.instituicao}) FOR SHARE`;
    if (escolas.length !== 1) throw new AppError(400, 'INVALID_INSTITUTION', 'Código de instituição inválido.');
    const u = await tx.usuario.create({data: {nome: input.nome, email: input.email, senhaHash, perfil: input.perfil, ativo: false}});
    await tx.solicitacaoAcesso.create({data: {usuarioId: u.id, instituicaoId: escolas[0]!.id}});
  });
}

// Em desenvolvimento, o envio pode ser inspecionado em arquivo privado, fora do projeto.
// Em produção, exige um remetente verificado e chave de um serviço de e-mail real.
function modoEmail() {
  if (process.env.BREVO_API_KEY && process.env.OMNIA_EMAIL_FROM) return 'brevo';
  if (env.NODE_ENV !== 'production' && process.env.OMNIA_EMAIL_DEV === 'true') return 'arquivo';
  throw indisponivel();
}
async function entregarLink(email: string, token: string, modo: 'brevo' | 'arquivo') {
  const url = new URL('/redefinir-senha', env.CORS_ORIGIN);
  url.searchParams.set('token', token);
  const texto = `Você solicitou a redefinição de senha da Omnia. Acesse em até 30 minutos: ${url.href}\nSe não solicitou, ignore este e-mail.`;
  if (modo === 'arquivo') {
    const pasta = await mkdtemp(join(tmpdir(), 'omnia-email-'));
    const arquivo = join(pasta, 'recuperacao.txt');
    await writeFile(arquivo, `Para: ${email}\n${texto}\n`, {mode: 0o600});
    logger.info({ arquivo }, 'E-mail de recuperação disponível localmente (desenvolvimento)');
    return;
  }
  await enviarEmailBrevo({
    apiKey: process.env.BREVO_API_KEY!,
    remetente: process.env.OMNIA_EMAIL_FROM!,
    destinatario: email,
    texto,
    link: url.href,
  });
}
export async function solicitarRecuperacao(email: string) {
  const modo = modoEmail(); // mesma resposta se o serviço estiver desabilitado, mesmo para e-mail inexistente
  const token = randomBytes(32).toString('hex');
  const usuario = await db.usuario.findUnique({where: {email}, select: {id: true, ativo: true}});
  if (!usuario?.ativo) return;
  const tokenHash = hash(token);
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM usuarios WHERE id=${usuario.id}::uuid FOR UPDATE`;
    await tx.recuperacaoSenha.upsert({where: {usuarioId: usuario.id}, create: {usuarioId: usuario.id, tokenHash, expiraEm: new Date(Date.now()+30*60_000)}, update: {tokenHash, expiraEm: new Date(Date.now()+30*60_000)}});
  });
  try { await entregarLink(email, token, modo); }
  catch {
    await db.recuperacaoSenha.deleteMany({where: {usuarioId: usuario.id, tokenHash}});
    // Não diferencia endereços existentes dos inexistentes na resposta pública.
    logger.error('Falha na entrega do e-mail de recuperação');
  }
}
export async function redefinirSenha(token: string, senha: string) {
  const tokenHash = hash(token);
  const registro = await db.recuperacaoSenha.findUnique({where: {tokenHash}});
  if (!registro || registro.expiraEm <= new Date()) throw invalido();
  const senhaHash = await bcrypt.hash(senha, 12);
  await db.$transaction(async tx => {
    const usuarios = await tx.$queryRaw<{ativo: boolean}[]>`SELECT ativo FROM usuarios WHERE id=${registro.usuarioId}::uuid FOR UPDATE`;
    if (!usuarios[0]?.ativo) throw invalido();
    const consumo = await tx.recuperacaoSenha.deleteMany({where: {usuarioId: registro.usuarioId, tokenHash, expiraEm: {gt: new Date()}}});
    if (consumo.count !== 1) throw invalido();
    await tx.usuario.update({where: {id: registro.usuarioId}, data: {senhaHash}});
    await tx.sessao.updateMany({where: {usuarioId: registro.usuarioId, revogadaEm: null}, data: {revogadaEm: new Date()}});
  });
}
