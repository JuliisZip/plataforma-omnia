import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
// Cliente compartilhado pela aplicação; o adaptador conecta Prisma ao PostgreSQL.
// O ciclo de conexão/desconexão é controlado em main.ts.
export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
