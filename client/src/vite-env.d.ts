/// <reference types="vite/client" />

interface ImportMetaEnv {
  // "true" liga a interface de anexos da fase 4 (desligada por padrão; ver src/config/anexosUi.ts).
  readonly VITE_ANEXOS_UI?: string;
}
