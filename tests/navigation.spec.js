// Moving between home, archive and paintings: one document, no blank frame, nothing that jumps.
const { test, expect } = require('@playwright/test');
const { setUp, paintEverything, PUZZLES } = require('./helpers');

const quiet = { pnb_swatch_hint_seen: '1', pnb_zoom_hint_seen: '1', pnb_booted: '1' };

// Notes on every animation frame what the user can see, so a blank or wrong moment can't hide between checks.
function watch() {
  window.__loadedAt = performance.timeOrigin;
  window.__frames = [];
  // Every cross-fade started: a slow machine may not draw a single frame of one.
  window.__fades = [];
  const { animate } = Element.prototype;
  Element.prototype.animate = function (...a) { window.__fades.push({ id: this.id, ms: a[1].duration }); return animate.apply(this, a); };
  // The loader going on and off, to the millisecond: a slow machine draws too few frames to time it by.
  window.__busy = [];
  const busy = document.getElementById('busy');
  if (busy) new MutationObserver(() => { const on = busy.classList.contains('show'); if (on !== !!(window.__busy[window.__busy.length - 1] || {}).on) window.__busy.push({ on, at: performance.now() }); }).observe(busy, { attributes: true, attributeFilter: ['class'] });
  const visible = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).display !== 'none'; };
  const look = () => {
    const covered = visible('#menuOverlay') || visible('#archiveOverlay') || visible('#aboutOverlay');
    const sheet = document.querySelector('#pnb-svg .sheet');
    const box = sheet && sheet.getBoundingClientRect();
    const fading = [...document.querySelectorAll('.menuOverlay, .archiveOverlay')].some((el) => getComputedStyle(el).opacity !== '1');
    window.__frames.push({
      at: performance.now(),
      splash: visible('#splashOverlay'), covered, fading, loader: visible('#busy') && Number(getComputedStyle(document.querySelector('#busy')).opacity),
      spot: (() => { const b = document.querySelector('#busy').getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); })(),
      busyOn: document.querySelector('#busy').classList.contains('show'), spoken: document.querySelector('#busySpoken').textContent,
      home: document.querySelector('#menuOverlay').classList.contains('show'), studio: screen === 'painting',
      canvas: box ? [box.x, box.y, box.width, box.height].map(Math.round).join() : null,
      foot: getComputedStyle(document.querySelector('.canvas')).paddingBottom,
      screens: ['#menuOverlay', '#archiveOverlay'].filter(visible).length,
      waiting: [...document.querySelectorAll('.card .ph')].filter((el) => { const b = el.getBoundingClientRect(); return visible(`#${el.closest('.menuOverlay, .archiveOverlay').id}`) && b.top < innerHeight && b.bottom > 0; }).length,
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
  // One short cross-fade for each of the four moves.
  expect(await page.evaluate(() => window.__fades)).toEqual(Array(4).fill({ id: 'archiveOverlay', ms: 200 }));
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

// Clicks and remembers when, so that frames can be timed from the tap.
const tap = (page, sel, nth = 0) => page.evaluate(([s, n]) => { const el = document.querySelectorAll(s)[n]; window.__tapped = performance.now(); el.click(); }, [sel, nth]);
// What the watcher saw from the tap on, with the time counted from it.
const sinceTap = (page) => page.evaluate(() => window.__frames.filter((f) => f.at >= window.__tapped).map((f) => ({ ...f, at: f.at - window.__tapped })));
// The stretches in which the loader was up since the tap.
const showings = (page) => page.evaluate(() => window.__busy.flatMap((b, i) => (b.on && b.at >= window.__tapped ? [{ from: b.at - window.__tapped, to: ((window.__busy[i + 1] || {}).at || Infinity) - window.__tapped }] : [])));

// Holds back matching requests until the returned function is called; later ones then pass too.
async function hold(page, pattern) {
  let open;
  const gate = new Promise((r) => { open = r; });
  await page.route(pattern, async (route) => { await gate; await route.fallback(); });
  return open;
}

test('opening a painting: the loader is up within 100 ms, for at least 400 ms, and leaves with the cross-fade', async ({ page }) => {
  await start(page, { adConsent: 'accepted' });
  await page.evaluate(watch);
  for (const round of ['new', 'loaded', 'loaded again']) {
    // On in the tap itself, with a fade in of 50 ms and a fade out as long as the cross-fade.
    const fade = await page.evaluate(() => {
      const el = document.getElementById('busy'), ms = () => parseFloat(getComputedStyle(el).transitionDuration) * 1000;
      const out = ms();
      window.__tapped = performance.now();
      document.getElementById('menuTodayCard').click();
      return { on: el.classList.contains('show'), in: ms(), out };
    });
    expect(fade, round).toEqual({ on: true, in: 50, out: 200 });
    await inStudio(page);
    await page.waitForTimeout(400);
    const frames = await sinceTap(page);
    const up = await showings(page);
    expect(up, round).toHaveLength(1);
    // In view for at least 400 ms: 380 in full, then the fade of 200.
    expect(up[0].to, round).toBeGreaterThanOrEqual(379);
    // Seen within 100 ms (the last tenth of the fade falls between two frames), if this machine draws often enough to tell.
    const early = [0, ...frames.map((f) => f.at).filter((at) => at < 110)];
    const keepsUp = early[early.length - 1] >= 75 && early.every((at, i) => !i || at - early[i - 1] <= 40);
    if (keepsUp) expect(frames.find((f) => f.loader >= 0.9).at, round).toBeLessThanOrEqual(100);
    test.info().annotations.push({ type: 'loader', description: `${round}: ${keepsUp ? 'timed' : 'machine too slow to time it'}` });
    // While it is up the old screen stays, whole; it leaves as the painting comes.
    expect(frames.filter((f) => f.busyOn && (!f.home || f.studio)), round).toHaveLength(0);
    expect(frames.filter((f) => !f.busyOn && f.loader > 0 && !f.studio && !f.home), round).toHaveLength(0);
    expect(frames.filter((f) => !f.covered && !f.canvas), round).toHaveLength(0);
    expect(new Set(frames.filter((f) => f.loader).map((f) => f.spot)).size, round).toBe(1);
    // Said once.
    expect(frames.filter((f, i) => f.spoken && f.spoken !== (frames[i - 1] || {}).spoken).map((f) => f.spoken), round).toEqual(['Loading the painting …']);
    await page.locator('#homeBtn').click();
    await expect.poll(() => page.evaluate(() => screen === 'home' && !document.querySelector('#svgWrap > *'))).toBe(true);
  }
  // Clear of the ad.
  expect(await page.evaluate(() => document.getElementById('busy').getBoundingClientRect().bottom < innerHeight - 90)).toBe(true);
});

test('whatever is tapped looks pressed within 100 ms, until its screen has opened', async ({ page }) => {
  await start(page);
  const took = [];
  const check = async (sel, done) => {
    took.push(await page.evaluate(async (s) => {
      // How the button looks: its own colours and the size of its frame.
      const el = document.querySelector(s), frame = el.querySelector('.frame');
      const look = () => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.color, frame && Math.round(frame.getBoundingClientRect().width)].join(); };
      const before = look(), part = frame || el;
      part.style.transition = 'none'; el.classList.add('pressed');
      const different = look() !== before;
      el.classList.remove('pressed'); void part.offsetWidth; part.style.transition = '';
      if (!different) return `${s}: looks the same`;
      const t0 = performance.now();
      el.click();
      if (!el.classList.contains('pressed')) return `${s}: not pressed at once`;
      while (look() === before) {
        await new Promise((r) => requestAnimationFrame(r));
        if (!el.classList.contains('pressed')) return Infinity; // open before this machine drew a frame
      }
      return performance.now() - t0;
    }, sel));
    expect(took[took.length - 1]).toEqual(expect.any(Number));
    await expect.poll(() => page.evaluate(() => screen)).toBe(done);
    await expect(page.locator('.pressed')).toHaveCount(0);
  };
  await check('#aboutBtn', 'about');
  await check('#aboutCloseBtn', 'home');
  await check('#menuArchiveBtn', 'archive');
  await check('#archiveGrid .menuHistoryItem', 'painting');
  await check('#homeBtn', 'archive');
  await check('#archiveCloseBtn', 'home');
  await check('#menuTodayCard', 'painting');
  await check('#homeBtn', 'home');
  await check('#menuHistoryStrip .menuHistoryItem', 'painting');
  expect(Math.min(...took)).toBeLessThanOrEqual(100); // the quickest of nine: the test machine may be busy
  const slowest = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#menuTodayCard, .menuHistoryItem, #menuArchiveBtn, #homeBtn, #archiveCloseBtn')].flatMap((el) => { el.classList.add('pressed'); const s = [el.querySelector('.frame') || el].flatMap((x) => getComputedStyle(x).transitionDuration.split(',').map(parseFloat)); el.classList.remove('pressed'); return s; })));
  expect(slowest).toBeLessThanOrEqual(0.05);
});

test('slow network: one steady loader over the old screen until the painting is there', async ({ page }) => {
  await start(page);
  await page.evaluate(() => svgTexts.clear());
  const release = await hold(page, '**/puzzle.svg');
  await page.evaluate(watch);
  await tap(page, '#menuTodayCard');
  await page.waitForTimeout(1500);
  await expect(page.locator('#busy')).toBeVisible();
  await expect(page.locator('#menuOverlay')).toBeVisible();
  release();
  await inStudio(page);
  await expect(page.locator('#busy')).toBeHidden();
  const frames = await sinceTap(page);
  expect(await showings(page)).toHaveLength(1);
  expect(frames.filter((f) => !f.covered && !f.canvas)).toHaveLength(0);
});

test('the archive, "Om" and back show the loader only after 300 ms of waiting', async ({ page }) => {
  await start(page);
  await page.evaluate(watch);
  for (const [sel, to] of [['#aboutBtn', 'about'], ['#aboutCloseBtn', 'home'], ['#menuArchiveBtn', 'archive'], ['#archiveCloseBtn', 'home']]) {
    await tap(page, sel);
    await expect.poll(() => page.evaluate(() => screen)).toBe(to);
    await page.waitForTimeout(500);
    // Nothing, unless this machine really needed more than 300 ms.
    expect((await showings(page)).filter((up) => up.from < 299), sel).toHaveLength(0);
  }
  // The list has to be fetched again, slowly.
  const release = await hold(page, '**/rest/v1/rotation_schedule**');
  await page.evaluate(() => { homeData = null; });
  await tap(page, '#menuArchiveBtn');
  await expect(page.locator('#busy')).toBeVisible();
  release();
  await expect.poll(() => page.evaluate(() => screen)).toBe('archive');
  await page.waitForTimeout(300);
  const up = await showings(page);
  expect(up).toHaveLength(1);
  expect(up[0].from).toBeGreaterThanOrEqual(299);
  expect(up[0].to - up[0].from).toBeGreaterThanOrEqual(370); // 380, less what it takes to notice
});

test('a quick second tap: the newest painting opens, and the loader neither restarts nor flickers', async ({ page }) => {
  await start(page);
  await page.evaluate(watch);
  for (const pause of [0, 60, 250]) {
    const pressed = await page.evaluate(async (ms) => {
      const cards = document.querySelectorAll('#menuHistoryStrip .menuHistoryItem');
      window.__tapped = performance.now();
      cards[1].click(); await new Promise((r) => setTimeout(r, ms)); cards[0].click();
      return [...cards].map((c) => c.classList.contains('pressed')).slice(0, 2);
    }, pause);
    expect(pressed).toEqual([true, false]);
    await inStudio(page);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => visit.puzzleId), `${pause} ms`).toBe(PUZZLES[1]);
    const frames = await sinceTap(page);
    expect(await showings(page), `${pause} ms`).toHaveLength(1);
    const full = frames.findIndex((f) => f.loader === 1);
    expect(frames.slice(full).filter((f) => f.busyOn && f.loader !== 1), `${pause} ms`).toHaveLength(0);
    await page.locator('#homeBtn').click();
    await expect.poll(() => page.evaluate(() => screen === 'home' && !document.querySelector('#svgWrap > *'))).toBe(true);
  }
  // A painting, another one, and the first again: it opens.
  await page.evaluate(() => { const c = document.querySelectorAll('#menuHistoryStrip .menuHistoryItem'); c[0].click(); document.getElementById('menuArchiveBtn').click(); c[0].click(); });
  await inStudio(page);
  expect(await page.evaluate(() => visit.puzzleId)).toBe(PUZZLES[1]);
});

test('a painting that cannot be fetched leaves the old screen in place, and Try again opens it', async ({ page }) => {
  const state = { lang: 'en' };
  await setUp(page, state);
  await page.goto('/index.html');
  await expect(page.locator('#splashOverlay')).toBeHidden();
  await page.evaluate(async () => { svgTexts.clear(); for (const k of await caches.keys()) await caches.delete(k); for (const k of Object.keys(localStorage)) if (k.startsWith('pnb_cache_svg')) localStorage.removeItem(k); });
  state.offline = true;
  await page.evaluate(watch);
  await tap(page, '#menuTodayCard');
  await expect(page.locator('#offlineOverlay')).toBeVisible();
  await expect(page.locator('#busy')).toBeHidden();
  await expect(page.locator('.pressed')).toHaveCount(0);
  const up = await showings(page);
  expect(up).toHaveLength(1);
  expect(up[0].to).toBeGreaterThanOrEqual(379);
  await page.locator('#offlineCloseBtn').click();
  await expect(page.locator('#menuTodayCard')).toBeVisible();
  await page.locator('#menuTodayCard').click();
  await expect(page.locator('#offlineOverlay')).toBeVisible();
  state.offline = false;
  await tap(page, '#offlineTryAgainBtn');
  await inStudio(page);
  expect(await showings(page)).toHaveLength(1);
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

test('reduced motion: no fades, still dots, and nothing moves or scales', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  await page.evaluate(watch);
  await page.locator('#menuArchiveBtn').click();
  await expect(page.locator('#archiveOverlay')).toBeVisible();
  // Looked at in the page for as long as the button is pressed: a check from outside can come too late.
  const seen = await page.evaluate(async () => {
    const card = document.querySelector('#archiveGrid .menuHistoryItem'), el = card.querySelector('.frame');
    const look = () => { const b = el.getBoundingClientRect(); return { spot: [b.x, b.y, b.width, b.height].join(), opacity: getComputedStyle(el).opacity }; };
    const before = look(), during = [];
    card.click();
    const moving = document.getElementById('busy').getAnimations({ subtree: true }).length;
    while (card.classList.contains('pressed') && during.length < 1000) { during.push(look()); await new Promise((r) => requestAnimationFrame(r)); }
    return { before, during, moving };
  });
  expect(seen.during.filter((d) => d.spot !== seen.before.spot)).toHaveLength(0);
  expect(seen.during.some((d) => d.opacity !== seen.before.opacity)).toBe(true);
  expect(seen.moving).toBe(0);
  await inStudio(page);
  const frames = await page.evaluate(() => window.__frames);
  expect(frames.filter((f) => f.fading)).toHaveLength(0);
  expect(frames.some((f) => f.loader === 1)).toBe(true);
  expect(frames.filter((f) => f.loader && f.loader !== 1)).toHaveLength(0);
});

test('small pictures are drawn a few shapes at a time, so a tap is never kept waiting', async ({ page }) => {
  await start(page);
  // WebKit saves drawing up until pixels are read. Counts how much is saved up at most.
  const most = await page.evaluate(async () => {
    const proto = CanvasRenderingContext2D.prototype, { fill, getImageData } = proto;
    let saved = 0, max = 0;
    proto.fill = function (...a) { saved += 1; max = Math.max(max, saved); return fill.apply(this, a); };
    proto.getImageData = function (...a) { saved = 0; return getImageData.apply(this, a); };
    const regions = Array.from({ length: 100 }, (_, i) => ({ d: `M${i % 10} ${Math.floor(i / 10)}h1v1h-1z`, rgb: i % 2 ? [20, 20, 20] : [220, 220, 220] }));
    await PnbThumbs.get({ id: 'many', painted: [0, 1, 2], longSide: 200, paper: '#fff', line: '#000' }, async () => ({ regions, palette: [{ rgb: [20, 20, 20] }, { rgb: [220, 220, 220] }], width: 10, height: 10 }));
    Object.assign(proto, { fill, getImageData });
    return max;
  });
  expect(most).toBeGreaterThan(0);
  expect(most).toBeLessThanOrEqual(10);
});

test('a finger on the screen pauses the drawing of small pictures, and lifting it lets it go on', async ({ page }) => {
  await start(page);
  await page.evaluate(() => { window.__held = []; const { hold } = PnbThumbs; PnbThumbs.hold = (on) => { window.__held.push(on); hold(on); }; });
  await page.mouse.move(5, 5);
  await page.mouse.down();
  expect(await page.evaluate(() => window.__held)).toEqual([true]);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__held)).toEqual([true, false]);
  // Opening a painting: held until it has opened, then let go.
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
  await expect.poll(() => page.evaluate(() => window.__held[window.__held.length - 1])).toBe(false);
});
