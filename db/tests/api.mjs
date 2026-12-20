// api.mjs — the real flows the studio performs, run against the local stack
// through the same endpoints the browser app calls. Not a connection test:
// signup, company setup, a tour, plan limits, publishing, public reading,
// image upload, signing and reading, the operator console, and deletion.
//
//   BASE=http://localhost:8080 ANON_KEY=... SERVICE_KEY=... node tests/api.mjs
const BASE = (process.env.BASE || 'http://localhost:8080').replace(/\/$/, '');
const ANON = process.env.ANON_KEY || '';
const SERVICE = process.env.SERVICE_KEY || '';
const ASSET_BASE = `${BASE}/storage/v1/object/public/tours/`;
const TEST_DSN = process.env.TEST_DSN || '';

let pass = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function req(path, { method = 'GET', token, apikey = ANON, body, headers = {}, raw = false } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey,
      ...(token ? { authorization: `Bearer ${token}` } : { authorization: `Bearer ${apikey}` }),
      ...(body && !raw ? { 'content-type': 'application/json' } : {}),
      ...headers
    },
    body: body ? (raw ? body : JSON.stringify(body)) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, text };
}

const stamp = Date.now();
const email = `local-test-${stamp}@example.test`;
const password = 'local-test-password-1';
const jpeg = Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffda0008010100003f00fbfcffd9',
  'hex'
);

console.log(`flows against ${BASE}`);

// 1. public surface
// The public surface is one function: it answers by id with a viewer document
// (id, title, brand, rooms). The brand view and the tours table are closed to
// anonymous callers, which is what the live project does today.
const brand = await req('/rest/v1/company_brand?select=slug,name&limit=3');
check('anonymous cannot read the brand view', brand.status >= 400, `status ${brand.status}`);

const anonTours = await req('/rest/v1/tours?select=id&limit=1');
check('anonymous cannot list tours', anonTours.status >= 400, `status ${anonTours.status}`);

// 2. signup
const signup = await req('/auth/v1/signup', { method: 'POST', body: { email, password } });
const userId = signup.data && signup.data.user && signup.data.user.id;
const token = signup.data && signup.data.access_token;
check('signup returns a session', signup.status === 200 && !!token && !!userId, `status ${signup.status} ${signup.text.slice(0, 120)}`);

// 3. company setup, as the app does it
const slug = `local-test-${stamp}`;
const company = await req('/rest/v1/companies', {
  method: 'POST',
  token,
  headers: { prefer: 'return=representation' },
  body: [{ id: userId, name: 'Local Test Interiors', slug }]
});
check('company row created', company.status === 201 && company.data[0].slug === slug, `status ${company.status} ${company.text.slice(0, 160)}`);

const mine = await req(`/rest/v1/companies?id=eq.${userId}&select=id,name,slug,plan,tour_credits,status`, { token });
check('company readable by its owner', mine.status === 200 && mine.data[0] && mine.data[0].plan === 'free', `status ${mine.status}`);

const planPatch = await req(`/rest/v1/companies?id=eq.${userId}`, { method: 'PATCH', token, body: { plan: 'agency' } });
check('owner cannot set their own plan', planPatch.status >= 400, `status ${planPatch.status}`);

// 4. a tour, and the free plan's limit
const tourId = `lt${stamp.toString(36).slice(-6)}`;
const imgPath = `${userId}/tours/${tourId}/room.jpg`;
const tour = {
  id: tourId,
  title: 'Local test tour',
  owner_id: userId,
  company_slug: slug,
  published: true,
  rooms_count: 1,
  data: { rooms: [{ id: 'r1', name: 'Room', slug: 'room', img: `${ASSET_BASE}${imgPath}`, h: 1024, w: 2048, view: 0 }] }
};
const created = await req('/rest/v1/tours', {
  method: 'POST',
  token,
  headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
  body: [tour]
});
check('tour saved', created.status === 201 || created.status === 204, `status ${created.status} ${created.text.slice(0, 160)}`);

const second = await req('/rest/v1/tours', {
  method: 'POST',
  token,
  headers: { prefer: 'return=minimal' },
  body: [{ ...tour, id: `${tourId}b`, data: tour.data }]
});
check('free plan blocks a second tour', second.status === 400 && /PLAN_LIMIT_TOURS/.test(second.text), `status ${second.status} ${second.text.slice(0, 160)}`);

const myTours = await req(`/rest/v1/tours?owner_id=eq.${userId}&select=id,title,published`, { token });
check('owner sees exactly one tour', myTours.status === 200 && myTours.data.length === 1, `status ${myTours.status} n=${myTours.data && myTours.data.length}`);

// 5. public read by id only
const pub = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: tourId } });
check('published tour readable by id as a visitor', pub.status === 200 && pub.data[0] && pub.data[0].id === tourId, `status ${pub.status}`);
const dtoFields = pub.data && pub.data[0] ? Object.keys(pub.data[0]).sort().join(',') : '';
check('the public document carries no owner, email or plan', !!dtoFields && !/owner|email|plan|slug|credits/.test(dtoFields), dtoFields);

// 6. images: upload, sign, read
const up = await req(`/storage/v1/object/tours/${imgPath}`, {
  method: 'POST',
  token,
  body: jpeg,
  raw: true,
  headers: { 'content-type': 'image/jpeg', 'x-upsert': 'true' }
});
check('image upload accepted for own tour path', up.status === 200, `status ${up.status} ${up.text.slice(0, 160)}`);

const signed = await req(`/storage/v1/object/sign/tours/${imgPath}`, { method: 'POST', body: { expiresIn: 600 } });
check('visitor can sign an image of a published tour', signed.status === 200 && !!signed.data.signedURL, `status ${signed.status} ${signed.text.slice(0, 160)}`);

if (signed.data && signed.data.signedURL) {
  const img = await fetch(`${BASE}/storage/v1${signed.data.signedURL}`);
  const buf = Buffer.from(await img.arrayBuffer());
  check('signed image reads back byte for byte', img.status === 200 && buf.equals(jpeg), `status ${img.status} bytes ${buf.length}`);
}

const otherPath = `${userId}/tours/${tourId}/private.jpg`;
await req(`/storage/v1/object/tours/${otherPath}`, { method: 'POST', token, body: jpeg, raw: true, headers: { 'content-type': 'image/jpeg', 'x-upsert': 'true' } });
const notPublished = await req(`/storage/v1/object/sign/tours/${otherPath}`, { method: 'POST', body: { expiresIn: 600 } });
check('image not used by a published tour cannot be signed', notPublished.status === 400, `status ${notPublished.status}`);

const strangerPath = `00000000-0000-0000-0000-000000000000/tours/${tourId}/room.jpg`;
const stranger = await req(`/storage/v1/object/tours/${strangerPath}`, { method: 'POST', token, body: jpeg, raw: true, headers: { 'content-type': 'image/jpeg' } });
check('cannot upload into another company folder', stranger.status === 403, `status ${stranger.status}`);

// 7. operator console
const asOperator = await req('/rest/v1/rpc/admin_overview', { method: 'POST', body: {} });
check('non-operator refused the console', asOperator.status >= 400, `status ${asOperator.status} ${asOperator.text.slice(0, 120)}`);

// Operators are added in SQL, not through the API: that is how the live project
// does it, and the grants say so. Check the API refuses, then add the row.
const viaApi = await req('/rest/v1/operator_users', { method: 'POST', token: SERVICE, headers: { prefer: 'return=minimal' }, body: [{ user_id: userId }] });
check('the API cannot make someone an operator', viaApi.status === 403, `status ${viaApi.status}`);
if (TEST_DSN) {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.env.PSQL || 'psql', [TEST_DSN, '-qc', `insert into public.operator_users (user_id) values ('${userId}') on conflict do nothing`]);
  check('operator added in SQL', true);
} else {
  check('operator added in SQL', false, 'set TEST_DSN to exercise the operator console');
}

const overview = await req('/rest/v1/rpc/admin_overview', { method: 'POST', token, body: {} });
const row = Array.isArray(overview.data) && overview.data.find((r) => r.company_id === userId);
check('operator sees the console with the new company', overview.status === 200 && !!row, `status ${overview.status}`);
check('console counts the tour and its rooms', !!row && Number(row.tours) === 1 && Number(row.rooms) === 1, row ? `tours ${row.tours} rooms ${row.rooms}` : 'no row');
// migration 007: the console counts uploads made with the current path
// (<company id>/tours/<tour id>/...), not only the old "<tour id>/..." layout.
check('console sums image bytes for a new upload', !!row && Number(row.bytes) > 0, row ? `bytes ${row.bytes}` : 'no row');

// 8. session refresh and password sign-in
const refreshed = await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: signup.data.refresh_token } });
check('refresh token returns a new session', refreshed.status === 200 && !!refreshed.data.access_token, `status ${refreshed.status}`);

const signin = await req('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
check('password sign-in works', signin.status === 200 && !!signin.data.access_token, `status ${signin.status}`);

// 9. unpublish and delete
const unpublish = await req(`/rest/v1/tours?id=eq.${tourId}`, { method: 'PATCH', token, body: { published: false }, headers: { prefer: 'return=minimal' } });
check('owner can unpublish', unpublish.status === 204, `status ${unpublish.status}`);

const gone = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: tourId } });
check('unpublished tour is no longer public', gone.status === 200 && Array.isArray(gone.data) && gone.data.length === 0, `status ${gone.status}`);

const del = await req(`/rest/v1/tours?id=eq.${tourId}`, { method: 'DELETE', token, headers: { prefer: 'return=minimal' } });
check('owner can delete', del.status === 204, `status ${del.status}`);

console.log(`\n${pass} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}
