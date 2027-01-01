// Films home > painting > back > archive > painting > back > another painting > back in the real app, as numbered frames.
//   node redesign/harness/flow.js <outDir> [landscape]
// Requests get 150 ms of latency, and a stand-in for the native ad banner behaves like the plugin's
// iOS code: every showBanner removes the old banner and shows a new one when it has loaded.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { webkit } = require('@playwright/test');
const { open, seed, rows, BASE, PORT, ROOT, problems, sleep } = require('./shoot.js');
const OUT = path.resolve(process.argv[2]);
const banner = () => {
  const heard = {}; let el = null;
  const say = (name, data) => (heard[name] || []).forEach((fn) => fn(data));
  window.Capacitor = { getPlatform: () => 'ios', isNativePlatform: () => true, Plugins: { AdMob: {
    initialize: async () => {}, requestConsentInfo: async () => ({ status: 'OBTAINED', canRequestAds: true }), requestTrackingAuthorization: async () => {},
    addListener: (name, fn) => { (heard[name] = heard[name] || []).push(fn); return { remove() {} }; },
    showBanner: async () => {
      if (el) el.remove();
      setTimeout(() => { el = document.createElement('div'); el.id = 'ad'; el.textContent = 'Test Ad'; el.style.cssText = 'position:fixed;z-index:99999;bottom:0;left:50%;width:728px;height:90px;margin-left:-364px;background:#fff;color:#333;display:grid;place-items:center;font:600 20px sans-serif'; document.body.appendChild(el); say('bannerAdSizeChanged', { width: 728, height: 90 }); }, 400);
    } } } };
};
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const server = spawn(process.execPath, [path.join(ROOT, 'tests/serve.js'), String(PORT)]); await sleep(500);
  const b = await webkit.launch();
  try {
    const page = await open(b, process.argv[3] === 'landscape' ? { width: 1180, height: 820 } : { width: 820, height: 1180 }, { ...seed, pnb_swatch_hint_seen: '1', pnb_zoom_hint_seen: '1' });
    let loads = 0; page.on('domcontentloaded', () => { loads += 1; });
    await page.addInitScript(banner);
    const cfg = { APP_NAME: 'MesterMaler', PRIVACY_POLICY_URL: 'https://example.test/', SUPABASE_URL: 'https://mock-supabase.test', SUPABASE_PUBLISHABLE_KEY: 'x', ENV: 'production', LANG: 'da', ADMOB_TEST_MODE: true, ADMOB_HINT_REWARD_COUNT: 3, ADMOB_AD_UNITS: { banner: { ios: 'test' } } };
    await page.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.PNB_CONFIG=${JSON.stringify(cfg)}` }));
    await page.route('https://mock-supabase.test/**', async (r) => { await sleep(150); await r.fallback(); });
    await page.goto(BASE); await page.locator('#menuHistoryStrip button').first().waitFor(); await sleep(4000);
    let step = 'home', filming = true, n = 0; const t0 = Date.now();
    const film = (async () => { while (filming) { const at = Date.now() - t0, s = step; try { await page.screenshot({ path: path.join(OUT, `${String(n).padStart(3, '0')}-${String(at).padStart(5, '0')}ms-${s}.jpg`), type: 'jpeg', quality: 60, scale: 'css', animations: 'allow', timeout: 2000 }); n += 1; } catch (_e) { /* mid-navigation */ } } })();
    const tap = async (name, sel, i = 0) => { step = name; await page.locator(sel).nth(i).evaluate((e) => e.click()); };
    const start = loads;
    const archive = async () => { if (!await page.locator('#archiveOverlay.show').count()) { await tap('archive-again', '#menuArchiveBtn'); await page.locator('#archiveGrid button').first().waitFor(); await sleep(1200); } };
    await tap('from-home', '#menuTodayCard'); await page.locator('#pnb-svg.show').waitFor(); await sleep(1500);
    await tap('back-home', '#homeBtn'); await sleep(2200);
    await tap('to-archive', '#menuArchiveBtn'); await page.locator('#archiveGrid button').first().waitFor(); await sleep(2500);
    await page.locator('#archiveOverlay').evaluate((e) => { e.scrollTop = 500; }); await sleep(1500);
    await tap('to-painting-1', '#archiveGrid button', 9); await page.locator('#pnb-svg.show').waitFor(); await sleep(1500);
    await tap('back-1', '#homeBtn'); await page.locator('#homeBtn').waitFor(); await sleep(2200); await archive();
    await tap('to-painting-2', '#archiveGrid button', 2); await page.locator('#pnb-svg.show').waitFor(); await sleep(1500);
    await tap('back-2', '#homeBtn'); await sleep(2200);
    filming = false; await film;
    console.log(`${n} frames in ${OUT}; documents loaded during the flow: ${loads - start}; errors: ${problems.join('; ') || 'none'}`);
  } finally { await b.close(); server.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });
