const { test, expect } = require('@playwright/test');
const { setUp, paintEverything, PUZZLES, PRIVACY_URL } = require('./helpers');

const painted = (page) => page.locator('#svgWrap svg path[data-painted="1"]').count();

test.describe('menu', () => {
  test('shows the active painting, history and an always-visible privacy policy link', async ({ page }) => {
    const { requests } = await setUp(page, { lang: 'en' });
    await page.goto('/index.html');
    await expect(page.locator('#menuOverlay')).toHaveClass(/show/);
    await expect(page.locator('#menuTodayStatus')).toHaveText('Not started');
    await expect(page.locator('#menuHistoryStrip .menuHistoryItem')).toHaveCount(2);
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
  await expect(page.locator('#menuTodayStatus')).toHaveText('In progress');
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
  await expect(page.locator('#menuTodayStatus')).not.toHaveText('');
  await expect(page.locator('#menuTodayStatus')).not.toContainText(/supabase|http|error/i);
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
    await expect(page.locator('#privacyOptionsBtn')).toBeVisible();
    await page.locator('#privacyOptionsBtn').click();
    await expect.poll(() => page.evaluate(() => window.__adCalls)).toContain('showPrivacyOptionsForm');
  });

  test('refused: no tracking prompt and no ads, choices can be reopened', async ({ page }) => {
    await setUp(page, { lang: 'en', adConsent: 'refused' });
    await page.goto('/index.html');
    await expect.poll(() => page.evaluate(() => window.__adCalls)).toContain('showConsentForm');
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
