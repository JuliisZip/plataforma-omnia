// Cria configuração local uma única vez, sem imprimir segredos ou sobrescrever .env.
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const destination = new URL('../.env', import.meta.url);
const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const content = template
  .replace('LOCAL_DB_PASSWORD', randomBytes(32).toString('hex'))
  .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('hex')}`)
  .replace(/^SEED_PASSWORD=.*$/m, `SEED_PASSWORD=${randomBytes(24).toString('base64url')}`);
try {
  writeFileSync(destination, content, { flag: 'wx', mode: 0o600 });
  console.log('.env local criado com segredos aleatórios. Consulte-o localmente para a senha do seed.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('.env já existe; nenhuma configuração foi alterada.');
}

// Compose lê o .env da raiz. Reutiliza a credencial da API sem alterar o volume.
const local = parseEnv(readFileSync(destination, 'utf8'));
const password = decodeURIComponent(new URL(local.DATABASE_URL).password);
if (!password || /[\r\n]/.test(password)) throw new Error('Verifique a senha do banco local.');
const composeValue = JSON.stringify(password).replaceAll('$', () => '$$');
try {
  writeFileSync(new URL('../../.env', import.meta.url), 'POSTGRES_PASSWORD=' + composeValue + '\n', { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
