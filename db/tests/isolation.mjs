// isolation.mjs — can one company see another company's things?
//
//   BASE=http://localhost:8080 ANON_KEY=... node tests/isolation.mjs
//   BASE=https://<ref>.supabase.co ANON_KEY=<publishable> node tests/isolation.mjs --live
//
// --live runs the read-only half only: nothing is created, changed or deleted
// on the project. The local run also proves the write side, by trying to break
// in and checking the data afterwards.
const BASE = (process.env.BASE || 'http://localhost:8080').replace(/\/$/, '');
const ANON = process.env.ANON_KEY || '';
const LIVE = process.argv.includes('--live');
const results = [];
let pass = 0;

async function req(path, { method = 'GET', token, body, headers = {}, raw = false } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey: ANON,
      authorization: `Bearer ${token || ANON}`,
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

function check(name, ok, detail) {
  results.push({ name, ok, detail });
  if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  [${detail || ''}]`}`);
}

const denied = (r) => r.status >= 400 || (Array.isArray(r.data) && r.data.length === 0);

if (LIVE) {
  console.log(`read-only isolation checks against ${BASE}\n`);
  const published = process.env.TOUR_ID || 'hi7aadrz';

  const tours = await req('/rest/v1/tours?select=id&limit=1');
  check('anonymous cannot list tours', denied(tours), `status ${tours.status}`);
  const companies = await req('/rest/v1/companies?select=id,slug&limit=1');
  check('anonymous cannot read companies', denied(companies), `status ${companies.status}`);
  const ops = await req('/rest/v1/operator_users?select=user_id&limit=1');
  check('anonymous cannot read operator rows', denied(ops), `status ${ops.status}`);
  const admins = await req('/rest/v1/admins?select=email&limit=1');
  check('anonymous cannot read the old admin list', denied(admins), `status ${admins.status}`);

  const brand = await req('/rest/v1/company_brand?select=*&limit=3');
  check('anonymous cannot read the brand view', brand.status >= 400, `status ${brand.status}`);

  const pub = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: published } });
  check('a published tour is readable by id', pub.status === 200 && Array.isArray(pub.data) && pub.data.length === 1, `status ${pub.status}`);
  const unknown = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: 'nothin9x' } });
  check('an unknown id returns nothing', unknown.status === 200 && unknown.data.length === 0, `status ${unknown.status}`);

  const overview = await req('/rest/v1/rpc/admin_overview', { method: 'POST', body: {} });
  check('anonymous refused the operator console', overview.status >= 400, `status ${overview.status}`);

  const users = await req('/auth/v1/admin/users');
  check('anonymous refused the auth admin endpoint', users.status >= 400, `status ${users.status}`);
  const me = await req('/auth/v1/user');
  check('anonymous refused the user endpoint', me.status >= 400, `status ${me.status}`);

  const list = await req('/storage/v1/object/list/tours', { method: 'POST', body: { prefix: '', limit: 3 } });
  check('anonymous cannot list storage objects', list.status === 200 && Array.isArray(list.data) && list.data.length === 0, `status ${list.status} n=${Array.isArray(list.data) ? list.data.length : 'n/a'}`);

  const signUnpublished = await req('/storage/v1/object/sign/tours/00000000-0000-0000-0000-000000000000/tours/aaaaaaaa/x.jpg', { method: 'POST', body: { expiresIn: 60 } });
  check('anonymous cannot sign an image of an unpublished tour', signUnpublished.status >= 400, `status ${signUnpublished.status}`);

  const uploadAnon = await req('/storage/v1/object/tours/00000000-0000-0000-0000-000000000000/tours/aaaaaaaa/x.jpg', {
    method: 'POST', body: Buffer.from('x'), raw: true, headers: { 'content-type': 'image/jpeg' }
  });
  check('anonymous cannot upload', uploadAnon.status >= 400, `status ${uploadAnon.status}`);

  console.log(`\n${pass} of ${results.length} passed`);
  process.exit(results.length === pass ? 0 : 1);
}

// ---------------------------------------------------------------- local run

const stamp = Date.now();
const jpeg = Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffda0008010100003f00fbfcffd9',
  'hex'
);

async function account(tag) {
  const email = `${tag}-${stamp}@example.test`;
  const password = 'isolation-password-1';
  const up = await req('/auth/v1/signup', { method: 'POST', body: { email, password } });
  const token = up.data && up.data.access_token;
  const id = up.data && up.data.user && up.data.user.id;
  const slug = `${tag}-${stamp.toString(36)}`;
  await req('/rest/v1/companies', { method: 'POST', token, headers: { prefer: 'return=minimal' }, body: [{ id, name: `${tag} company`, slug }] });
  return { email, password, token, id, slug };
}

const A = await account('tenant-a');
const B = await account('tenant-b');
console.log(`two companies: A ${A.slug}, B ${B.slug}\n`);

async function makeTour(owner, suffix, published) {
  // tour ids are 8 lowercase characters — the public viewer document only
  // answers for ids of that shape (^[a-z0-9]{8}$), same as the app's TS.uid(8)
  const id = (suffix[0] + Math.random().toString(36).slice(2, 9)).slice(0, 8);
  const path = `${owner.id}/tours/${id}/room.jpg`;
  await req(`/storage/v1/object/tours/${path}`, { method: 'POST', token: owner.token, body: jpeg, raw: true, headers: { 'content-type': 'image/jpeg', 'x-upsert': 'true' } });
  const img = `${BASE}/storage/v1/object/public/tours/${path}`;
  await req('/rest/v1/tours', {
    method: 'POST', token: owner.token, headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id, title: `${suffix} tour`, owner_id: owner.id, company_slug: owner.slug, published, rooms_count: 1,
             data: { rooms: [{ id: 'r1', name: 'Room', slug: 'room', img, w: 2048, h: 1024, view: 0 }] } }]
  });
  return { id, path, img };
}

const pubA = await makeTour(A, 'puba', true);
const privA = await makeTour(A, 'priva', false);
const pubB = await makeTour(B, 'pubb', true);

// --- reads
const bReadsA = await req(`/rest/v1/tours?id=eq.${pubA.id}&select=id,title`, { token: B.token });
check("B cannot read A's tour", bReadsA.status === 200 && bReadsA.data.length === 0, `status ${bReadsA.status} n=${bReadsA.data && bReadsA.data.length}`);

const bLists = await req(`/rest/v1/tours?select=id&order=updated_at.desc`, { token: B.token });
check("B's tour list holds only B's tours", bLists.status === 200 && bLists.data.every((t) => t.id !== pubA.id && t.id !== privA.id), JSON.stringify(bLists.data));

const bReadsCompany = await req(`/rest/v1/companies?id=eq.${A.id}&select=id,name,slug`, { token: B.token });
check("B cannot read A's company", bReadsCompany.status === 200 && bReadsCompany.data.length === 0, `n=${bReadsCompany.data && bReadsCompany.data.length}`);

const bBrand = await req(`/rest/v1/company_brand?slug=eq.${A.slug}&select=*`, { token: B.token });
check("B cannot read A's brand row directly", bBrand.status >= 400 || (Array.isArray(bBrand.data) && bBrand.data.length === 0), `status ${bBrand.status}`);

// --- writes
await req(`/rest/v1/tours?id=eq.${pubA.id}`, { method: 'PATCH', token: B.token, body: { title: 'owned by B' }, headers: { prefer: 'return=minimal' } });
const aStillOwns = await req(`/rest/v1/tours?id=eq.${pubA.id}&select=title`, { token: A.token });
check("B cannot rename A's tour", aStillOwns.data[0] && aStillOwns.data[0].title === 'puba tour', JSON.stringify(aStillOwns.data));

await req(`/rest/v1/tours?id=eq.${pubA.id}`, { method: 'DELETE', token: B.token, headers: { prefer: 'return=minimal' } });
const aStillThere = await req(`/rest/v1/tours?id=eq.${pubA.id}&select=id`, { token: A.token });
check("B cannot delete A's tour", aStillThere.data.length === 1, `n=${aStillThere.data.length}`);

await req(`/rest/v1/companies?id=eq.${A.id}`, { method: 'PATCH', token: B.token, body: { name: 'hijacked' }, headers: { prefer: 'return=minimal' } });
const aCompany = await req(`/rest/v1/companies?id=eq.${A.id}&select=name,plan`, { token: A.token });
check("B cannot rename A's company", aCompany.data[0] && aCompany.data[0].name === 'tenant-a company', JSON.stringify(aCompany.data));

const bSetsPlan = await req(`/rest/v1/companies?id=eq.${B.id}`, { method: 'PATCH', token: B.token, body: { plan: 'agency' } });
check('a company cannot promote itself', bSetsPlan.status >= 400, `status ${bSetsPlan.status}`);

// --- storage
const bSignsPrivate = await req(`/storage/v1/object/sign/tours/${privA.path}`, { method: 'POST', token: B.token, body: { expiresIn: 60 } });
check("B cannot sign A's unpublished image", bSignsPrivate.status >= 400, `status ${bSignsPrivate.status}`);

const bSignsPublic = await req(`/storage/v1/object/sign/tours/${pubA.path}`, { method: 'POST', token: B.token, body: { expiresIn: 60 } });
check("B can sign A's published image (published tours are public)", bSignsPublic.status === 200, `status ${bSignsPublic.status}`);

const bUploadsIntoA = await req(`/storage/v1/object/tours/${A.id}/tours/${pubA.id}/evil.jpg`, { method: 'POST', token: B.token, body: jpeg, raw: true, headers: { 'content-type': 'image/jpeg' } });
check("B cannot upload into A's folder", bUploadsIntoA.status === 403, `status ${bUploadsIntoA.status}`);

const bOverwritesA = await req(`/storage/v1/object/tours/${pubA.path}`, { method: 'POST', token: B.token, body: jpeg, raw: true, headers: { 'content-type': 'image/jpeg', 'x-upsert': 'true' } });
check("B cannot overwrite A's image", bOverwritesA.status === 403, `status ${bOverwritesA.status}`);

const bListsStorage = await req('/storage/v1/object/list/tours', { method: 'POST', token: B.token, body: { prefix: '', limit: 50 } });
const leaked = Array.isArray(bListsStorage.data) ? bListsStorage.data.filter((o) => String(o.name).startsWith(`${A.id}/`)) : [{ name: 'unexpected body' }];
check("B's storage listing contains none of A's objects", bListsStorage.status === 200 && leaked.length === 0, `${leaked.length} of A's objects`);

// --- operator surface
for (const [fn, args] of [['admin_overview', {}], ['admin_tours', { p_owner: A.id }], ['admin_set_company', { p_id: A.id, p_status: 'disabled', p_plan: null }]]) {
  const r = await req(`/rest/v1/rpc/${fn}`, { method: 'POST', token: B.token, body: args });
  check(`a company account is refused ${fn}`, r.status >= 400, `status ${r.status}`);
}
const stillActive = await req(`/rest/v1/companies?id=eq.${A.id}&select=status`, { token: A.token });
check("A's company was not disabled by B", stillActive.data[0] && stillActive.data[0].status === 'active', JSON.stringify(stillActive.data));

// --- anonymous surface
const anonReads = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: pubA.id } });
check('a visitor reads a published tour by id', anonReads.status === 200 && anonReads.data.length === 1, `status ${anonReads.status}`);
const dto = anonReads.data && anonReads.data[0] ? Object.keys(anonReads.data[0]).sort().join(',') : '';
check('the public document carries no owner, email or plan', !!dto && !/owner|email|plan|slug|credits/.test(dto), dto);
const anonLists = await req('/rest/v1/tours?select=id&limit=5');
check('a visitor cannot list tours', anonLists.status >= 400, `status ${anonLists.status}`);
const anonCompanies = await req('/rest/v1/companies?select=id&limit=5');
check('a visitor cannot read companies', anonCompanies.status >= 400, `status ${anonCompanies.status}`);
const anonSignsPrivate = await req(`/storage/v1/object/sign/tours/${privA.path}`, { method: 'POST', body: { expiresIn: 60 } });
check("a visitor cannot sign an unpublished tour's image", anonSignsPrivate.status >= 400, `status ${anonSignsPrivate.status}`);
const anonPublicPrivate = await req(`/storage/v1/object/public/tours/${privA.path}`);
check("a visitor cannot fetch an unpublished image by URL", anonPublicPrivate.status >= 400, `status ${anonPublicPrivate.status}`);
const anonListsStorage = await req('/storage/v1/object/list/tours', { method: 'POST', body: { prefix: '', limit: 5 } });
check('a visitor cannot list storage', anonListsStorage.status === 200 && Array.isArray(anonListsStorage.data) && anonListsStorage.data.length === 0, JSON.stringify(anonListsStorage.data).slice(0, 80));

// --- the link stops working
await req(`/rest/v1/tours?id=eq.${pubA.id}`, { method: 'PATCH', token: A.token, body: { published: false }, headers: { prefer: 'return=minimal' } });
const afterUnpublish = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: pubA.id } });
check('unpublishing stops the link working', afterUnpublish.status === 200 && afterUnpublish.data.length === 0, `n=${afterUnpublish.data && afterUnpublish.data.length}`);

await req(`/rest/v1/tours?id=eq.${pubA.id}`, { method: 'DELETE', token: A.token, headers: { prefer: 'return=minimal' } });
const afterDelete = await req('/rest/v1/rpc/get_public_tour_v2', { method: 'POST', body: { p_id: pubA.id } });
check('deleting stops the link working', afterDelete.status === 200 && afterDelete.data.length === 0, `n=${afterDelete.data && afterDelete.data.length}`);

// --- accounts
const noToken = await req('/auth/v1/user');
check('the user endpoint refuses a request with no session', noToken.status >= 400, `status ${noToken.status}`);
const bAdminUsers = await req('/auth/v1/admin/users', { token: B.token });
check('the auth admin endpoint refuses a company account', bAdminUsers.status >= 400, `status ${bAdminUsers.status}`);

console.log(`\n${pass} of ${results.length} passed`);
if (pass !== results.length) {
  console.log('\nfailed:');
  for (const r of results.filter((x) => !x.ok)) console.log(`  - ${r.name} [${r.detail}]`);
  process.exit(1);
}
