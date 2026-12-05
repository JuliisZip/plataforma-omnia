// Interface de anexos da fase 4 (professor, aluno e psicólogo).
//
// Fica DESLIGADA por padrão: o backend de anexos ainda não existe e o comportamento certificado não pode mudar. Só é ligada
// quando a variável de build VITE_ANEXOS_UI vale exatamente "true" (os testes de interface a ligam em um servidor próprio).
// A ligação ao backend real é a etapa de integração, depois desta.
export function anexosHabilitados(): boolean {
  return import.meta.env.VITE_ANEXOS_UI === 'true';
}
