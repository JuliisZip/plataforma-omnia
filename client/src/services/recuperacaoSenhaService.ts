import { authHttp } from './api';

/**
 * Contrato PROPOSTO ao backend, que ainda não oferece recuperação de senha:
 * POST /auth/forgot-password  { email } -> 200/202
 * POST /auth/reset-password   { token, senha } -> 200/204
 *
 * A interface NÃO precisa ser modificada quando o backend estiver pronto;
 * se o grupo escolher outras URLs ou campos, ajuste apenas este service.
 * Nunca retorne se o e-mail existe ou não na base de usuários.
 */
export async function requestRecuperacaoSenha(email: string): Promise<void> {
  await authHttp.post('/auth/forgot-password', { email });
}

export async function resetSenha(token: string, senha: string): Promise<void> {
  await authHttp.post('/auth/reset-password', { token, senha });
}
