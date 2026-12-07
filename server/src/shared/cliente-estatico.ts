import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';

// Demonstração em nuvem: o PRÓPRIO servidor entrega o build do cliente (client/dist), na mesma origem da API. Assim o cookie de renovação
// (SameSite=Strict, HttpOnly, Secure) funciona sem configuração extra de CORS e há uma só URL (a do QR code).
// Só é montado quando CLIENTE_DIST está definida; sem ela nenhuma rota nova existe e o servidor responde como sempre.
//
// - Arquivos de /assets (nomes com hash do Vite) ficam em cache por um ano; o resto (index.html, imagens de marca) é revalidado.
// - Rotas do React Router (/login, /biblioteca/assistente...) devolvem o index.html: qualquer GET fora de /api e sem extensão de arquivo.
// - Arquivo que não existe (/assets/x.js) e qualquer /api desconhecida continuam 404 (a /api, em JSON).
const SEM_EXTENSAO = /^\/(?!api(?:\/|$))(?!.*\.[A-Za-z0-9]+$).*$/;

export function montarCliente(app: Express, dist: string): void {
  const raiz = path.resolve(dist);
  const indice = path.join(raiz, 'index.html');
  // Falha ao iniciar (antes de atender HTTP) se o build não existe: melhor que servir 404 em todas as telas.
  if (!existsSync(indice)) throw new Error('CLIENTE_DIST não contém index.html (rode o build do cliente).');
  app.use(
    express.static(raiz, {
      index: false,
      setHeaders(res, arquivo) {
        const emAssets = path.relative(raiz, arquivo).split(path.sep)[0] === 'assets';
        res.setHeader('Cache-Control', emAssets ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }),
  );
  app.get(SEM_EXTENSAO, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indice);
  });
}
