// Interface do assistente de pesquisa da biblioteca (fase 5, fatia 1, etapa E9).
//
// DESLIGADA por padrão: só VITE_ASSISTENTE_UI=true liga. Desligada, a rota /biblioteca/assistente não é registrada e /recomendacoes
// não redireciona (a página reservada continua como está). A flag do SERVIDOR (ASSISTENTE_ATIVO) é outra: com ela desligada a API
// devolve 404 e a tela mostra "O assistente de pesquisa ainda não está disponível.".
export function assistenteUiHabilitada(): boolean {
  return import.meta.env.VITE_ASSISTENTE_UI === 'true';
}

export const ROTA_DO_ASSISTENTE = '/biblioteca/assistente';
