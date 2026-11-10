import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';
// Configuração da CLI: localização do schema, migrations e conexão usada por elas.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
