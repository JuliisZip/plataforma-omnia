/// <reference types="vite/client" />

interface ImportMetaEnv {
  // "false" desliga a interface de anexos da fase 4 (ligada por padrão; ver src/config/anexosUi.ts).
  readonly VITE_ANEXOS_UI?: string;
  // "true" liga a tela do assistente de pesquisa e o redirecionamento de /recomendacoes (desligada por padrão; ver src/config/assistenteUi.ts).
  readonly VITE_ASSISTENTE_UI?: string;
}
