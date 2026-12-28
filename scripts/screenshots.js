#!/usr/bin/env node
// App Store screenshots for the 13-inch iPad (2064 x 2752 portrait, Apple's
// current size), in English and Danish, rendered in WebKit from the hosted
// content with the testflight config. Ads don't render outside the native app.
//   node scripts/screenshots.js   → release/screenshots/<lang>/NN-name.jpg (PNG converted to JPEG: Apple rejects alpha)
'use strict';
const fs = require('fs');
const path = require('path');
const { webkit } = require('@playwright/test');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const cfg = require('../release.config.json');
const OUT = path.join(ROOT, 'release', 'screenshots');
const PORT = 4174;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function schedule() {
  const res = await fetch(`${cfg.supabase.url}/rest/v1/rotation_schedule?select=active_from,active_until,puzzles(id,paintings(title))&order=active_from.asc`, { headers: { apikey: cfg.supabase.publishableKey } });
  return res.json();
}

(async () => {
  const configJs = fs.readFileSync(path.join(ROOT, 'www', 'config.js'), 'utf8');
  if (!configJs.includes('"ADMOB_TEST_MODE": true') || !configJs.includes(cfg.supabase.url)) throw new Error('Run npm run cap:sync:testflight first (www/config.js must be the testflight config).');
  const server = spawn(process.execPath, [path.join(ROOT, 'tests', 'serve.js'), String(PORT)], { stdio: 'inherit' });
  await sleep(500);
  const rows = await schedule();
  const now = new Date().toISOString();
  const active = rows.find((r) => r.active_from <= now && r.active_until > now).puzzles.id;
  const archive = rows.filter((r) => r.active_until <= now).map((r) => r.puzzles);
  // A colourful painting for the in-progress shot (the active one may be monochrome).
  const inProgress = (archive.find((p) => /Two Sisters|Langebro|Valkyries/.test(p.paintings.title)) || { id: active }).id;
  const finished = rows.filter((r) => r.active_until <= now).map((r) => r.puzzles).find((p) => /Harvest|Interior/.test(p.paintings.title)) || rows[0].puzzles;
  const browser = await webkit.launch();
  try {
    for (const [lang, locale] of [['en', 'en-GB'], ['da', 'da-DK']]) {
      const dir = path.join(OUT, lang);
      fs.mkdirSync(dir, { recursive: true });
      const context = await browser.newContext({ viewport: { width: 1032, height: 1376 }, deviceScaleFactor: 2, locale, hasTouch: true, isMobile: true });
      await context.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: configJs }));
      const page = await context.newPage();
      const shot = async (name) => {
        await sleep(2500);
        const png = path.join(dir, name);
        await page.screenshot({ path: png });
        // App Store Connect rejects images with an alpha channel: store as JPEG.
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', png, '--out', png.replace(/\.png$/, '.jpg')], { stdio: 'ignore' });
        fs.unlinkSync(png);
        console.log(`${lang}/${name.replace(/\.png$/, '.jpg')}`);
      };

      // Seed progress: the active puzzle part-painted, one archived puzzle finished.
      await page.goto(`http://127.0.0.1:${PORT}/index.html#puzzle=today`);
      await page.locator('#svgWrap svg path').first().waitFor({ state: 'attached', timeout: 60000 });
      const total = await page.locator('#svgWrap svg path[data-pnb-index]').count();
      await page.evaluate(({ inProgress, finished, total }) => {
        const painted = Array.from({ length: total }, (_, i) => i).filter((i) => (i * 7919) % 100 < 55);
        localStorage.setItem('pnb_progress_v1', JSON.stringify({ [inProgress]: { painted, completed: false }, [finished]: { painted: [], completed: true } }));
        localStorage.setItem('pnb_zoom_hint_seen', '1');
        localStorage.setItem('pnb_swatch_hint_seen', '1');
      }, { inProgress, finished: finished.id, total });

      await page.goto(`http://127.0.0.1:${PORT}/index.html`);
      await page.reload();
      await page.locator('#menuHistoryStrip .menuHistoryItem').first().waitFor({ timeout: 60000 });
      await shot('01-menu.png');

      await page.goto(`http://127.0.0.1:${PORT}/index.html#puzzle=${inProgress}`);
      await page.reload();
      await page.locator('#svgWrap svg path').first().waitFor({ state: 'attached', timeout: 60000 });
      await shot('02-painting.png');

      await page.goto(`http://127.0.0.1:${PORT}/index.html#puzzle=${finished.id}`);
      await page.reload();
      await page.locator('#svgWrap.revealed, .canvas.revealed').first().waitFor({ timeout: 60000 }).catch(() => {});
      await shot('03-finished.png');

      await page.goto(`http://127.0.0.1:${PORT}/index.html`);
      await page.reload();
      // The archive button is wired once the menu has loaded.
      await page.locator('#menuHistoryStrip .menuHistoryItem').first().waitFor({ timeout: 60000 });
      await page.locator('#menuArchiveBtn').click();
      await page.locator('#archiveGrid .menuHistoryItem').first().waitFor({ timeout: 60000 });
      await shot('04-archive.png');
      await context.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
