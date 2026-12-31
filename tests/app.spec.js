const { test, expect } = require('@playwright/test');
const { setUp, paintEverything, PUZZLES, PRIVACY_URL } = require('./helpers');

const painted = (page) => page.locator('#svgWrap svg path[data-painted="1"]').count();

test.describe('menu', () => {
  test('shows the active painting, history and a privacy policy link that is always one tap away', async ({ page }) => {
    const { requests } = await setUp(page, { lang: 'en' });
    await page.goto('/index.html');
    await expect(page.locator('#menuOverlay')).toHaveClass(/show/);
    await expect(page.locator('#menuTodayStatus')).toHaveText('Not started');
    await expect(page.locator('#menuHistoryStrip .menuHistoryItem')).toHaveCount(2);
    await expect(page.locator('#aboutBtn')).toBeVisible();
    await page.locator('#aboutBtn').click();
    const policy = page.locator('#privacyPolicyBtn');
    await expect(policy).toBeVisible();
    await expect(policy).toHaveText('Privacy policy');
    await page.context().route('https://example.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>policy</h1>' }));
    const popupPromise = page.waitForEvent('popup');
    await policy.click();
    const popup = await popupPromise;
    await popup.waitForLoadState();
    expect(popup.url()).toBe(PRIVACY_URL);
    // Publishable key goes only in the apikey header (no Bearer).
    const rest = requests.find((r) => r.url.includes('/rest/v1/'));
    expect(rest.headers.apikey).toBe('sb_publishable_test');
    expect(rest.headers.authorization).toBeUndefined();
    expect(requests.every((r) => r.method === 'GET')).toBe(true);
  });

  test('follows the device language: Danish for da, English otherwise', async ({ browser }) => {
    for (const [locale, text] of [['da-DK', 'Ikke startet'], ['de-DE', 'Not started'], ['en-GB', 'Not started']]) {
      const context = await browser.newContext({ locale });
      const page = await context.newPage();
      await setUp(page);
      await page.goto('/index.html');
      await expect(page.locator('#menuTodayStatus')).toHaveText(text);
      await context.close();
    }
  });
});

test('titles use the bundled Josefin Sans, also for Danish letters; the rest is DM Sans', async ({ page }) => {
  const fonts = [];
  page.on('request', (r) => { if (/\.woff2/.test(r.url())) fonts.push(r.url()); });
  await setUp(page, { lang: 'da' });
  await page.goto('/index.html');
  await expect(page.locator('#menuTodayStatus')).toHaveText('Ikke startet');
  const family = (sel) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/"/g, ''));
  for (const sel of ['.menuTitle', '.wordmark', '#archiveOverlay h1', '#puzzleTitle']) expect(await family(sel)).toBe('Josefin Sans');
  for (const sel of ['#menuTodayPlaque', '#menuArchiveBtn', '.swatches', '#topbarPercent']) expect(await family(sel)).toBe('DM Sans');
  // A letter the font lacks would have the fallback's width.
  const own = await page.evaluate(async () => {
    await document.fonts.load('500 40px "Josefin Sans"', 'æøåÆØÅ');
    const ctx = document.createElement('canvas').getContext('2d');
    const width = (font, ch) => { ctx.font = `500 40px ${font}`; return ctx.measureText(ch).width; };
    return [...'æøåÆØÅ'].filter((ch) => width('"Josefin Sans", monospace', ch) !== width('monospace', ch)).join('');
  });
  expect(own).toBe('æøåÆØÅ');
  expect(fonts.every((url) => url.startsWith('http://127.0.0.1'))).toBe(true);
});

test('painting: tapping a region with the right color paints it', async ({ page }) => {
  await setUp(page, { lang: 'en' });
  await page.goto('/index.html');
  await page.locator('#menuTodayCard').click();
  await expect(page).toHaveURL(/#puzzle=today/);
  await expect(page.locator('#svgWrap svg path').first()).toBeAttached();
  expect(await painted(page)).toBe(0);
  await page.locator('#cheatBtn').click();
  expect(await painted(page)).toBeGreaterThan(0);
});

test('completion shows the reveal of the original painting', async ({ page }) => {
  await setUp(page, { lang: 'en' });
  await page.goto('/index.html#puzzle=today');
  await expect(page.locator('#svgWrap svg path').first()).toBeAttached();
  await paintEverything(page);
  await expect(page.locator('#svgWrap')).toHaveClass(/revealed/, { timeout: 15_000 });
  await expect(page.getByText('Current Fixture').first()).toBeVisible({ timeout: 15_000 });
});

test('progress is saved and restored after going back to the menu', async ({ page }) => {
  await setUp(page, { lang: 'en' });
  await page.goto('/index.html#puzzle=today');
  await expect(page.locator('#svgWrap svg path').first()).toBeAttached();
  await page.locator('#cheatBtn').click();
  const before = await painted(page);
  expect(before).toBeGreaterThan(0);
  await page.locator('#homeBtn').click();
  await expect(page.locator('#menuTodayStatus')).toHaveText(/^([1-9]|[1-9]\d)% painted$/);
  await page.locator('#menuTodayCard').click();
  await expect.poll(() => painted(page)).toBe(before);
});

test('archive lists past paintings and opens one', async ({ page }) => {
  await setUp(page, { lang: 'en' });
  await page.goto('/index.html');
  await page.locator('#menuArchiveBtn').click();
  await expect(page.locator('#archiveOverlay')).toHaveClass(/show/);
  const items = page.locator('#archiveGrid .menuHistoryItem');
  await expect(items).toHaveCount(2);
  await items.first().click();
  await expect(page).toHaveURL(new RegExp(`#puzzle=(${PUZZLES[0]}|${PUZZLES[1]})`));
  await expect(page.locator('#svgWrap svg path').first()).toBeAttached();
});

test('unfinished paintings give nothing away; finished ones show their title', async ({ page }) => {
  await setUp(page, { lang: 'en' });
  await page.goto('/index.html');
  await page.locator('#menuArchiveBtn').click();
  await expect(page.locator('#archiveGrid .menuHistoryItem')).toHaveCount(2);
  const words = () => page.evaluate(() => [document.title, document.body.textContent, ...[...document.querySelectorAll('*')].flatMap((el) => ['aria-label', 'alt', 'title'].map((a) => el.getAttribute(a) || ''))].join(' '));
  expect(await words()).not.toMatch(/Fixture/);
  await page.goto('/index.html#puzzle=today');
  await page.reload();
  await expect(page.locator('#svgWrap svg path').first()).toBeAttached();
  expect(await words()).not.toMatch(/Fixture/);
  await paintEverything(page);
  await expect(page.locator('#toArchiveBtn')).toBeVisible({ timeout: 20_000 });
  await page.locator('#toArchiveBtn').click();
  // "To the archive" lands on the user's own finished paintings.
  await expect(page.locator('#archiveOverlay')).toHaveClass(/show/);
  await expect(page.locator('#archiveGrid .menuHistoryItem')).toHaveCount(1);
  await expect(page.locator('#archiveGrid .plaque')).toContainText('Current Fixture');
  await page.locator('[data-filter=started]').click();
  await expect(page.locator('#archiveGrid .menuHistoryItem')).toHaveCount(0);
  await expect(page.locator('#archiveGrid')).toContainText('no paintings in progress', { ignoreCase: true });
});

test('offline on first launch shows the offline screen, and Try again recovers', async ({ page }) => {
  const state = { lang: 'en', offline: true };
  await setUp(page, state);
  await page.goto('/index.html');
  await expect(page.locator('#offlineOverlay')).toBeVisible();
  state.offline = false;
  await page.locator('#offlineTryAgainBtn').click();
  await expect(page.locator('#offlineOverlay')).toBeHidden();
  await expect(page.locator('#menuTodayStatus')).toHaveText('Not started');
});

test('no active puzzle shows a friendly message and still lists the archive', async ({ page }) => {
  await setUp(page, { lang: 'en', noActive: true });
  await page.goto('/index.html');
  await expect(page.locator('#menuTodayCard')).toBeDisabled();
  await expect(page.locator('#menuTodayMessage')).not.toHaveText('');
  await expect(page.locator('#menuTodayMessage')).not.toContainText(/supabase|http|error/i);
  await expect(page.locator('#menuHistoryStrip .menuHistoryItem')).toHaveCount(2);
});

test.describe('ad consent (mocked Google UMP)', () => {
  test('accepted: consent form first, then the tracking prompt, then ads', async ({ page }) => {
    await setUp(page, { lang: 'en', adConsent: 'accepted' });
    await page.goto('/index.html');
    await expect.poll(() => page.evaluate(() => window.__adCalls)).toContain('showBanner');
    const calls = await page.evaluate(() => window.__adCalls);
    const at = (n) => calls.indexOf(n);
    expect(at('initialize')).toBeLessThan(at('showConsentForm'));
    expect(at('showConsentForm')).toBeLessThan(at('requestTrackingAuthorization'));
    expect(at('requestTrackingAuthorization')).toBeLessThan(at('showBanner'));
    await page.locator('#aboutBtn').click();
    await expect(page.locator('#privacyOptionsBtn')).toBeVisible();
    await page.locator('#privacyOptionsBtn').click();
    await expect.poll(() => page.evaluate(() => window.__adCalls)).toContain('showPrivacyOptionsForm');
  });

  test('refused: no tracking prompt and no ads, choices can be reopened', async ({ page }) => {
    await setUp(page, { lang: 'en', adConsent: 'refused' });
    await page.goto('/index.html');
    await expect.poll(() => page.evaluate(() => window.__adCalls)).toContain('showConsentForm');
    await page.locator('#aboutBtn').click();
    await expect(page.locator('#privacyOptionsBtn')).toBeVisible();
    await page.waitForTimeout(1500);
    const calls = await page.evaluate(() => window.__adCalls);
    expect(calls).not.toContain('requestTrackingAuthorization');
    expect(calls).not.toContain('showBanner');
  });

  test('failed lookup: no ads at all, and the app still works', async ({ page }) => {
    await setUp(page, { lang: 'en', adConsent: 'failed' });
    await page.goto('/index.html');
    await expect(page.locator('#menuTodayStatus')).toHaveText('Not started');
    await expect.poll(() => page.evaluate(() => window.__adCalls)).toContain('requestConsentInfo');
    await page.waitForTimeout(1500);
    const calls = await page.evaluate(() => window.__adCalls);
    for (const ad of ['showBanner', 'showInterstitial', 'requestTrackingAuthorization']) expect(calls).not.toContain(ad);
    await expect(page.locator('#privacyOptionsBtn')).toBeHidden();
  });
});
