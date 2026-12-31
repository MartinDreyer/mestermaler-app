// AdMob glue (banner + interstitial + rewarded), wired against
// @capacitor-community/admob. Every call below is guarded by AdMobPlugin's
// presence, matching the window.Capacitor && window.Capacitor.Plugins check
// index.html already uses for SplashScreen — so in plain-browser dev
// (`python -m http.server`, no Capacitor runtime) banner calls silently
// no-op and interstitial/rewarded calls invoke their callback immediately,
// keeping the app's flow identical to today with no ad plugin installed.
window.PnbAdMob = (function () {
  const AdMobPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;

  function platform() {
    return window.Capacitor && window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : 'web';
  }

  function adUnitFor(format) {
    const cfg = window.PNB_CONFIG || {};
    const units = cfg.ADMOB_AD_UNITS && cfg.ADMOB_AD_UNITS[format];
    return units && units[platform()];
  }

  // The banner's real height arrives only once an ad has loaded. Waiting for it would make
  // everything above jump, so its space is reserved from the start and kept for the app's whole
  // life, on every screen, also while no ad is showing. On an iPad the banner is 90 px high;
  // bannerAdSizeChanged corrects this if it ever differs.
  const BANNER_H = 90;

  // The native plugin's `margin` for BOTTOM_CENTER pins the banner's bottom
  // edge to (safeAreaLayoutGuide.bottom - margin) — see BannerExecutor.swift.
  // With margin 0 that's flush with the safe area, i.e. just above the home
  // indicator, leaving a bare strip of webview background below the ad. A
  // negative margin pushes the banner's bottom edge past the safe area, down
  // to the physical screen edge. The exact push needed is the safe-area
  // inset itself (0 on Home-button iPads — where the ad is already flush —
  // up to ~20-34pt on Face ID iPads), read from the live CSS env() value
  // rather than hardcoded, so this can't overshoot and clip the ad off
  // devices where there's no inset to begin with.
  function getSafeAreaInsetBottom() {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;bottom:0;left:0;width:0;border:0;margin:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom, 0px);';
    document.body.appendChild(probe);
    const inset = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
    probe.remove();
    return inset;
  }

  // --banner-h is the banner's full height. It covers the safe area below it too, so app.css
  // reserves whichever of the two is larger (--foot).
  let bannerHeight = 0;
  function setBannerHeight(px) {
    if (px === bannerHeight) return;
    bannerHeight = px;
    document.documentElement.style.setProperty('--banner-h', px + 'px');
    window.dispatchEvent(new Event('resize')); // the canvas measures its room again
  }

  function isTestMode() {
    return !!(window.PNB_CONFIG && window.PNB_CONFIG.ADMOB_TEST_MODE);
  }

  // Google's consent service needs the network, and the plugin call has no
  // timeout of its own. Only this lookup is time-limited, never the form
  // itself, since a user may take as long as they like to answer it.
  const CONSENT_INFO_TIMEOUT_MS = 10000;

  function requestConsentInfo() {
    let timer;
    const timeout = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Consent info timed out')), CONSENT_INFO_TIMEOUT_MS);
    });
    return Promise.race([AdMobPlugin.requestConsentInfo(), timeout]).finally(() => clearTimeout(timer));
  }

  // GDPR consent via Google's UMP SDK (bundled with the plugin). Resolves to
  // whether ads may be requested at all. The form's text and partner list are
  // configured in the AdMob console (Privacy & messaging > European
  // regulations); until a message is published there for the real app ID the
  // lookup fails, and no live ads are shown.
  async function gatherConsent() {
    try {
      let info = await requestConsentInfo();
      if (info.status === 'REQUIRED' && info.isConsentFormAvailable) {
        info = await AdMobPlugin.showConsentForm();
      }
      if (info.privacyOptionsRequirementStatus === 'REQUIRED') showPrivacyOptionsEntry();
      return !!info.canRequestAds;
    } catch (_e) {
      // Unknown consent: request no live ads. Google's test app ID has no
      // consent message to load, so test ads are still allowed through.
      return isTestMode();
    }
  }

  // Users who were asked for consent must be able to change their answer
  // later, so reveal the menu's (otherwise hidden) privacy choices button.
  function showPrivacyOptionsEntry() {
    const btn = document.getElementById('privacyOptionsBtn');
    if (!btn) return;
    btn.hidden = false;
    btn.onclick = async () => {
      try {
        await AdMobPlugin.showPrivacyOptionsForm();
        const info = await requestConsentInfo();
        adsAllowed = Promise.resolve(!!info.canRequestAds);
      } catch (_e) { /* form unavailable: the previous choice stands */ }
    };
  }

  // Resolves once consent is settled. Every ad call below waits for it, so no
  // ad can be requested before the user has answered.
  let adsAllowed = Promise.resolve(false);

  function init() {
    if (AdMobPlugin) {
      if (adUnitFor('banner')) setBannerHeight(BANNER_H);
      adsAllowed = setUp();
    }
    return adsAllowed;
  }

  async function setUp() {
    try {
      // Must come first: the plugin's consent form has no view controller to
      // present from until initialize() has run.
      await AdMobPlugin.initialize({ initializeForTesting: isTestMode() });
      AdMobPlugin.addListener('bannerAdSizeChanged', (info) => {
        if (info && info.height > 0) setBannerHeight(info.height);
      });
      AdMobPlugin.addListener('bannerAdFailedToLoad', () => {
        // The plugin has removed the banner. Its space stays; the next change of screen asks again.
        banner = 'none';
      });
    } catch (_e) {
      return false; // Ad SDK failed to initialize — run without ads.
    }
    const allowed = await gatherConsent();
    if (!allowed) return false;
    try {
      // After the GDPR form, the order Google recommends.
      if (platform() === 'ios') await AdMobPlugin.requestTrackingAuthorization();
    } catch (_e) {
      // ATT prompt declined/unavailable — ads still show, just non-personalized.
    }
    return true;
  }

  // One banner for the app's whole life. The native view lies above the web view, so it stays
  // where it is while screens change, and AdMob refreshes it on its own schedule. Every call to
  // the plugin's showBanner removes that view and loads a new ad, so call it only when there is
  // none, or when the iPad has been turned: the old one then has the wrong width.
  let banner = 'none'; // 'none' | 'asked'
  let bannerWidth = 0;

  async function showBanner() {
    const adId = AdMobPlugin && adUnitFor('banner');
    if (!adId || banner !== 'none') return;
    banner = 'asked';
    if (!(await adsAllowed)) { banner = 'none'; return; }
    bannerWidth = window.innerWidth;
    try {
      await AdMobPlugin.showBanner({
        adId,
        adSize: 'ADAPTIVE_BANNER',
        position: 'BOTTOM_CENTER',
        margin: -getSafeAreaInsetBottom(),
        isTesting: !!(window.PNB_CONFIG && window.PNB_CONFIG.ADMOB_TEST_MODE),
      });
    } catch (_e) {
      banner = 'none';
    }
  }

  let turnTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(turnTimer);
    turnTimer = setTimeout(() => {
      if (banner !== 'asked' || !bannerWidth || window.innerWidth === bannerWidth) return;
      banner = 'none';
      showBanner();
    }, 400);
  });

  // Occasionally an ad (esp. a video creative) gets stuck on screen without
  // ever firing a dismiss/fail event — seen in testing with a frozen black
  // screen and no visible close control. Without a fallback the app would
  // wait forever, so give every full-screen ad a hard ceiling after which we
  // proceed regardless; if the ad is genuinely still stuck, revealing content
  // underneath at least means the app recovers correctly whenever it's
  // eventually dismissed (backgrounding, force-quit, or it unsticks itself).
  const WATCHDOG_MS = 45000;

  async function showInterstitial(onDone) {
    const done = () => { try { onDone(); } catch (_e) { /* caller's problem, not ours */ } };
    const adId = AdMobPlugin && adUnitFor('interstitial');
    if (!AdMobPlugin || !adId || !(await adsAllowed)) { done(); return; }
    let settled = false;
    let watchdog;
    let dismissHandle, failHandle;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      if (dismissHandle) dismissHandle.remove();
      if (failHandle) failHandle.remove();
      done();
    };
    try {
      dismissHandle = await AdMobPlugin.addListener('interstitialAdDismissed', finish);
      failHandle = await AdMobPlugin.addListener('interstitialAdFailedToShow', finish);
      watchdog = setTimeout(finish, WATCHDOG_MS);
      await AdMobPlugin.prepareInterstitial({ adId, isTesting: !!(window.PNB_CONFIG && window.PNB_CONFIG.ADMOB_TEST_MODE) });
      await AdMobPlugin.showInterstitial();
    } catch (_e) {
      finish(); // never block the completion reveal on an ad failure
    }
  }

  async function showRewardedForHints(onEarned, onNoReward) {
    const noReward = () => { try { onNoReward(); } catch (_e) { /* caller's problem, not ours */ } };
    const earned = () => { try { onEarned(); } catch (_e) { /* caller's problem, not ours */ } };
    const adId = AdMobPlugin && adUnitFor('rewarded');
    if (!AdMobPlugin || !adId || !(await adsAllowed)) { noReward(); return; }
    let settled = false;
    let watchdog;
    let rewarded = false;
    let rewardHandle, dismissHandle, failHandle;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      if (rewardHandle) rewardHandle.remove();
      if (dismissHandle) dismissHandle.remove();
      if (failHandle) failHandle.remove();
      // A stuck ad that never confirms a reward should not grant one.
      if (rewarded) earned(); else noReward();
    };
    try {
      rewardHandle = await AdMobPlugin.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
      dismissHandle = await AdMobPlugin.addListener('onRewardedVideoAdDismissed', finish);
      failHandle = await AdMobPlugin.addListener('onRewardedVideoAdFailedToShow', finish);
      watchdog = setTimeout(finish, WATCHDOG_MS);
      await AdMobPlugin.prepareRewardVideoAd({ adId, isTesting: !!(window.PNB_CONFIG && window.PNB_CONFIG.ADMOB_TEST_MODE) });
      await AdMobPlugin.showRewardVideoAd();
    } catch (_e) {
      finish();
    }
  }

  return { init, showBanner, showInterstitial, showRewardedForHints };
})();
