// gateway.mjs — one origin in front of the whole local stack, shaped like the
// Supabase project it replaces:
//
//   /rest/v1/*     -> PostgREST   (tables, views, rpc)
//   /auth/v1/*     -> GoTrue      (signup, token, refresh, authorize)
//   /storage/v1/*  -> storage.mjs (upload, sign, read)
//   everything else -> the studio site itself
//
// The app needs no code change: assets/config.js is served from here with the
// local URL and key, while the copy in the repo keeps pointing at Supabase.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createStorage } from './storage.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT || 8080);
const AUTH_TARGET = process.env.AUTH_TARGET || 'http://127.0.0.1:54331';
const REST_TARGET = process.env.REST_TARGET || 'http://127.0.0.1:54330';
const SITE_DIR = path.resolve(process.env.SITE_DIR || path.join(here, '..', '..'));
const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || path.join(here, '..', 'data', 'files'));
const JWT_SECRET = process.env.JWT_SECRET || '';
const ANON_KEY = process.env.ANON_KEY || '';
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:54329/postgres';
const PUBLIC_BASE = process.env.PUBLIC_BASE || `http://localhost:${PORT}`;
const TLS_CERT = process.env.TLS_CERT || '';
const TLS_KEY = process.env.TLS_KEY || '';
const ORIGIN = new URL(PUBLIC_BASE).origin;

if (!JWT_SECRET || !ANON_KEY) {
  console.error('gateway: JWT_SECRET and ANON_KEY are required (see local/.env.local)');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 6 });
const storage = createStorage({ pool, secret: JWT_SECRET, filesDir: STORAGE_DIR });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function proxy(req, res, target, stripPrefix) {
  const url = new URL(target);
  const body = [];
  req.on('data', (c) => body.push(c));
  req.on('end', () => {
    const payload = Buffer.concat(body);
    const headers = { ...req.headers, host: url.host };
    // Supabase's edge accepts the publishable key as `apikey`; PostgREST wants
    // a bearer token. The app already sends both, but keep this honest.
    if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
    delete headers['content-length'];
    headers['content-length'] = String(payload.length);
    const upstreamPath = stripPrefix ? req.url.replace(stripPrefix, '') || '/' : req.url;
    const upstream = http.request(
      { hostname: url.hostname, port: url.port || 80, path: upstreamPath, method: req.method, headers },
      (up) => {
        const outHeaders = { ...up.headers };
        delete outHeaders['transfer-encoding'];
        res.writeHead(up.statusCode || 502, outHeaders);
        up.pipe(res);
      }
    );
    upstream.on('error', (err) => {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'bad_gateway', message: String(err.message) }));
    });
    upstream.end(payload);
  });
}

/* The pages carry their own Content-Security-Policy meta tag, and every one of
   them names the Supabase project as the allowed API/image host. Serving them
   from here, the tag is rewritten to this deployment's origin from the same one
   value that fills config.js, so a local run has a local allowlist and the
   files in the repository keep the production one. */
function rewriteCsp(html) {
  return html.replace(/https:\/\/[a-z0-9-]+\.supabase\.co/gi, ORIGIN);
}

/* The public viewer no longer signs storage URLs itself: the tour document it
   receives carries /functions/v1/tour-asset?t=<tour>&room=<room>, and the
   server decides which object that is. On Supabase that is an edge function; on
   our own stack it is this handler, backed by the same database function
   (public.resolve_published_tour_asset), so a tour that is not published
   resolves to nothing and serves nothing. */
async function serveTourAsset(req, res, url) {
  const tour = url.searchParams.get('t') || '';
  const slot = url.searchParams.get('room') || url.searchParams.get('slot') || '';
  const brand = ['1', 'true'].includes(String(url.searchParams.get('brand') || '').toLowerCase());
  if (!tour || !slot) return notFound(res);
  const q = await pool.query('select public.resolve_published_tour_asset($1, $2, $3) as name', [tour, slot, brand]);
  const name = q.rows[0] && q.rows[0].name;
  if (!name) return notFound(res);
  const row = await pool.query("select metadata from storage.objects where bucket_id = 'tours' and name = $1", [name]);
  const mime = (row.rows[0] && row.rows[0].metadata && row.rows[0].metadata.mimetype) || 'image/jpeg';
  try {
    const buf = await fs.readFile(path.join(STORAGE_DIR, 'tours', name));
    res.writeHead(200, { 'content-type': mime, 'content-length': buf.length, 'cache-control': 'public, max-age=300' });
    res.end(buf);
  } catch {
    notFound(res);
  }
}

function notFound(res) {
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ statusCode: '404', error: 'not_found', message: 'Object not found' }));
}

async function serveStatic(req, res, url) {
  if (url.pathname === '/assets/config.js') {
    const body = `/* served by the local gateway: same app, our own database */\nwindow.TS_CONFIG = ${JSON.stringify(
      {
        supabaseUrl: PUBLIC_BASE,
        anonKey: ANON_KEY,
        bucket: 'tours',
        // mirror the deployed config, so a local run takes the same code path
        // (the app asks for get_public_tour_v2 when this is on)
        publicTourV2: String(process.env.PUBLIC_TOUR_V2 || 'true') === 'true',
        table: 'tours'
      },
      null,
      2
    )};\n`;
    res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' });
    return res.end(body);
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const abs = path.resolve(path.join(SITE_DIR, rel));
  if (!abs.startsWith(SITE_DIR)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  try {
    const stat = await fs.stat(abs);
    if (stat.isDirectory()) return serveStatic(req, res, new URL(`${url.pathname.replace(/\/?$/, '/')}index.html`, url));
    const ext = path.extname(abs).toLowerCase();
    if (ext === '.html') {
      const html = rewriteCsp(await fs.readFile(abs, 'utf8'));
      res.writeHead(200, { 'content-type': MIME['.html'], 'content-length': Buffer.byteLength(html), 'cache-control': 'no-store' });
      return res.end(html);
    }
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'content-length': stat.size, 'cache-control': 'no-store' });
    res.end(await fs.readFile(abs));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
}

const handler = async (req, res) => {
  const url = new URL(req.url, PUBLIC_BASE);
  try {
    if (url.pathname === '/functions/v1/tour-asset') return await serveTourAsset(req, res, url);
    if (url.pathname.startsWith('/rest/v1')) return proxy(req, res, REST_TARGET, '/rest/v1');
    if (url.pathname.startsWith('/auth/v1')) return proxy(req, res, AUTH_TARGET, '/auth/v1');
    if (url.pathname.startsWith('/storage/v1')) return await storage(req, res, url);
    return await serveStatic(req, res, url);
  } catch (err) {
    console.error('gateway:', req.method, url.pathname, '-', err && err.message);
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'gateway_error', message: String(err && err.message) }));
    } else {
      res.end();
    }
  }
};

const server = TLS_CERT && TLS_KEY
  ? https.createServer({ cert: await fs.readFile(TLS_CERT), key: await fs.readFile(TLS_KEY) }, handler)
  : http.createServer(handler);

process.on('unhandledRejection', (err) => console.error('gateway: unhandled rejection -', err && err.message));

server.listen(PORT, () => {
  const scheme = TLS_CERT && TLS_KEY ? 'https' : 'http';
  console.log(`gateway: ${scheme}://localhost:${PORT}  (rest -> ${REST_TARGET}, auth -> ${AUTH_TARGET}, storage -> ${STORAGE_DIR})`);
});
