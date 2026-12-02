// Servidor local simples (sem dependências) para testar o app: `npm start`.
// Mostra também o endereço na rede local para abrir no celular (mesmo Wi-Fi).
// Com DEMO=1 (`npm run demo`, usado também pelos testes), ignora o Supabase do config.js e roda em modo demonstração.
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT) || 5173;
const demo = process.env.DEMO === '1';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

http.createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403).end(); return; }
  try {
    let data = await readFile(file);
    if (demo && path === '/js/config.js') {
      data = String(data).replace(/(SUPABASE_URL|SUPABASE_ANON_KEY):\s*'[^']*'/g, "$1: ''");
    }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Não encontrado');
  }
}).listen(port, () => {
  console.log(`\n  Bora rodando em  http://localhost:${port}`);
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const n of nets || []) {
      if (n.family === 'IPv4' && !n.internal) console.log(`  No celular:      http://${n.address}:${port}`);
    }
  }
  console.log('');
});
