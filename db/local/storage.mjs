// storage.mjs — the storage half of the local stack.
//
// Supabase's storage API is a separate service. This is the small, honest
// replacement for the parts the studio uses: upload an object, mint a signed
// URL, read an object. Bytes live on disk under STORAGE_DIR; object rows live
// in storage.objects; access is decided by the same database functions the
// Supabase storage policies use (public.can_write_tour_asset,
// ows_private.published_tour_asset, ows_private.owns_tour_asset), so the rules
// do not fork from the database.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { verify, signUrl } from './keys.mjs';

const json = (res, code, body) => {
  const text = JSON.stringify(body);
  res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
  res.end(text);
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

const decode = (s) => decodeURIComponent(s);

export function createStorage({ pool, secret, filesDir }) {
  function claimsOf(req) {
    const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const apikey = String(req.headers.apikey || '');
    return verify(bearer, secret) || verify(apikey, secret) || null;
  }

  // Run one query with the caller's identity, exactly as the API layer would.
  async function asCaller(claims, operation, sql, params) {
    const role =
      claims && claims.role === 'authenticated' ? 'authenticated' : claims && claims.role === 'service_role' ? 'service_role' : 'anon';
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims || {})]);
      await client.query("select set_config('storage.operation', $1, true)", [operation]);
      await client.query(`set local role ${role}`);
      const out = await client.query(sql, params);
      await client.query('commit');
      return out;
    } catch (err) {
      try { await client.query('rollback'); } catch {}
      throw err;
    } finally {
      client.release();
    }
  }

  async function canWrite(claims, name) {
    if (!claims || !claims.sub) return false;
    const out = await asCaller(claims, 'object.create', 'select public.can_write_tour_asset($1) as ok', [name]);
    return !!(out.rows[0] && out.rows[0].ok);
  }

  async function canReadPublished(claims, name) {
    const out = await asCaller(claims || { role: 'anon' }, 'object.sign', 'select ows_private.published_tour_asset($1) as ok', [name]);
    return !!(out.rows[0] && out.rows[0].ok);
  }

  async function isOwner(claims, name) {
    if (!claims || !claims.sub) return false;
    const out = await asCaller(claims, 'object.get', 'select ows_private.owns_tour_asset($1) as ok', [name]);
    return !!(out.rows[0] && out.rows[0].ok);
  }

  const filePath = (bucket, name) => path.join(filesDir, bucket, name);

  async function serveFile(req, res, bucket, name) {
    const abs = filePath(bucket, name);
    let stat;
    try {
      stat = await fs.stat(abs);
    } catch {
      return json(res, 404, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    const row = await pool.query('select metadata from storage.objects where bucket_id = $1 and name = $2', [bucket, name]);
    const mime = (row.rows[0] && row.rows[0].metadata && row.rows[0].metadata.mimetype) || 'application/octet-stream';
    res.writeHead(200, { 'content-type': mime, 'content-length': stat.size, 'cache-control': 'public, max-age=60' });
    if (req.method === 'HEAD') return res.end();
    res.end(await fs.readFile(abs));
  }

  async function upsertRow(bucket, name, claims, buf, mime) {
    const meta = {
      eTag: `"${crypto.createHash('md5').update(buf).digest('hex')}"`,
      size: buf.length,
      mimetype: mime,
      cacheControl: 'public, max-age=31536000',
      lastModified: new Date().toISOString(),
      contentLength: buf.length,
      httpStatusCode: 200
    };
    await pool.query(
      `insert into storage.objects (bucket_id, name, owner, metadata, updated_at)
       values ($1, $2, $3, $4::jsonb, now())
       on conflict (bucket_id, name) do update set metadata = excluded.metadata, owner = excluded.owner, updated_at = now()`,
      [bucket, name, claims && claims.sub ? claims.sub : null, JSON.stringify(meta)]
    );
  }

  async function handle(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean); // storage, v1, object, ...
    if (parts[0] !== 'storage' || parts[1] !== 'v1') return json(res, 404, { error: 'not_found' });
    const rest = parts.slice(2);
    if (rest[0] !== 'object') return json(res, 404, { error: 'not_found', message: 'unsupported storage route' });
    const mode = rest[1];
    const claims = claimsOf(req);

    // GET /storage/v1/object/public/<bucket>/<name>
    if (mode === 'public' && (req.method === 'GET' || req.method === 'HEAD')) {
      const bucket = decode(rest[2] || '');
      const name = rest.slice(3).map(decode).join('/');
      if (!(await canReadPublished(claims, name))) {
        return json(res, 400, { statusCode: '400', error: 'InvalidRequest', message: 'Object not found' });
      }
      return serveFile(req, res, bucket, name);
    }

    // GET /storage/v1/object/authenticated/<bucket>/<name>
    if (mode === 'authenticated' && req.method === 'GET') {
      const bucket = decode(rest[2] || '');
      const name = rest.slice(3).map(decode).join('/');
      if (!(await isOwner(claims, name)) && !(await canReadPublished(claims, name))) {
        return json(res, 400, { statusCode: '400', error: 'InvalidRequest', message: 'Object not found' });
      }
      return serveFile(req, res, bucket, name);
    }

    // POST /storage/v1/object/sign/<bucket>/<name>  |  GET with ?token=
    if (mode === 'sign') {
      const bucket = decode(rest[2] || '');
      const name = rest.slice(3).map(decode).join('/');
      if (req.method === 'POST') {
        let expiresIn = 3600;
        try {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
          if (body.expiresIn) expiresIn = Math.min(Number(body.expiresIn) || 3600, 60 * 60 * 24 * 7);
        } catch {}
        const allowed = (await isOwner(claims, name)) || (await canReadPublished(claims, name));
        if (!allowed) return json(res, 400, { statusCode: '400', error: 'InvalidJWT', message: 'signing not allowed for this object' });
        const token = signUrl(secret, bucket, name, expiresIn);
        return json(res, 200, {
          signedURL: `/object/sign/${bucket}/${name.split('/').map(encodeURIComponent).join('/')}?token=${token}`
        });
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const token = url.searchParams.get('token') || '';
        const payload = verify(token, secret);
        if (!payload || payload.url !== `${bucket}/${name}`) {
          return json(res, 400, { statusCode: '400', error: 'InvalidJWT', message: 'invalid signed url' });
        }
        return serveFile(req, res, bucket, name);
      }
    }

    // POST /storage/v1/object/list/<bucket> — the app does not list, but the
    // endpoint exists on Supabase and answers [] to anyone who may not select
    // from storage.objects. Same here: only the owner sees their own objects.
    if (mode === 'list' && req.method === 'POST') {
      const bucket = decode(rest[2] || '');
      if (!claims || claims.role !== 'authenticated' || !claims.sub) return json(res, 200, []);
      let prefix = '';
      let limit = 100;
      try {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        prefix = String(body.prefix || '');
        limit = Math.min(Number(body.limit) || 100, 1000);
      } catch {}
      const rows = await pool.query(
        'select name, metadata, created_at, updated_at, last_accessed_at from storage.objects where bucket_id = $1 and name like $2 order by name limit $3',
        [bucket, `${prefix}%`, limit]
      );
      const visible = [];
      for (const r of rows.rows) {
        if (await isOwner(claims, r.name)) {
          visible.push({
            name: r.name,
            id: null,
            updated_at: r.updated_at,
            created_at: r.created_at,
            last_accessed_at: r.last_accessed_at,
            metadata: r.metadata
          });
        }
      }
      return json(res, 200, visible);
    }

    // POST/PUT /storage/v1/object/<bucket>/<name>
    if (rest.length >= 4 && (req.method === 'POST' || req.method === 'PUT')) {
      const bucket = decode(rest[1]);
      const name = rest.slice(2).map(decode).join('/');
      if (!(await canWrite(claims, name))) {
        return json(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      }
      const buf = await readBody(req);
      const mime = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0];
      const upsert = String(req.headers['x-upsert'] || '') === 'true';
      const abs = filePath(bucket, name);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      if (!upsert) {
        try {
          await fs.access(abs);
          return json(res, 409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
        } catch {}
      }
      await fs.writeFile(abs, buf);
      await upsertRow(bucket, name, claims, buf, mime);
      return json(res, 200, { Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
    }

    return json(res, 404, { error: 'not_found', message: `unsupported storage route ${req.method} ${url.pathname}` });
  }

  return handle;
}
