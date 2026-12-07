import 'dotenv/config';
import { z } from './shared/validation.js';

// Variável vazia equivale a ausente (como no .env.example).
const opcional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema);

// Falha na inicialização se a configuração estiver inválida, antes de atender HTTP.
// Segredos devem vir do ambiente; o valor ilustrativo do .env.example é rejeitado.
export const env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().refine(Number.isInteger, 'Expected integer, received float').min(1).max(65535).default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32).refine(v => !v.startsWith('replace-'), 'Configure JWT_SECRET'),
  CORS_ORIGIN: z.string().url(),
  // Atrás de proxy reverso (hospedagem): NÚMERO de proxies confiáveis entre o cliente e o servidor (1 a 5). Ausente (padrão): o servidor
  // ignora X-Forwarded-For e usa o IP da conexão, como sempre. Nunca use um valor maior que o número real de proxies: o cliente poderia
  // forjar o IP e escapar do limite de tentativas.
  TRUST_PROXY: opcional(z.coerce.number().int().min(1).max(5).optional()),
  // Pasta do build do cliente (client/dist). Ausente (padrão): o servidor só atende a API. Definida: também entrega as telas (mesma origem).
  CLIENTE_DIST: opcional(z.string().min(1).optional()),
  // Tentativas de cadastro, login e renovação por IP em 15 minutos (um contador só, por processo). Padrão 20, o valor de sempre.
  AUTH_LIMITE_TENTATIVAS: opcional(z.coerce.number().int().min(1).max(1000).default(20)),
  // Renovações de sessão do navegador (cada recarga de página renova) por IP em 15 minutos. Padrão 120, o valor de sempre.
  AUTH_LIMITE_RENOVACOES: opcional(z.coerce.number().int().min(1).max(5000).default(120)),
}).parse(process.env);
