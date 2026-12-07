// Expurgo MANUAL do assistente de pesquisa: npm run assistente:expurgo. Apaga a auditoria com mais de 180 dias e o uso com mais de 7 dias,
// em lotes. Roda fora da aplicação, com acesso ao PostgreSQL de quem opera; não tem agendamento (docs/procedimento-expurgo-assistente.md).
// Imprime SÓ contagens: nunca lê nem imprime o conteúdo das linhas, a URL do banco ou credenciais.
// Código de saída: 0 concluído; 1 falha durante o expurgo (pode repetir: é idempotente); 2 configuração inválida (nada foi apagado).
let codigo = 0;
let expurgarAssistente: typeof import('../src/modules/assistente/expurgo.js').expurgarAssistente;
let desconectar: () => Promise<void> = async () => {};
try {
  // A configuração é validada ANTES de abrir o banco: o ambiente da aplicação (config.ts) e as variáveis ASSISTENTE_*.
  const { configuracaoAssistente } = await import('../src/shared/assistente-config.js');
  configuracaoAssistente();
  ({ expurgarAssistente } = await import('../src/modules/assistente/expurgo.js'));
  const { db } = await import('../src/shared/database.js');
  desconectar = () => db.$disconnect();
} catch {
  // Nada da exceção é impresso: a mensagem poderia trazer o nome de uma variável com o valor inválido.
  console.error('Configuração inválida (variáveis de ambiente). Nada foi apagado.');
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
