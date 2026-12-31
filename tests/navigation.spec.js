// Moving between home, archive and paintings: one document, no blank frame, nothing that jumps.
const { test, expect } = require('@playwright/test');
const { setUp, paintEverything, PUZZLES } = require('./helpers');

const quiet = { pnb_swatch_hint_seen: '1', pnb_zoom_hint_seen: '1', pnb_booted: '1' };

// Notes on every animation frame what the user can see, so a blank or wrong moment can't hide between checks.
function watch() {
  window.__loadedAt = performance.timeOrigin;
  window.__frames = [];
  const visible = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).display !== 'none'; };
  const look = () => {
    const covered = visible('#menuOverlay') || visible('#archiveOverlay') || visible('#aboutOverlay');
    const sheet = document.querySelector('#pnb-svg .sheet');
    const box = sheet && sheet.getBoundingClientRect();
    const fading = [...document.querySelectorAll('.menuOverlay, .archiveOverlay')].some((el) => getComputedStyle(el).opacity !== '1');
    window.__frames.push({
      at: performance.now(),
      splash: visible('#splashOverlay'), covered, fading, loader: visible('#busy'),
      canvas: box ? [box.x, box.y, box.width, box.height].map(Math.round).join() : null,
      foot: getComputedStyle(document.querySelector('.canvas')).paddingBottom,
      screens: ['#menuOverlay', '#archiveOverlay'].filter(visible).length,
      waiting: [...document.querySelectorAll('.card .ph')].filter((el) => { const b = el.getBoundingClientRect(); return visible(`#${el.closest('main, section').id}`) && b.top < innerHeight && b.bottom > 0; }).length,
    });
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

async function start(page, state = {}, store = {}) {
  const seen = await setUp(page, { lang: 'en', ...state });
  await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) (k === 'pnb_booted' ? sessionStorage : localStorage).setItem(k, v); }, { ...quiet, ...store });
  const loads = [];
  page.on('domcontentloaded', () => loads.push(page.url()));
  await page.goto('/index.html');
  await expect(page.locator('#splashOverlay')).toBeHidden();
  await expect(page.locator('#menuHistoryStrip .ph')).toHaveCount(0);
  return { ...seen, loads };
}

const inStudio = (page) => expect.poll(() => page.evaluate(() => screen === 'painting' && getComputedStyle(document.getElementById('archiveOverlay')).visibility === 'hidden' && getComputedStyle(document.getElementById('menuOverlay')).visibility === 'hidden')).toBe(true);
const inArchive = (page) => expect.poll(() => page.evaluate(() => screen === 'archive' && !document.querySelector('#svgWrap > *'))).toBe(true);
const canvasBox = (page) => page.evaluate(() => { const b = document.querySelector('#pnb-svg .sheet').getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); });

test('home > archive > painting > back > another painting > back: one document, no blank frame, same canvas size, scroll kept', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 420 }); // so low that two pictures already scroll
  const { loads, requests } = await start(page, { adConsent: 'accepted' });
  await page.locator('#menuArchiveBtn').click();
  await expect(page.locator('#archiveGrid .menuHistoryItem')).toHaveCount(2);
  await expect(page.locator('#archiveGrid .ph')).toHaveCount(0);
  await page.locator('#archiveOverlay').evaluate((el) => { el.scrollTop = 60; });
  await page.evaluate(watch);
  const before = requests.length;

  const sizes = [];
  for (const nth of [0, 1]) {
    await page.locator('#archiveGrid .menuHistoryItem').nth(nth).evaluate((el) => el.click());
    await inStudio(page);
    sizes.push(await canvasBox(page));
    await page.waitForTimeout(700);
    sizes.push(await canvasBox(page));
    await page.locator('#homeBtn').click();
    await inArchive(page);
    expect(await page.locator('#archiveOverlay').evaluate((el) => el.scrollTop)).toBe(60);
  }

  const frames = await page.evaluate(() => window.__frames);
  expect(loads).toHaveLength(1);
  expect(frames.length).toBeGreaterThan(60);
  expect(frames.filter((f) => f.splash)).toHaveLength(0);
  // Never an empty wall: whenever no screen covers the studio, or one is fading over it, the canvas is there.
  expect(frames.filter((f) => (!f.covered || f.fading) && !f.canvas)).toHaveLength(0);
  expect(frames.some((f) => f.fading)).toBe(true);
  // One size from the first frame that can be seen to the last.
  expect([...new Set(sizes)]).toHaveLength(1);
  expect([...new Set(frames.filter((f) => !f.covered || f.fading).map((f) => f.canvas))]).toEqual([sizes[0]]);
  // Returning shows no placeholders, and the ad's space never changes.
  expect(frames.filter((f) => f.waiting)).toHaveLength(0);
  expect([...new Set(frames.map((f) => f.foot))]).toHaveLength(1);
  // The list and the small pictures are not fetched again; nothing was, as both drawings were already read.
  expect(requests.slice(before).filter((r) => /rest\/v1|thumbnail/.test(r.url))).toHaveLength(0);
});

test('the banner is asked for once, whatever the number of moves, and its space is there from the start', async ({ page }) => {
  await setUp(page, { lang: 'en', adConsent: 'accepted' });
  await page.goto('/index.html', { waitUntil: 'commit' });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--banner-h'))).toBe('90px');
  await expect.poll(() => page.evaluate(() => window.__adCalls.filter((c) => c === 'showBanner').length)).toBe(1);
  for (let i = 0; i < 3; i++) {
    await page.locator('#menuTodayCard').click();
    await inStudio(page);
    await page.locator('#homeBtn').click();
    await expect.poll(() => page.evaluate(() => screen)).toBe('home');
  }
  const calls = await page.evaluate(() => window.__adCalls);
  expect(calls.filter((c) => c === 'showBanner')).toHaveLength(1);
  expect(calls).not.toContain('hideBanner');
  expect(calls).not.toContain('removeBanner');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--banner-h'))).toBe('90px');
});

test('back leads to where the painting was opened from, with the filter kept', async ({ page }) => {
  await start(page, {}, { pnb_progress_v1: JSON.stringify({ [PUZZLES[0]]: { painted: [0, 1], completed: false } }) });
  await page.locator('#menuArchiveBtn').click();
  await page.locator('[data-filter=started]').click();
  await expect(page.locator('#archiveGrid .menuHistoryItem')).toHaveCount(1);
  await page.locator('#archiveGrid .menuHistoryItem').click();
  await inStudio(page);
  await page.locator('#homeBtn').click();
  await inArchive(page);
  await expect(page.locator('[data-filter=started]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#archiveGrid .menuHistoryItem')).toHaveCount(1);
  await page.locator('#archiveCloseBtn').click();
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
  await page.locator('#homeBtn').click();
  await expect.poll(() => page.evaluate(() => screen)).toBe('home');
});

test('taps during a fade: the newest one wins', async ({ page }) => {
  await start(page);
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
  for (const pause of [0, 40, 120, 190]) {
    await page.evaluate(async (ms) => { document.getElementById('homeBtn').click(); await new Promise((r) => setTimeout(r, ms)); document.getElementById('menuTodayCard').click(); }, pause);
    await page.waitForTimeout(900);
    await inStudio(page);
    await expect(page.locator('#pnb-svg.show')).toBeVisible();
  }
  // Two paintings tapped in a row: only the last opens.
  await page.locator('#homeBtn').click();
  await expect.poll(() => page.evaluate(() => screen)).toBe('home');
  await page.evaluate(() => { const cards = document.querySelectorAll('#menuHistoryStrip .menuHistoryItem'); cards[0].click(); cards[1].click(); });
  await inStudio(page);
  await page.waitForTimeout(500);
  await expect(page.locator('#pnb-svg')).toHaveCount(1);
  expect(await page.evaluate(() => visit.puzzleId)).toBe(PUZZLES[0]);
});

test('one loader, only after 300 ms of waiting, over the old screen', async ({ page }) => {
  const state = {};
  await start(page, state);
  await page.evaluate(() => svgTexts.clear());
  let release;
  await page.route('**/puzzle.svg', async (route) => { await new Promise((r) => { release = r; }); await route.fallback(); });
  await page.evaluate(watch);
  await page.evaluate(() => { document.getElementById('menuTodayCard').addEventListener('click', () => { window.__tapped = performance.now(); }, true); });
  await page.locator('#menuTodayCard').click();
  await expect(page.locator('#busy')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__frames.some((f) => f.loader))).toBe(true);
  expect(await page.evaluate(() => window.__frames.find((f) => f.loader).at - window.__tapped)).toBeGreaterThanOrEqual(295);
  await expect(page.locator('#menuOverlay')).toBeVisible();
  release();
  await inStudio(page);
  await expect(page.locator('#busy')).toBeHidden();
  expect((await page.evaluate(() => window.__frames)).filter((f) => !f.covered && !f.canvas)).toHaveLength(0);
});

test('a painting that cannot be fetched leaves the old screen in place, and Try again opens it', async ({ page }) => {
  const state = { lang: 'en' };
  await setUp(page, state);
  await page.goto('/index.html');
  await expect(page.locator('#splashOverlay')).toBeHidden();
  await page.evaluate(async () => { svgTexts.clear(); for (const k of await caches.keys()) await caches.delete(k); for (const k of Object.keys(localStorage)) if (k.startsWith('pnb_cache_svg')) localStorage.removeItem(k); });
  state.offline = true;
  await page.locator('#menuTodayCard').click();
  await expect(page.locator('#offlineOverlay')).toBeVisible();
  await page.locator('#offlineCloseBtn').click();
  await expect(page.locator('#menuTodayCard')).toBeVisible();
  await page.locator('#menuTodayCard').click();
  await expect(page.locator('#offlineOverlay')).toBeVisible();
  state.offline = false;
  await page.locator('#offlineTryAgainBtn').click();
  await inStudio(page);
  await expect(page.locator('#offlineOverlay')).toBeHidden();
});

test('leaving a finished painting leaves nothing behind for the next one', async ({ page }) => {
  await start(page);
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
  await paintEverything(page);
  await expect(page.locator('#svgWrap')).toHaveClass(/revealed/, { timeout: 15_000 });
  await page.locator('#homeBtn').click(); // in the middle of the unveiling
  await expect(page.locator('#menuTodayPlaque')).toContainText('Current Fixture');
  await expect(page.locator('#menuTodayAction')).toHaveText('View the painting');
  await page.locator('#menuHistoryStrip .menuHistoryItem').first().click();
  await inStudio(page);
  await page.waitForTimeout(3000);
  await expect(page.locator('#svgWrap')).toHaveClass('svgWrap');
  await expect(page.locator('.palette')).toBeVisible();
  expect(await page.evaluate(() => document.querySelectorAll('#pnb-svg path[data-painted="1"]').length)).toBe(0);
});

test('regions painted on screen but missing from storage are saved before leaving', async ({ page }) => {
  await start(page);
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
  await page.locator('#cheatBtn').click();
  const saved = (id) => page.evaluate((k) => JSON.parse(localStorage.getItem('pnb_progress_v1'))[k].painted.length, id);
  const all = await saved(PUZZLES[2]);
  await page.evaluate((k) => localStorage.setItem('pnb_progress_v1', JSON.stringify({ [k]: { painted: [0], completed: false } })), PUZZLES[2]);
  await page.locator('#homeBtn').click();
  await expect.poll(() => page.evaluate(() => screen)).toBe('home');
  expect(await saved(PUZZLES[2])).toBe(all);
});

test('listeners, timers and elements do not pile up over 20 round trips', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    // Counts what is attached to things that outlive a painting, and timers that are still to fire.
    const live = window.__live = { listeners: 0, timers: new Set() };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, fn, options) {
      const lasting = this === window || this === document || (this.isConnected && this.closest && !this.closest('#svgWrap') && !this.matches('.swatch'));
      const once = options && options.once, signal = options && options.signal;
      if (lasting && !once) { live.listeners += 1; if (signal) add.call(signal, 'abort', () => { live.listeners -= 1; }, { once: true }); }
      return add.call(this, type, fn, options);
    };
    const set = window.setTimeout, clear = window.clearTimeout;
    window.setTimeout = (fn, ms, ...rest) => { const id = set(() => { live.timers.delete(id); fn(...rest); }, ms); live.timers.add(id); return id; };
    window.clearTimeout = (id) => { live.timers.delete(id); clear(id); };
  });
  const { loads } = await start(page);
  const trip = async () => {
    await page.locator('#menuTodayCard').click();
    await inStudio(page);
    await page.locator('#homeBtn').click();
    await expect.poll(() => page.evaluate(() => screen === 'home' && !document.querySelector('#svgWrap > *'))).toBe(true);
  };
  const count = async () => { await page.waitForTimeout(1500); return page.evaluate(() => ({ listeners: window.__live.listeners, timers: window.__live.timers.size, elements: document.querySelectorAll('*').length })); };
  await trip();
  const first = await count();
  for (let i = 0; i < 20; i++) await trip();
  expect(await count()).toEqual(first);
  expect(loads).toHaveLength(1);
});

test('home does not change layout after it is first seen', async ({ page }) => {
  // SMK answers slowly and with a much longer title than our own.
  await setUp(page, { lang: 'da' });
  await page.route('https://api.smk.dk/**', async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [{ titles: [{ title: 'En meget lang dansk titel, der fylder flere linjer på det lille skilt under billedet' }], production_date: [{ period: '1850' }] }] }) });
  });
  await page.addInitScript((id) => {
    sessionStorage.setItem('pnb_booted', '1');
    localStorage.setItem('pnb_progress_v1', JSON.stringify({ [id]: { painted: [], completed: true } }));
    window.__spots = new Set();
    const look = () => {
      const splash = document.getElementById('splashOverlay');
      if (splash && splash.classList.contains('hide')) window.__spots.add(['#menuTodayThumb .frame', '#menuTodayAction', '#menuHistoryStrip', '#menuArchiveBtn'].map((sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); }).join(' | '));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, PUZZLES[1]);
  await page.goto('/index.html');
  await expect(page.locator('#splashOverlay')).toBeHidden();
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => [...window.__spots])).toHaveLength(1);
});

test('reduced motion: the screens change without a fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  await page.evaluate(watch);
  await page.locator('#menuArchiveBtn').click();
  await expect(page.locator('#archiveOverlay')).toBeVisible();
  await page.locator('#archiveGrid .menuHistoryItem').first().click();
  await inStudio(page);
  expect((await page.evaluate(() => window.__frames)).filter((f) => f.fading)).toHaveLength(0);
});
