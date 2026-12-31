// Repeatable screenshots of the real app (index.html in this checkout) in WebKit.
//   NODE_PATH=<repo>/node_modules node redesign/harness/shoot.js <outDir>
// Supabase and SMK are answered from ./data, config.js is replaced, and no Capacitor plugin exists,
// so nothing reaches the network and no shipped file is changed.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { webkit } = require('@playwright/test');
const { paintEverything } = require('../../tests/helpers');
const ROOT = path.resolve(__dirname, '../..'), D = path.join(__dirname, 'data'), OUT = path.resolve(process.argv[2] || 'redesign/before');
const PORT = 4188, BASE = `http://127.0.0.1:${PORT}/index.html`, SB = 'https://mock-supabase.test';
const ACTIVE = 21, HALF = 18, FINISHED = 19, DAY = 864e5;
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'saved-progress.json')));
const src = JSON.parse(fs.readFileSync(path.join(D, 'schedule.json')));
// Shift the calendar so painting 21 is always this week's.
const rows = src.map((r, i) => { const f = Date.now() - 2 * DAY + (i + 1 - ACTIVE) * 7 * DAY; return { ...r, active_from: new Date(f).toISOString(), active_until: new Date(f + 7 * DAY).toISOString() }; });
const num = (p) => String(rows.findIndex((r) => Object.values(r.puzzles).includes(p)) + 1).padStart(2, '0');
const id = (n) => rows[n - 1].puzzles.id;
const cfg = { APP_NAME: 'MesterMaler', PRIVACY_POLICY_URL: 'https://example.test/', SUPABASE_URL: SB, SUPABASE_PUBLISHABLE_KEY: 'x', ENV: 'production', LANG: 'da', ADMOB_TEST_MODE: true, ADMOB_HINT_REWARD_COUNT: 3 };
const DA = { KMS3696: 'Stue i Strandgade med solskin på gulvet', KMS3671: 'Kvindefigur set fra ryggen', DEP289: 'I Høst', KMS3969: 'To søstre', KMS7284: 'Langebro i måneskin med løbende figurer', KMS4582: 'Et boelsted ved Lodskov nær Vognserup. Studie', KMS4558: 'Kammerjunker og senere amtmand Frederik Wilhelm Caspar von Benzon' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

async function open(browser, viewport, store, state = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, locale: 'da-DK' });
  await ctx.route((u) => u.hostname !== '127.0.0.1', async (route) => {
    const u = new URL(route.request().url());
    if (state.offline) return route.abort('internetdisconnected');
    if (u.hostname === 'api.smk.dk') return route.fulfill({ json: { items: [{ titles: [{ title: DA[u.searchParams.get('object_number')] || '' }], production: [{ creator_date_of_birth: '1864-05-15T00:00:00Z', creator_date_of_death: '1916-02-13T00:00:00Z' }], production_date: [{ period: '1901' }], object_names: [{ name: 'maleri' }], techniques: ['Olie på lærred'], acquisition_date: '1914-01-01T00:00:00Z' }] } });
    const file = u.pathname.split('/public/puzzles/')[1];
    if (file) {
      const f = decodeURIComponent(file), n = num(f), kind = f.endsWith('.svg') ? 'svg' : /thumb/i.test(f) ? 'thumb.jpg' : 'ref.jpg';
      if ((state.noPhoto && kind !== 'svg') || (state.noSvg && kind === 'svg')) return route.fulfill({ status: 404 });
      if (state.slowSvg && kind === 'svg') await sleep(4000);
      let p = path.join(D, `${n}.${kind}`); if (kind === 'ref.jpg' && !fs.existsSync(p)) p = path.join(D, `${n}.thumb.jpg`); // not every full photo is in the snapshot
      return fs.existsSync(p) ? route.fulfill({ path: p, contentType: kind === 'svg' ? 'image/svg+xml' : 'image/jpeg' }) : route.fulfill({ status: 404 });
    }
    if (u.pathname.endsWith('/puzzles')) return route.fulfill({ json: rows.filter((r) => `eq.${r.puzzles.id}` === u.searchParams.get('id')).map((r) => r.puzzles) });
    if (u.pathname.endsWith('/rotation_schedule')) return route.fulfill({ json: u.searchParams.get('active_from') ? (state.noActive ? [] : [rows[ACTIVE - 1]]) : (state.noActive ? rows.slice(0, ACTIVE - 1) : rows) });
    return route.fulfill({ status: 404 });
  });
  await ctx.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.PNB_CONFIG=${JSON.stringify(cfg)}` }));
  if (!state.firstBoot) await ctx.addInitScript(() => sessionStorage.setItem('pnb_booted', '1'));
  await ctx.addInitScript((s) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } }, store);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !state.offline && !state.noActive && !/production error/.test(m.text())) problems.push(m.text()); });
  return page;
}

module.exports = { open, id, rows, seed, BASE, PORT, ROOT, problems, sleep, paintEverything, ACTIVE };
if (require.main !== module) return; // used as a library by verify.js

(async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'tests/serve.js'), String(PORT)]);
  await sleep(500);
  const browser = await webkit.launch();
  try {
    for (const [name, viewport] of [['portrait', { width: 820, height: 1180 }], ['landscape', { width: 1180, height: 820 }]]) {
      const dir = path.join(OUT, name); fs.mkdirSync(dir, { recursive: true });
      const shot = (page, f) => page.screenshot({ path: path.join(dir, f + '.jpg'), type: 'jpeg', quality: 85 });
      const canvas = async (page, n) => { await page.goto(`${BASE}#puzzle=${id(n)}`); await page.locator('#pnb-svg.show').waitFor(); await sleep(1200); };
      const settle = (page) => page.waitForFunction(() => { const v = [...document.querySelectorAll('.card .ph, #menuTodayCard:not(:disabled) .ph')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.top < innerHeight && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden'; }); return !v.length; }, null, { timeout: 60000 }).then(() => sleep(700));
      const home = async (page) => { await page.goto(BASE); await page.locator('#menuHistoryStrip button').first().waitFor(); await settle(page); };
      let p = await open(browser, viewport, seed);
      await home(p); await shot(p, '01-home');
      await p.evaluate(() => document.documentElement.style.setProperty('--banner-h', '90px')); await sleep(300); await shot(p, '01b-home-with-ad-space');
      await p.evaluate(() => document.documentElement.style.removeProperty('--banner-h'));
      await p.locator('#menuArchiveBtn').click(); await p.locator('#archiveGrid button').first().waitFor(); await settle(p); await shot(p, '02-archive-all');
      await p.locator('[data-filter=started]').click(); await settle(p); await shot(p, '02b-archive-started');
      await p.locator('[data-filter=finished]').click(); await settle(p); await shot(p, '02c-archive-finished');
      await p.locator('#archiveCloseBtn').click(); await p.locator('#aboutBtn').click(); await sleep(500); await p.evaluate(() => { document.getElementById('privacyOptionsBtn').hidden = false; }); await shot(p, '12-about');
      p = await open(browser, viewport, {}); await home(p); await p.locator('#menuArchiveBtn').click(); await p.locator('#archiveGrid button').first().waitFor();
      await p.locator('[data-filter=started]').click(); await sleep(400); await shot(p, '02d-archive-empty-started'); await p.locator('[data-filter=finished]').click(); await sleep(400); await shot(p, '02e-archive-empty-finished');
      p = await open(browser, viewport, { ...seed, pnb_progress_v1: { ...seed.pnb_progress_v1, [id(ACTIVE)]: { painted: [], completed: true } } }); await home(p); await shot(p, '01c-home-featured-finished');
      p = await open(browser, viewport, seed); await canvas(p, ACTIVE); await shot(p, '03-new-painting');
      p = await open(browser, viewport, seed, { slowSvg: true }); await p.goto(BASE); await p.locator('#splashOverlay').waitFor({ state: 'hidden' }); await p.evaluate(() => svgTexts.clear()); await p.locator('#menuTodayCard').click(); await p.locator('#busy.show').waitFor(); await sleep(400); await shot(p, '03b-loading');
      p = await open(browser, viewport, seed); await canvas(p, HALF);
      // The fixture must come back exactly as it was saved.
      const painted = await p.evaluate(() => [...document.querySelectorAll('#pnb-svg path[data-painted="1"]')].map((e) => +e.dataset.pnbIndex).sort((a, b) => a - b)), want = [...seed.pnb_progress_v1[id(HALF)].painted].sort((a, b) => a - b);
      const stored = await p.evaluate(() => localStorage.getItem('pnb_progress_v1'));
      const same = JSON.stringify(painted) === JSON.stringify(want), sameStore = stored === JSON.stringify(seed.pnb_progress_v1);
      console.log(`${name}: ${painted.length}/${want.length} regions restored, identical regions: ${same}, stored value unchanged: ${sameStore}`);
      if (!same || !sameStore) problems.push('saved progress differs');
      await shot(p, '04-half-finished');
      const colour = await p.evaluate(() => document.querySelector('#pnb-svg path[data-painted="0"]:not([data-color-num="-1"])').dataset.colorNum);
      await p.locator(`.swatch[data-num="${colour}"]`).click(); await p.locator('#progressToggleBtn').click(); await sleep(900); await shot(p, '05-statistics-colour-selected');
      await p.evaluate(() => document.documentElement.style.setProperty('--banner-h', '90px')); await sleep(300); await p.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(300); await shot(p, '05b-with-ad-space');
      await p.evaluate(() => { document.documentElement.style.removeProperty('--banner-h'); dispatchEvent(new Event('resize')); }); await sleep(300);
      await p.locator('#hintBtn').click(); await sleep(420); await shot(p, '06-hint');
      p = await open(browser, viewport, seed); await canvas(p, HALF); await p.evaluate(() => { const s = document.querySelector('.swatches'); s.scrollLeft = s.scrollWidth; s.scrollTop = s.scrollHeight; }); await sleep(300); await shot(p, '04b-palette-end');
      await paintEverything(p); await sleep(300); await shot(p, '07-completion-last-region');
      await p.locator('#svgWrap.revealed').waitFor(); await sleep(350); await shot(p, '08a-unveiling-moves'); await sleep(1300); await shot(p, '08b-unveiling-dissolve');
      await p.locator('#svgWrap.sPlaque').waitFor(); await sleep(450); await shot(p, '08c-unveiling-engraving');
      await p.locator('#svgWrap.sActions').waitFor(); await sleep(700); await shot(p, '09-completion-end');
      await p.locator('#viewAloneBtn').click(); await sleep(600); await shot(p, '09b-painting-alone');
      p = await open(browser, viewport, seed); await p.goto(`${BASE}#puzzle=${id(FINISHED)}`); await p.locator('.finalImage.show').waitFor(); await sleep(900); await shot(p, '10-reopened-finished');
      p = await open(browser, viewport, {}, { offline: true }); await p.goto(BASE); await p.locator('#offlineOverlay').waitFor(); await sleep(700); await shot(p, '11-offline');
      p = await open(browser, viewport, seed, { noActive: true }); await home(p); await shot(p, '13-no-current-painting');
      p = await open(browser, viewport, {}); await home(p); await p.evaluate(() => showProductionError('LOAD_PUZZLE_FAILED')); await sleep(300); await shot(p, '14-error');
      p = await open(browser, viewport, {}, { firstBoot: true }); await p.goto(BASE, { waitUntil: 'commit' }); await sleep(1500); await shot(p, '00-splash');
      console.log(name, 'ok');
    }
  } finally { await browser.close(); server.kill(); }
  console.log(problems.length ? 'PROBLEMS\n' + [...new Set(problems)].join('\n') : 'no page errors');
})().catch((e) => { console.error(e); process.exit(1); });
