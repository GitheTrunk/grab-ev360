// Records the in-app video guides (public/guides) from the running prototype.
// 1. Start the API on :3001 (memory store) and the web app on :5173 with VITE_API_URL=http://localhost:3001
// 2. node scripts/record-guides.mjs [trial|pay|charge|service]
// Needs Playwright and ffmpeg. Captions come from the KM dictionary, so edit Khmer text there and re-record.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const OUT = ROOT + '/public/guides';
mkdirSync(OUT, { recursive: true });
const kmSrc = readFileSync(ROOT + '/src/i18n.km.ts', 'utf8');
const KM = new Function('return ' + kmSrc.slice(kmSrc.indexOf('{'), kmSrc.lastIndexOf('}') + 1))();
const API = 'http://localhost:3001';
const post = (u, b) => fetch(API + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (ms) => { const s = ms / 1000; const h = String(Math.floor(s / 3600)).padStart(2, '0'); const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0'); return `${h}:${m}:${(s % 60).toFixed(3).padStart(6, '0')}`; };

const CLIPS = {
  trial: {
    setup: async () => { await post('/demo/reset'); },
    start: 'home',
    run: async ({ cap, tap, L, scroll }) => {
      await cap('Tap “See my savings” on Home.'); await sleep(1600);
      await tap(L('See my savings'));
      await cap('Grab compares your fuel and electricity costs using your own trips.'); await sleep(1800); await scroll(260); await sleep(2200);
      await cap('Like what you see? Join the free 2-week trial. No deposit.'); await scroll(600); await sleep(1500);
      await tap(L('Join the free 2-week trial'));
      await cap('Dealers now value your old vehicle and send you offers.'); await sleep(4200);
    },
  },
  pay: {
    setup: async () => {
      await post('/demo/reset'); const d = await post('/drivers/drv_sokha/trial');
      await post(`/drivers/drv_sokha/offers/${d.offers[0].id}/accept`); await post('/drivers/drv_sokha/handover', { slot: 'Mon 9:00' });
    },
    start: 'home',
    run: async ({ cap, tap, L, scroll }) => {
      await cap('After the handover, Home shows what you pay each day.'); await sleep(2500);
      await tap(L('Continue'));
      await cap('The installment comes out of your Grab earnings automatically.'); await sleep(3000);
      await cap('It never goes over 30% of what you earned that day.'); await scroll(220); await sleep(3200);
      await cap('Tap Plans to see everything EV360 Care includes.'); await sleep(1200);
      await tap(L('Plans'), { exact: true, inPhone: true, first: true });
      await sleep(1200); await scroll(300); await sleep(2500);
    },
  },
  charge: {
    setup: async () => { await post('/demo/reset'); await post('/drivers/drv_sokha/trial'); },
    start: 'home',
    run: async ({ cap, tap, L, page, phone }) => {
      await cap('Tap Charge to see stations near you.'); await sleep(1500);
      await tap(L('Charge'), { nav: true });
      await cap('Green is charging, blue is battery swap. Free slots update live.'); await sleep(3200);
      await cap('Pick a station to see its price and free slots.');
      const markers = phone.locator('div[role="img"] button');
      await tap(markers.nth(2)); await sleep(1800);
      await cap('Reserve and pay with KHQR in one tap.'); await sleep(800);
      await tap(L('Reserve and pay with KHQR')); await sleep(3200);
    },
  },
  service: {
    setup: async () => { await post('/demo/reset'); await post('/drivers/drv_sokha/trial'); },
    start: 'home',
    run: async ({ cap, tap, L, phone, scroll }) => {
      await cap('Tap Service to find a partner service center.'); await sleep(1400);
      await tap(L('Service'), { nav: true }); await sleep(800);
      await cap('Pick a center, a service and a time.'); await sleep(600);
      await tap(phone.getByRole('button', { name: /ONiON Service Toul Kork/ }));
      await scroll(330); await sleep(600);
      await tap(phone.locator('input[type=radio]').nth(1)); await sleep(500);
      await tap(L('Today 15:00')); await sleep(500);
      await cap('Book it. The center confirms in the app.');
      await tap(L('Book service')); await sleep(2600);
      await cap('Stuck? Tap Help at the top any time.'); await sleep(1200);
      await tap(phone.locator(`button[aria-label="${L('Help & support')}"]`)); await sleep(1500);
      await cap('Call the hotline, chat with Grab, or read quick answers.'); await sleep(1500);
      await tap(L('Quick answers')); await sleep(700);
      await tap(L('How is my daily payment taken?')); await sleep(3500);
    },
  },
};

const only = process.argv[2];
const browser = await chromium.launch();
for (const [name, clip] of Object.entries(CLIPS)) {
  if (only && only !== name) continue;
  for (const lang of ['en', 'km']) {
    await clip.setup();
    const L = (en) => (lang === 'km' ? KM[en] ?? en : en);
    const tmp = `/tmp/ev360-guides/raw-${name}-${lang}`; rmSync(tmp, { recursive: true, force: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, recordVideo: { dir: tmp, size: { width: 1280, height: 1000 } } });
    await ctx.addInitScript((l) => { localStorage.setItem('ev360-lang', l); }, lang);
    const born = Date.now();
    const page = await ctx.newPage();
    await page.goto(`http://localhost:5173/driver#${clip.start}`, { waitUntil: 'networkidle' });
    const hide = page.getByRole('button', { name: L('Hide demo story') });
    if (await hide.count()) await hide.first().click();
    await page.addStyleTag({ content: '.tapdot{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(0,177,79,.35);border:3px solid rgba(0,120,55,.9);pointer-events:none;z-index:9999;animation:tp .6s ease-out forwards}@keyframes tp{0%{transform:scale(.4);opacity:1}100%{transform:scale(1.3);opacity:0}}' });
    await sleep(1200);
    const frame = page.locator('div.rounded-\\[44px\\]').first();
    const phone = frame;
    const box = await frame.boundingBox();
    const scrollArea = phone.locator('.scroll-thin.flex-1').first();
    const cues = []; const t0 = Date.now();
    const cap = async (en) => { const now = Date.now() - t0; if (cues.length) cues.at(-1).end = now; cues.push({ start: now, end: null, text: lang === 'km' ? KM[en] ?? (console.warn('MISSING KM', en), en) : en }); };
    const tap = async (target, opts = {}) => {
      let loc = typeof target === 'string'
        ? (opts.nav ? phone.locator('nav[aria-label="App tabs"] button', { hasText: target }) : phone.getByRole('button', { name: target, exact: !!opts.exact }))
        : target;
      loc = loc.first();
      await loc.scrollIntoViewIfNeeded(); await sleep(250);
      const b = await loc.boundingBox();
      await page.evaluate(({ x, y }) => { const d = document.createElement('div'); d.className = 'tapdot'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 700); }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
      await sleep(350); await loc.click(); await sleep(700);
    };
    const scroll = async (px) => { await scrollArea.evaluate((el, px) => el.scrollBy({ top: px, behavior: 'smooth' }), px); await sleep(700); };
    await clip.run({ cap, tap, L, page, phone, scroll });
    const total = Date.now() - t0; cues.at(-1).end = total;
    const offset = (t0 - born) / 1000;
    await ctx.close();
    const raw = readdirSync(tmp).find((f) => f.endsWith('.webm'));
    const out = `${OUT}/${name}-${lang}`;
    // Crop to the phone's screen (inside its 10px bezel).
    const crop = `crop=${Math.round(box.width) - 20}:${Math.round(box.height) - 20}:${Math.round(box.x) + 10}:${Math.round(box.y) + 10}`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', offset.toFixed(2), '-i', `${tmp}/${raw}`, '-t', (total / 1000 + 0.3).toFixed(2), '-vf', `${crop},scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${out}.mp4`]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', (total / 2000).toFixed(2), '-i', `${out}.mp4`, '-frames:v', '1', '-vf', 'scale=240:-2', '-q:v', '5', `${out}.jpg`]);
    writeFileSync(`${out}.vtt`, 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${fmt(c.start)} --> ${fmt(Math.max(c.end, c.start + 800))}\n${c.text}\n`).join('\n'));
    console.log(name, lang, (total / 1000).toFixed(1) + 's', `offset ${offset.toFixed(2)}`, crop);
  }
}
await browser.close();
