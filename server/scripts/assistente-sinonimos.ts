// Script de operador das versões de sinônimos do assistente de pesquisa: npm run assistente:sinonimos -- <comando>.
// Casca fina sobre src/modules/assistente/sinonimos-cli.ts (toda a lógica e os testes estão lá). Roda fora da aplicação, com acesso ao
// PostgreSQL de quem opera; a aplicação em execução nunca chama estes comandos. Sem rota HTTP.
import { readFile } from 'node:fs/promises';
import { db } from '../src/shared/database.js';
import { executarComandoSinonimos } from '../src/modules/assistente/sinonimos-cli.js';

const resultado = await executarComandoSinonimos(process.argv.slice(2), (caminho) => readFile(caminho, 'utf8'));
for (const linha of resultado.linhas) (resultado.codigo === 0 ? console.log : console.error)(linha);
await db.$disconnect();
process.exitCode = resultado.codigo;
