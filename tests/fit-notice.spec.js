// The note that the picture doesn't fit: only when true, closable, gone after 6 seconds, once per launch.
const { test, expect } = require('@playwright/test');
const { setUp } = require('./helpers');

const NOTICE = '#fitWarning';
const inStudio = (page) => expect.poll(() => page.evaluate(() => screen === 'painting' && !!document.querySelector('#pnb-svg.show') && getComputedStyle(document.getElementById('menuOverlay')).visibility === 'hidden')).toBe(true);

async function open(page, { tooBig } = {}) {
  await setUp(page, { lang: 'da', adConsent: 'accepted' });
  await page.addInitScript(() => {
    localStorage.setItem('pnb_zoom_hint_seen', '1');
    // Counts every time the note is shown, however briefly.
    addEventListener('DOMContentLoaded', () => {
      window.__shown = 0;
      let on = false;
      new MutationObserver(() => { const now = document.getElementById('fitWarning').classList.contains('show'); if (now && !on) { window.__shown += 1; window.__shownAt = performance.now(); } if (!now && on) window.__goneAt = performance.now(); on = now; }).observe(document.getElementById('fitWarning'), { attributes: true });
    });
  });
  await page.goto('/index.html');
  await expect(page.locator('#splashOverlay')).toBeHidden();
  // Stands in for a window too small for the picture: the drawing is made taller than its room.
  if (tooBig) await page.addStyleTag({ content: '#pnb-svg { height: 150% !important; align-self: start; }' });
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
}

async function reopen(page) {
  await page.locator('#homeBtn').click();
  await expect.poll(() => page.evaluate(() => screen === 'home' && !visit)).toBe(true);
  await page.locator('#menuTodayCard').click();
  await inStudio(page);
}

test('a picture that fits never shows the note: at first, zoomed in, or after turning the iPad', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(1200);
  for (let i = 0; i < 3; i++) await page.locator('#zoomInBtn').click();
  for (const size of [{ width: 1194, height: 834 }, { width: 834, height: 1194 }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => { document.getElementById('zoomResetBtn').click(); return pictureFits(document.getElementById('pnb-svg')); })).toBe(true);
    await page.locator('#zoomInBtn').click();
  }
  expect(await page.evaluate(() => window.__shown)).toBe(0);
});

test('close button: 44 px, labelled "Luk", and the note stays away until the app restarts', async ({ page }) => {
  await open(page, { tooBig: true });
  await expect(page.locator(NOTICE)).toBeVisible();
  await expect(page.locator(NOTICE)).toContainText('Billedet passer ikke helt på skærmen');
  const close = page.getByRole('button', { name: 'Luk', exact: true });
  const box = await close.boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(page.locator(NOTICE)).toBeHidden();
  await page.setViewportSize({ width: 1194, height: 834 });
  await page.waitForTimeout(600);
  await reopen(page);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__shown)).toBe(1);
  await page.locator('#homeBtn').click();
  await expect.poll(() => page.evaluate(() => screen === 'home' && !visit)).toBe(true);
  await page.reload(); // a new launch
  await expect(page.locator('#splashOverlay')).toBeHidden();
  await page.addStyleTag({ content: '#pnb-svg { height: 150% !important; align-self: start; }' });
  await page.locator('#menuTodayCard').click();
  await expect(page.locator(NOTICE)).toBeVisible();
});

test('it fades by itself after 6 seconds, and does not come back', async ({ page }) => {
  await open(page, { tooBig: true });
  await expect(page.locator(NOTICE)).toBeVisible();
  await expect(page.locator(NOTICE)).toBeHidden({ timeout: 9000 });
  const lasted = await page.evaluate(() => window.__goneAt - window.__shownAt);
  expect(lasted).toBeGreaterThan(5900);
  expect(lasted).toBeLessThan(7000);
  await reopen(page);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__shown)).toBe(1);
});

test('it does not block the painting under it', async ({ page }) => {
  await open(page, { tooBig: true });
  await expect(page.locator(NOTICE)).toBeVisible();
  await page.evaluate(() => { for (let i = 0; i < 3; i++) document.getElementById('zoomInBtn').click(); });
  // A spot under the text (not the button) where a region lies, and that region's colour.
  const spot = await page.evaluate(() => {
    const text = document.querySelector('#fitWarning span').getBoundingClientRect();
    for (let y = text.top + 2; y < text.bottom; y += 4) for (let x = text.left + 2; x < text.right; x += 6) {
      const path = document.elementsFromPoint(x, y).find((el) => el.tagName === 'path');
      if (path && path.dataset.colorNum !== '-1') return { x, y, num: path.dataset.colorNum, index: path.dataset.pnbIndex };
    }
    return null;
  });
  expect(spot).not.toBeNull();
  await page.locator(`.swatch[data-num="${spot.num}"]`).evaluate((el) => el.click());
  await page.mouse.click(spot.x, spot.y);
  await expect(page.locator(`#pnb-svg path[data-pnb-index="${spot.index}"]`)).toHaveAttribute('data-painted', '1');
  await expect(page.locator(NOTICE)).toBeVisible();
});
