// Prepara um banco local separado; não apaga nem recria bancos existentes.
import 'dotenv/config';
import pg from 'pg';
const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
  throw new Error('Este script aceita somente PostgreSQL local.');
}
url.pathname = '/postgres';
const client = new pg.Client({ connectionString: url.toString() });
try {
  await client.connect();
  const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', ['omnia_test']);
  if (!existing.rowCount) await client.query('CREATE DATABASE omnia_test');
  console.log('Banco local omnia_test disponível; nenhum banco existente foi removido.');
} finally { await client.end(); }
