// Aviso de ambiente de demonstração na tela de login (publicação de demonstração com contas fictícias).
//
// DESLIGADO por padrão: só VITE_AVISO_DEMONSTRACAO=true no BUILD mostra o aviso. É uma variável de compilação (como as outras VITE_*):
// quem publica a demonstração precisa defini-la antes do build (docs/implantacao-demo.md). O texto é neutro: não declara conformidade
// com nenhuma lei nem promete tratamento de dados; só avisa que os dados são fictícios.
export const TEXTO_AVISO_DEMONSTRACAO = 'Ambiente de demonstração com dados fictícios. Não digite dados pessoais reais.';

export function avisoDemonstracaoVisivel(): boolean {
  return import.meta.env.VITE_AVISO_DEMONSTRACAO === 'true';
}
