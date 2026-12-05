// Interface de anexos da fase 4 (professor, aluno e psicólogo).
//
// Ligada por padrão desde a integração com o backend da fase 4. Pode ser DESLIGADA no build com VITE_ANEXOS_UI=false, o que
// devolve as telas ao comportamento anterior (editor sem anexos e aviso de upload pendente).
export function anexosHabilitados(): boolean {
  return import.meta.env.VITE_ANEXOS_UI !== 'false';
}
