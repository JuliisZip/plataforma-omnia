import { createApp } from './app.js';
import { env } from './config.js';
import { db } from './shared/database.js';
import { logger } from './shared/logger.js';

// O servidor só começa a atender depois de estabelecer conexão com o banco.
try {
  await db.$connect();
} catch {
  logger.fatal('Falha ao conectar ao banco durante a inicialização');
  process.exit(1);
}
const server = createApp().listen(env.PORT, () => logger.info({ port: env.PORT }, 'Omnia API iniciada'));
let stopping = false;
// Interrompe novas conexões e libera o banco ao encerrar o processo.
// O prazo de 10 segundos evita ficar preso em conexões que não terminam.
function shutdown() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 10_000);
  timeout.unref();
  server.close(() => { void db.$disconnect().then(() => process.exit(0)); });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
