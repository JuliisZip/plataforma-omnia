// Expurgo MANUAL do assistente de pesquisa: npm run assistente:expurgo. Apaga a auditoria com mais de 180 dias e o uso com mais de 7 dias,
// em lotes. Roda fora da aplicação, com acesso ao PostgreSQL de quem opera; não tem agendamento (docs/procedimento-expurgo-assistente.md).
// Imprime SÓ contagens: nunca lê nem imprime o conteúdo das linhas, a URL do banco ou credenciais.
// Código de saída: 0 concluído; 1 falha durante o expurgo (pode repetir: é idempotente); 2 ambiente do banco inválido (nada foi apagado).
//
// O expurgo NÃO lê as variáveis ASSISTENTE_* nem chama configuracaoAssistente(): os prazos (180 e 7 dias) não são configuração, e uma variável
// do assistente inválida não pode impedir a retenção. Só é validado o ambiente de que o módulo do banco precisa para conectar (config.ts:
// DATABASE_URL e as demais variáveis que ele exige). Em caso de erro, imprime só os NOMES das variáveis inválidas (os caminhos do Zod),
// nunca os valores, a mensagem do Zod nem a URL.
let codigo = 0;
let expurgarAssistente: typeof import('../src/modules/assistente/expurgo.js').expurgarAssistente;
let desconectar: () => Promise<void> = async () => {};
const NOME_DE_VARIAVEL = /^[A-Z][A-Z0-9_]*$/;
function nomesInvalidos(erro: unknown): string[] {
  const issues = (erro as { issues?: unknown } | null)?.issues; // um ZodError; sem depender da identidade da classe
  if (!Array.isArray(issues)) return [];
  const nomes = issues.map((i) => String((i as { path?: unknown[] }).path?.[0] ?? '')).filter((n) => NOME_DE_VARIAVEL.test(n));
  return [...new Set(nomes)];
}
try {
  // O módulo do banco carrega config.ts, que valida o ambiente ANTES de abrir qualquer conexão.
  ({ expurgarAssistente } = await import('../src/modules/assistente/expurgo.js'));
  const { db } = await import('../src/shared/database.js');
  desconectar = () => db.$disconnect();
} catch (erro) {
  // Nada da exceção é impresso além dos nomes: a mensagem poderia trazer o valor inválido.
  const nomes = nomesInvalidos(erro);
  console.error(`Configuração do banco inválida (variáveis de ambiente${nomes.length ? ': ' + nomes.join(', ') : ''}). Nada foi apagado.`);
  codigo = 2;
}
if (codigo === 0) {
  try {
    const r = await expurgarAssistente();
    console.log(`Expurgo concluído: auditoria ${r.auditoriaApagada} linha(s) apagada(s); uso ${r.usoApagado} linha(s) apagada(s); ${r.lotes} lote(s).`);
  } catch (e) {
    // Só o NOME do tipo do erro: a mensagem pode trazer trechos de SQL ou parâmetros.
    console.error(`Falha durante o expurgo (${e instanceof Error ? e.name : 'desconhecida'}). Nada além do que já foi confirmado foi apagado; repita o comando (é idempotente).`);
    codigo = 1;
  }
  await desconectar();
}
process.exitCode = codigo;
