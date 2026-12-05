import 'dotenv/config';
import { z } from './shared/validation.js';

// Falha na inicialização se a configuração estiver inválida, antes de atender HTTP.
// Segredos devem vir do ambiente; o valor ilustrativo do .env.example é rejeitado.
export const env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().refine(Number.isInteger, 'Expected integer, received float').min(1).max(65535).default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32).refine(v => !v.startsWith('replace-'), 'Configure JWT_SECRET'),
  CORS_ORIGIN: z.string().url(),
}).parse(process.env);
