import { authHttp } from './api';

export async function requestRecuperacaoSenha(email: string): Promise<void> {
  await authHttp.post('/auth/forgot-password', { email });
}

export async function resetSenha(token: string, senha: string): Promise<void> {
  await authHttp.post('/auth/reset-password', { token, senha });
}
