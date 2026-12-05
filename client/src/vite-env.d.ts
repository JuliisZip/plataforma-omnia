/// <reference types="vite/client" />

interface ImportMetaEnv {
  // "false" desliga a interface de anexos da fase 4 (ligada por padrão; ver src/config/anexosUi.ts).
  readonly VITE_ANEXOS_UI?: string;
}
