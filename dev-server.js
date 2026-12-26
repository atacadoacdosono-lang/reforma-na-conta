// Servidor local para testar a página e as rotas /api sem a Vercel.
// Uso: CALC_API_URL=http://localhost:8080/api LEAD_DEV_FILE=/tmp/leads.jsonl node dev-server.js
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import calcular from './api/calcular.js';
import lead from './api/lead.js';

const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.xml': 'application/xml' };
const raiz = join(import.meta.dirname, 'public');
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/calcular') return calcular(req, res);
  if (url.pathname === '/api/lead') return lead(req, res);
  const caminho = normalize(join(raiz, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!caminho.startsWith(raiz)) { res.statusCode = 403; return res.end(); }
  try {
    const corpo = await readFile(caminho);
    res.setHeader('Content-Type', tipos[extname(caminho)] || 'application/octet-stream');
    res.end(corpo);
  } catch { res.statusCode = 404; res.end('não encontrado'); }
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
