// Masis Mobilya sunucusu: public/ klasörünü sunar ve /sb/ isteklerini Supabase'e iletir.
// Supabase adresi ve anahtarı yalnızca burada, ortam değişkenlerinde durur (yerelde .env dosyası).

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { proxySupabase } from './lib/supabase-proxy.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* .env yoksa ortam değişkenleri kullanılır */ }

const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) {
  console.error('UYARI: SUPABASE_URL ve SUPABASE_KEY tanımlı değil. .env.example dosyasını .env olarak kopyalayıp doldurun.');
}

async function handleProxy(req, res, url) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const request = new Request(url, {
    method: req.method,
    headers: {
      authorization: req.headers.authorization || '',
      'content-type': 'application/json',
      origin: req.headers.origin || '',
      // Kendi sitemizden gelen istekleri ayırt etmek için (CORS gerekmez)
      'x-self-origin': `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`,
    },
    body: body.length && req.method !== 'GET' && req.method !== 'HEAD' ? body : undefined,
  });
  const out = await proxySupabase(request, url.pathname.slice(3), process.env);
  res.writeHead(out.status, { ...SECURITY_HEADERS, ...Object.fromEntries(out.headers) });
  res.end(Buffer.from(await out.arrayBuffer()));
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403).end(); return; }
  try {
    if (!(await stat(file)).isFile()) throw new Error();
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bulunamadı');
  }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/sb/')) await handleProxy(req, res, url);
    else await serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ message: 'Sunucu hatası oluştu.' }));
  }
}).listen(PORT, HOST, () => console.log(`Masis Mobilya: http://localhost:${PORT}`));
