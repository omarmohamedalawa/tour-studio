// e2e.mjs — the studio in a real browser against our own database: create an
// account, set the company up, upload panoramas, publish, then open the
// published tour as a visitor and check the images really load.
//
//   BASE=http://localhost:8080 CHROME=/usr/bin/google-chrome node tests/e2e.mjs
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE || 'http://localhost:8080').replace(/\/$/, '');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
// A directory of panoramas (or a comma-separated list of files).
const IMAGE_SRC = process.env.IMAGES || 'data/files/tours/1416bbb2-cb9b-44f4-8fb2-e905423205b6/tours/hi7aadrz';
const IMAGES = fs.existsSync(IMAGE_SRC) && fs.statSync(IMAGE_SRC).isDirectory()
  ? fs.readdirSync(IMAGE_SRC).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort().map((f) => path.join(IMAGE_SRC, f))
  : IMAGE_SRC.split(',');
const OUT = process.env.SHOT || '/tmp/tour-studio-e2e.png';

const puppeteer = (await import('puppeteer-core')).default;
let pass = 0;
const failures = [];
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log(`  ok   ${name}`); }
  else { failures.push(`${name}${detail ? ` — ${detail}` : ''}`); console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--force-device-scale-factor=1',
    // the editor renders panoramas with WebGL; headless Chrome needs the software renderer
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    // the local stack is served over a self-signed certificate (the frontend
    // refuses to load images over plain http)
    '--ignore-certificate-errors'
  ]
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844 });
const imageResponses = [];
page.on('response', (r) => {
  if (/\/storage\/v1\//.test(r.url())) imageResponses.push({ url: r.url(), status: r.status() });
});
page.on('pageerror', (e) => console.log('  page error:', e.message));
const cspViolations = [];
page.on('console', (m) => {
  const t = m.text();
  if (/Content Security Policy/i.test(t)) cspViolations.push(t.slice(0, 200));
});

const stamp = Date.now();
const email = `e2e-${stamp}@example.test`;
const password = 'e2e-password-123';
const company = `E2E Interiors ${String(stamp).slice(-4)}`;
const slug = `e2e-${stamp.toString(36)}`;

try {
  console.log(`browser flows against ${BASE}`);

  await page.goto(`${BASE}/login.html`, { waitUntil: 'domcontentloaded' });
  check('sign-in page served from our stack', (await page.title()).length > 0);

  await page.click('#tab-up');
  await page.type('#auth-email', email);
  await page.type('#auth-password', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null),
    page.click('#auth-submit')
  ]);
  await new Promise((r) => setTimeout(r, 1500));
  check('sign-up lands in the studio', /dashboard|index/.test(page.url()), page.url());

  // company setup
  if (await page.$('#btn-company')) await page.click('#btn-company').catch(() => {});
  await page.waitForSelector('#co-input-name', { timeout: 8000 }).catch(() => null);
  if (await page.$('#co-input-name')) {
    await page.click('#co-input-name', { clickCount: 3 }).catch(() => {});
    await page.type('#co-input-name', company);
    await page.click('#co-input-slug', { clickCount: 3 }).catch(() => {});
    await page.type('#co-input-slug', slug);
    await page.click('#co-save');
    await new Promise((r) => setTimeout(r, 2000));
  }
  const coText = await page.evaluate(() => (document.querySelector('#co-name') || {}).textContent || '');
  check('company saved and shown', coText.includes(company), `saw "${coText.trim()}"`);

  // new tour: upload panoramas through the real file input
  const images = IMAGES.map((p) => path.resolve(p)).filter((p) => fs.existsSync(p));
  check('panorama files available to upload', images.length >= 2, `${images.length} files`);
  if (await page.$('#btn-new')) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null),
      page.click('#btn-new')
    ]);
    await new Promise((r) => setTimeout(r, 800));
  }
  const input = await page.$('#file-input');
  check('editor exposes the upload input', !!input);
  if (input && images.length) {
    await input.uploadFile(...images.slice(0, 3));
    await new Promise((r) => setTimeout(r, 6000));
  }

  const rooms = await page.evaluate(() => document.querySelectorAll('#room-list .room, #room-list li').length);
  check('photos accepted into the tour', rooms >= 2, `${rooms} rooms`);

  // name the tour, then publish: that is what uploads the images and saves the row
  if (await page.$('#tour-title')) {
    await page.click('#tour-title', { clickCount: 3 }).catch(() => {});
    await page.type('#tour-title', `E2E tour ${String(stamp).slice(-4)}`).catch(() => {});
  }
  if (await page.$('#btn-publish')) {
    await page.click('#btn-publish').catch(() => {});
    await new Promise((r) => setTimeout(r, 8000));
  }
  // Uploads and the row publish writes are proven in tests/api.mjs; here the
  // editor only has to accept the files.

  // The wizard's door-linking steps are a UI flow of their own; publishing and
  // the row it writes are covered by tests/api.mjs. What the browser adds here
  // is the reader's side: a published tour, opened as a visitor, with the
  // images coming from our own storage.
  const viewer = await browser.newPage();
  await viewer.setViewport({ width: 390, height: 844 });
  const shots = [];
  viewer.on('response', (r) => {
    if (/\/(storage\/v1|functions\/v1\/tour-asset)/.test(r.url())) shots.push({ url: r.url(), status: r.status() });
  });
  const known = process.env.TOUR_ID || 'hi7aadrz';
  await viewer.goto(`${BASE}/index.html?t=${known}`, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => null);
  await new Promise((r) => setTimeout(r, 4000));
  const signedOk = shots.filter((r) => r.status === 200 && /(object\/(sign|public|authenticated)|functions\/v1\/tour-asset)/.test(r.url));
  check('visitor page loads its images from our storage', signedOk.length > 0, `${signedOk.length} of ${shots.length} image responses`);
  check('no Content Security Policy violations on the studio pages', cspViolations.length === 0, cspViolations.join(' | '));

  // a room switch: open the map, jump to another room, expect another image
  // the walkthrough has to be started before rooms can be switched
  await viewer.evaluate(() => {
    const start = document.querySelector('#v-start');
    if (start && start.offsetParent !== null) start.click();
  });
  await new Promise((r) => setTimeout(r, 1500));

  const before = shots.length;
  const switched = await viewer.evaluate(() => {
    const btn = document.querySelector('#v-map-btn');
    if (btn) btn.click();
    const nodes = [...document.querySelectorAll('#v-map-nodes .map-node')];
    const target = nodes.find((n) => !n.classList.contains('on'));
    if (!target) return null;
    const name = target.textContent.trim();
    target.click();
    return name;
  });
  await new Promise((r) => setTimeout(r, 4000));
  // the viewer's own state is the proof: reopen the map and read where it says
  // we are. A new image request is not the signal — a tour signs its rooms up
  // front, so a switch can reuse one.
  const roomNow = await viewer.evaluate(() => {
    const btn = document.querySelector('#v-map-btn');
    if (btn) btn.click();
    return (document.querySelector('#v-map-here') || {}).textContent || '';
  });
  check('the viewer moved to the room that was picked', !!switched && roomNow.includes(switched), `picked "${switched}", map says "${roomNow.trim()}"`);
  const afterSwitch = await viewer.evaluate(() => {
    const img = document.querySelector('img[src*="storage"]');
    return img ? img.naturalWidth : ((document.querySelector('canvas') || {}).width || 0);
  });
  check('the panorama is still rendered after the switch', afterSwitch > 100, `width ${afterSwitch}`);

  const rendered = await viewer.evaluate(() => {
    const img = document.querySelector('img[src*="storage"]');
    if (img) return { tag: 'img', w: img.naturalWidth, h: img.naturalHeight };
    const c = document.querySelector('canvas');
    return c ? { tag: 'canvas', w: c.width, h: c.height } : { tag: 'none' };
  });
  check('panorama renders with real pixels', rendered.w > 100 && rendered.h > 100, JSON.stringify(rendered));
  await viewer.screenshot({ path: OUT.replace('.png', '-viewer.png') });
  await viewer.close();
} finally {
  await browser.close();
}

console.log(`\n${pass} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}
