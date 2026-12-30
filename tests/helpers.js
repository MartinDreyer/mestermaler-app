// Mocks for the app's outside world: Supabase (REST + public storage), SMK's
// API and, optionally, the Capacitor AdMob plugin with a scripted consent outcome.
const fs = require('fs');
const path = require('path');

const FIX = path.join(__dirname, 'fixtures');
const SUPABASE = 'https://mock-supabase.test';
const PRIVACY_URL = 'https://example.test/privacy/';
const palette = JSON.parse(fs.readFileSync(path.join(FIX, 'palette.json'), 'utf8'));
const files = {
  'puzzle.svg': ['image/svg+xml', fs.readFileSync(path.join(FIX, 'puzzle.svg'))],
  'reference.jpg': ['image/jpeg', fs.readFileSync(path.join(FIX, 'reference.jpg'))],
  'thumbnail.jpg': ['image/jpeg', fs.readFileSync(path.join(FIX, 'thumbnail.jpg'))],
};

const WEEK = 7 * 24 * 3600 * 1000;
const PUZZLES = ['p-week-1', 'p-week-2', 'p-week-3'];
const TITLES = { 'p-week-1': 'First Fixture', 'p-week-2': 'Second Fixture', 'p-week-3': 'Current Fixture' };

function puzzleRow(id) {
  return {
    id, palette,
    svg_storage_path: `${id}/puzzle.svg`,
    reference_png_storage_path: `${id}/reference.jpg`,
    reference_thumbnail_storage_path: `${id}/thumbnail.jpg`,
    reference_width: 120, reference_height: 90,
    paintings: { title: TITLES[id], artist: 'Test Artist', smk_object_number: `KMS-${id}`, ai_summary: null },
  };
}

function schedule(now) {
  // Two past weeks and the current one, oldest first.
  return PUZZLES.map((id, i) => {
    const from = new Date(now - (PUZZLES.length - 1 - i) * WEEK);
    return { id: `s-${id}`, active_from: from.toISOString(), active_until: new Date(from.getTime() + WEEK).toISOString(), puzzles: puzzleRow(id) };
  });
}

/**
 * state: { offline, noActive, adConsent: undefined|'accepted'|'refused'|'failed' }
 * Mutate state between steps (e.g. state.offline = false) to change behavior.
 */
async function setUp(page, state = {}) {
  const testMode = !state.adConsent; // consent tests use "real" (fake) IDs like production
  const config = {
    APP_NAME: 'MesterMaler', PRIVACY_POLICY_URL: PRIVACY_URL, SUPPORT_URL: 'https://example.test/support/',
    SUPABASE_URL: SUPABASE, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', ENV: 'production', LANG: state.lang,
    ADMOB_TEST_MODE: testMode,
    ADMOB_APP_ID: { ios: 'ca-app-pub-1111111111111111~2222222222' },
    ADMOB_AD_UNITS: { banner: { ios: 'unit-banner' }, interstitial: { ios: 'unit-interstitial' }, rewarded: { ios: 'unit-rewarded' } },
    ADMOB_HINT_REWARD_COUNT: 3,
  };
  await page.route('**/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `window.PNB_CONFIG = ${JSON.stringify(config)};` }));

  const requests = [];
  await page.route(`${SUPABASE}/**`, async (route) => {
    const url = new URL(route.request().url());
    requests.push({ url: url.toString(), headers: route.request().headers(), method: route.request().method() });
    if (state.offline) return route.abort('internetdisconnected');
    const storage = url.pathname.match(/^\/storage\/v1\/object\/public\/puzzles\/[^/]+\/(.+)$/);
    if (storage) {
      const [type, body] = files[storage[1]] || [];
      return body ? route.fulfill({ contentType: type, body }) : route.fulfill({ status: 404 });
    }
    const rest = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (!rest) return route.fulfill({ status: 404 });
    const p = url.searchParams;
    const rows = schedule(Date.now());
    let body;
    if (rest[1] === 'puzzles') {
      const id = (p.get('id') || '').replace(/^eq\./, '');
      body = PUZZLES.includes(id) ? [puzzleRow(id)] : [];
    } else if (p.get('active_from')) {
      body = state.noActive ? [] : [rows[rows.length - 1]];
    } else {
      body = state.noActive ? rows.slice(0, -1).map((r) => ({ ...r, active_until: new Date(Date.now() - 1000).toISOString() })) : rows;
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.route('https://api.smk.dk/**', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [{ object_number: 'KMS-x', titles: [{ title: 'Current Fixture' }], artist: ['Test Artist'], production_date: [{ period: '1850' }] }] }) }));
  await page.route('https://enrichment.api.smk.dk/**', (route) => route.fulfill({ status: 404 }));

  if (state.adConsent) {
    await page.addInitScript((scenario) => {
      const calls = [];
      window.__adCalls = calls;
      const rec = (name, result) => async (arg) => { calls.push(name); if (typeof result === 'function') return result(arg); return result; };
      const info = {
        accepted: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false },
        refused: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false },
      }[scenario];
      const afterForm = {
        accepted: { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' },
        refused: { status: 'OBTAINED', canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' },
      }[scenario];
      window.Capacitor = {
        getPlatform: () => 'ios',
        isNativePlatform: () => true,
        Plugins: {
          AdMob: {
            initialize: rec('initialize', undefined),
            addListener: rec('addListener', { remove() {} }),
            requestConsentInfo: rec('requestConsentInfo', () => (scenario === 'failed' ? Promise.reject(new Error('no consent message')) : info)),
            showConsentForm: rec('showConsentForm', afterForm),
            showPrivacyOptionsForm: rec('showPrivacyOptionsForm', undefined),
            requestTrackingAuthorization: rec('requestTrackingAuthorization', undefined),
            showBanner: rec('showBanner', undefined),
            hideBanner: rec('hideBanner', undefined),
            removeBanner: rec('removeBanner', undefined),
            prepareInterstitial: rec('prepareInterstitial', undefined),
            showInterstitial: rec('showInterstitial', undefined),
            prepareRewardVideoAd: rec('prepareRewardVideoAd', undefined),
            showRewardVideoAd: rec('showRewardVideoAd', { type: 'hint', amount: 3 }),
          },
        },
      };
    }, state.adConsent);
  }
  return { requests };
}

// Paints every region (cheat for all but one, then a real tap on the last).
async function paintEverything(page) {
  await page.locator('#cheatBtn').click();
  const target = await page.evaluate(() => {
    const p = [...document.querySelectorAll('#svgWrap svg path')].find((el) => el.dataset.correctFill && el.dataset.painted !== '1');
    if (!p) return null;
    const svg = p.ownerSVGElement;
    const box = p.getBBox();
    const pt = svg.createSVGPoint();
    for (let i = 0; i < 400; i++) {
      pt.x = box.x + ((i % 20) + 0.5) * box.width / 20;
      pt.y = box.y + (Math.floor(i / 20) + 0.5) * box.height / 20;
      if (p.isPointInFill(pt)) {
        const sp = pt.matrixTransform(p.getScreenCTM());
        return { num: p.dataset.colorNum, x: sp.x, y: sp.y };
      }
    }
    return null;
  });
  if (!target) throw new Error('no unpainted region left after cheat');
  await page.locator(`.swatch[data-num="${target.num}"]`).first().click();
  await page.mouse.click(target.x, target.y);
}

module.exports = { setUp, paintEverything, PUZZLES, PRIVACY_URL };
