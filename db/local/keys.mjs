// keys.mjs — mint the local JWT secret and the anon / service_role keys the app
// and PostgREST use. HS256, same shape Supabase hands out.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function jwt(payload, secret) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

export function makeKeys(secret) {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 * 10;
  return {
    secret,
    anon: jwt({ iss: 'tour-studio', ref: 'local', role: 'anon', exp }, secret),
    service: jwt({ iss: 'tour-studio', ref: 'local', role: 'service_role', exp }, secret)
  };
}

export function verify(token, secret) {
  try {
    const [h, b, s] = String(token).split('.');
    if (!h || !b || !s) return null;
    const expect = b64url(crypto.createHmac('sha256', secret).update(`${h}.${b}`).digest());
    if (expect.length !== s.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(s))) return null;
    const payload = JSON.parse(Buffer.from(b.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

if (process.argv[1] && process.argv[1].endsWith('keys.mjs')) {
  const file = process.argv[2];
  const secret = crypto.randomBytes(32).toString('hex');
  const keys = makeKeys(secret);
  const out = `JWT_SECRET=${keys.secret}\nANON_KEY=${keys.anon}\nSERVICE_KEY=${keys.service}\n`;
  if (file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, out, { mode: 0o600 });
    console.log(`wrote ${file}`);
  } else {
    process.stdout.write(out);
  }
}

// A signed-URL token: the storage shim mints one, and checks it on the way back.
export function signUrl(secret, bucket, name, expiresIn) {
  const exp = Math.floor(Date.now() / 1000) + (expiresIn || 3600);
  return jwt({ url: `${bucket}/${name}`, role: 'anon', exp }, secret);
}
