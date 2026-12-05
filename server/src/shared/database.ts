import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../config.js';
// Cliente compartilhado pela aplicação; o adaptador conecta Prisma ao PostgreSQL.
// O ciclo de conexão/desconexão é controlado em main.ts.
// A URL vem de config.js, que carrega o .env antes: este módulo pode ser avaliado primeiro.
export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
