// Cria configuração local uma única vez, sem imprimir segredos ou sobrescrever .env.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const destination = new URL('../.env', import.meta.url);
const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const content = template
  .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('hex')}`)
  .replace(/^SEED_PASSWORD=.*$/m, `SEED_PASSWORD=${randomBytes(24).toString('base64url')}`);
try {
  writeFileSync(destination, content, { flag: 'wx', mode: 0o600 });
  console.log('.env local criado com segredos aleatórios. Consulte-o localmente para a senha do seed.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('.env já existe; nenhuma configuração foi alterada.');
}
