/// <reference types="vite/client" />

interface ImportMetaEnv {
  // "false" desliga a interface de anexos da fase 4 (ligada por padrão; ver src/config/anexosUi.ts).
  readonly VITE_ANEXOS_UI?: string;
  // "true" liga a tela do assistente de pesquisa e o redirecionamento de /recomendacoes (desligada por padrão; ver src/config/assistenteUi.ts).
  readonly VITE_ASSISTENTE_UI?: string;
  // "true" mostra o aviso de ambiente de demonstração na tela de login (desligado por padrão; ver src/config/ambienteDemonstracao.ts).
  readonly VITE_AVISO_DEMONSTRACAO?: string;
}
