#!/usr/bin/env node
// Turns release.config.json, the one place for release values, into everything
// that depends on it, and refuses builds whose values are missing or disagree.
//
//   node scripts/release.js sync <dev|testflight|prod>   generate www/, config, xcconfig, pages
//   node scripts/release.js check <dev|testflight|prod>  verify all derived files agree
//   node scripts/release.js pages                        regenerate docs/ (privacy, support)
//   node scripts/release.js verify-archive <x.xcarchive> <profile>  check the built Info.plist
//
// Profiles:
//   dev         config.js as checked in (local Supabase), Google's test ads
//   testflight  hosted Supabase, Google's test ads (usable before AdMob exists)
//   prod        hosted Supabase, the real AdMob IDs; every REPLACE_ME must be filled in
//
// Exits non-zero with a list of problems on any failure.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const r = (...p) => path.join(ROOT, ...p);
const read = (p) => fs.readFileSync(r(p), 'utf8');

// Google's published test IDs (https://developers.google.com/admob/ios/test-ads).
const GOOGLE_TEST = {
  iosAppId: 'ca-app-pub-3940256099942544~1458002511',
  banner: 'ca-app-pub-3940256099942544/2934735716',
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
};
const PROFILES = ['dev', 'testflight', 'prod'];
const GENERATED_XCCONFIG = 'ios/App/mindfill.generated.xcconfig';
const WEB_FILES = ['index.html', 'app.css', 'admob.js', 'thumbs.js'];
const WEB_DIRS = ['i18n', 'assets'];

class Problems {
  constructor() { this.list = []; }
  add(msg) { this.list.push(msg); }
  exitIfAny(what) {
    if (!this.list.length) return;
    console.error(`\n✖ ${what}:`);
    for (const p of this.list) console.error(`  - ${p}`);
    console.error('\nSee OWNER_STEPS.md for where each value comes from.\n');
    process.exit(1);
  }
}

function loadConfig() {
  return JSON.parse(read('release.config.json'));
}

const isPlaceholder = (v) => typeof v !== 'string' || v.trim() === '' || v.includes('REPLACE_ME');

// Values each profile needs before a build may proceed.
function validateConfig(cfg, profile, problems) {
  const need = (label, value, ok = (v) => !isPlaceholder(v)) => {
    if (!ok(value)) problems.add(`${label} is missing or still REPLACE_ME (release.config.json)`);
  };
  need('appName', cfg.appName, (v) => !isPlaceholder(v) && v.length <= 30);
  need('bundleId', cfg.bundleId, (v) => /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(v || ''));
  need('version', cfg.version, (v) => /^\d+\.\d+\.\d+$/.test(v || ''));
  need('publisher.name', cfg.publisher && cfg.publisher.name);
  need('urls.privacyPolicy', cfg.urls && cfg.urls.privacyPolicy, (v) => /^https:\/\//.test(v || ''));
  need('urls.support', cfg.urls && cfg.urls.support, (v) => /^https:\/\//.test(v || ''));
  if (profile === 'dev') return;
  const sb = cfg.supabase || {};
  need('supabase.url', sb.url, (v) => /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(v || ''));
  need('supabase.publishableKey', sb.publishableKey, (v) => /^sb_publishable_/.test(v || ''));
  if (/sb_secret_|eyJ/.test(JSON.stringify(cfg))) problems.add('release.config.json contains a secret or legacy JWT key; only the sb_publishable_ key belongs here');
  if (profile !== 'prod') return;
  need('appleTeamId', cfg.appleTeamId, (v) => /^[A-Z0-9]{10}$/.test(v || ''));
  need('publisher.cvr', cfg.publisher.cvr);
  need('publisher.address', cfg.publisher.address);
  need('publisher.contactEmail', cfg.publisher.contactEmail, (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v || ''));
  const ad = cfg.admob || {};
  need('admob.iosAppId', ad.iosAppId, (v) => /^ca-app-pub-\d{16}~\d{10}$/.test(v || ''));
  for (const unit of ['banner', 'interstitial', 'rewarded']) {
    need(`admob.${unit}`, ad[unit], (v) => /^ca-app-pub-\d{16}\/\d{10}$/.test(v || ''));
  }
  const pub = (ad.iosAppId || '').split('~')[0];
  for (const unit of ['banner', 'interstitial', 'rewarded']) {
    if (ad[unit] && ad[unit].split('/')[0] !== pub) problems.add(`admob.${unit} belongs to a different AdMob account than admob.iosAppId`);
  }
  if (JSON.stringify(ad).includes('3940256099942544')) problems.add("admob contains Google's test publisher ID 3940256099942544");
}

function adIdsFor(cfg, profile) {
  return profile === 'prod' ? cfg.admob : GOOGLE_TEST;
}

function buildNumber() {
  // Monotonic across machines and CI: UTC YYMMDDHHmm, unless BUILD_NUMBER is set.
  if (process.env.BUILD_NUMBER) return String(process.env.BUILD_NUMBER);
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${String(d.getUTCFullYear()).slice(2)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

function webConfig(cfg, profile) {
  const ad = adIdsFor(cfg, profile);
  const conf = {
    APP_NAME: cfg.appName,
    APP_VERSION: cfg.version,
    PRIVACY_POLICY_URL: cfg.urls.privacyPolicy,
    SUPPORT_URL: cfg.urls.support,
    SUPABASE_URL: cfg.supabase.url,
    SUPABASE_PUBLISHABLE_KEY: cfg.supabase.publishableKey,
    ENV: 'production',
    ADMOB_TEST_MODE: profile !== 'prod',
    ADMOB_APP_ID: { ios: ad.iosAppId },
    ADMOB_AD_UNITS: {
      banner: { ios: ad.banner },
      interstitial: { ios: ad.interstitial },
      rewarded: { ios: ad.rewarded },
    },
    ADMOB_HINT_REWARD_COUNT: cfg.admob.hintRewardCount || 3,
  };
  return `// Generated by scripts/release.js (${profile} profile) from release.config.json. Do not edit.\nwindow.PNB_CONFIG = ${JSON.stringify(conf, null, 2)};\n`;
}

function xcconfig(cfg, profile, build) {
  const ad = adIdsFor(cfg, profile);
  const lines = [
    `// Generated by scripts/release.js (${profile} profile) from release.config.json. Do not edit.`,
    `// Included by ios/debug.xcconfig and ios/release.xcconfig.`,
    `PRODUCT_BUNDLE_IDENTIFIER = ${cfg.bundleId}`,
    `MARKETING_VERSION = ${cfg.version}`,
    `CURRENT_PROJECT_VERSION = ${build}`,
    `APP_DISPLAY_NAME = ${cfg.appName}`,
    `GAD_APPLICATION_IDENTIFIER = ${ad.iosAppId}`,
    `// iPad only for 1.0.`,
    `TARGETED_DEVICE_FAMILY = 2`,
    `MINDFILL_RELEASE_PROFILE = ${profile}`,
  ];
  if (!isPlaceholder(cfg.appleTeamId)) lines.push(`DEVELOPMENT_TEAM = ${cfg.appleTeamId}`);
  return lines.join('\n') + '\n';
}

function capacitorConfig(cfg) {
  const cap = JSON.parse(read('capacitor.config.json'));
  cap.appId = cfg.bundleId;
  cap.appName = cfg.appName;
  return JSON.stringify(cap, null, 2) + '\n';
}

// ---- privacy / support pages (GitHub Pages, served from docs/) ----

function pageValues(cfg) {
  const p = cfg.publisher;
  const show = (v, fallback) => (isPlaceholder(v) ? fallback : v);
  return {
    APP_NAME: cfg.appName,
    PUBLISHER_NAME: p.name,
    PUBLISHER_CVR: show(p.cvr, '[CVR number]'),
    PUBLISHER_ADDRESS: show(p.address, '[company address]'),
    CONTACT_EMAIL: show(p.contactEmail, '[contact email]'),
    PRIVACY_URL: cfg.urls.privacyPolicy,
    SUPPORT_URL: cfg.urls.support,
    SUPABASE_REGION: 'the EU (Ireland)',
    SUPABASE_REGION_DA: 'EU (Irland)',
    UPDATED: (cfg.pagesUpdated || '2026-12-28'),
  };
}

function renderPages(cfg) {
  const values = pageValues(cfg);
  const out = {};
  const dir = r('site');
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.html')) continue;
    // privacy.en.html -> docs/privacy/index.html, privacy.da.html -> docs/privacy/da/index.html
    const [page, lang] = name.replace(/\.html$/, '').split('.');
    const target = lang === 'en' ? `docs/${page}/index.html` : `docs/${page}/${lang}/index.html`;
    let html = fs.readFileSync(path.join(dir, name), 'utf8');
    html = html.replace(/\{\{([A-Z_]+)\}\}/g, (m, key) => {
      if (!(key in values)) throw new Error(`${name}: unknown placeholder ${m}`);
      return values[key];
    });
    out[target] = html;
  }
  out['docs/index.html'] = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${values.APP_NAME}</title><meta http-equiv="refresh" content="0; url=support/"></head><body><a href="support/">${values.APP_NAME} support</a></body></html>\n`;
  out['docs/.nojekyll'] = '';
  return out;
}

function writeFile(rel, content) {
  fs.mkdirSync(path.dirname(r(rel)), { recursive: true });
  fs.writeFileSync(r(rel), content);
}

// ---- commands ----

function sync(profile) {
  const cfg = loadConfig();
  const problems = new Problems();
  validateConfig(cfg, profile, problems);
  problems.exitIfAny(`release.config.json is not ready for a ${profile} build`);

  fs.rmSync(r('www'), { recursive: true, force: true });
  fs.mkdirSync(r('www'));
  for (const f of WEB_FILES) fs.copyFileSync(r(f), r('www', f));
  for (const d of WEB_DIRS) fs.cpSync(r(d), r('www', d), { recursive: true });
  if (profile === 'dev') fs.copyFileSync(r('config.js'), r('www', 'config.js'));
  else writeFile('www/config.js', webConfig(cfg, profile));

  writeFile('capacitor.config.json', capacitorConfig(cfg));
  writeFile(GENERATED_XCCONFIG, xcconfig(cfg, profile, buildNumber()));
  for (const [rel, content] of Object.entries(renderPages(cfg))) writeFile(rel, content);
  check(profile);
}

function plistValue(plistPath, key) {
  try {
    return execFileSync('plutil', ['-extract', key, 'raw', '-o', '-', plistPath], { encoding: 'utf8' }).trim();
  } catch (_e) {
    return null;
  }
}

function plistJson(plistPath) {
  return JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', plistPath], { encoding: 'utf8' }));
}

function check(profile) {
  const cfg = loadConfig();
  const problems = new Problems();
  validateConfig(cfg, profile, problems);

  // capacitor.config.json
  const cap = JSON.parse(read('capacitor.config.json'));
  if (cap.appId !== cfg.bundleId) problems.add(`capacitor.config.json appId "${cap.appId}" != bundleId "${cfg.bundleId}"`);
  if (cap.appName !== cfg.appName) problems.add(`capacitor.config.json appName "${cap.appName}" != appName "${cfg.appName}"`);

  // Info.plist: values must come from the generated xcconfig, static settings must be present.
  const plist = plistJson(r('ios/App/App/Info.plist'));
  const expectVar = { CFBundleDisplayName: '$(APP_DISPLAY_NAME)', GADApplicationIdentifier: '$(GAD_APPLICATION_IDENTIFIER)', CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)', CFBundleShortVersionString: '$(MARKETING_VERSION)', CFBundleVersion: '$(CURRENT_PROJECT_VERSION)' };
  for (const [k, v] of Object.entries(expectVar)) if (plist[k] !== v) problems.add(`Info.plist ${k} must be ${v} (got ${JSON.stringify(plist[k])})`);
  if ('NSLocalNetworkUsageDescription' in plist) problems.add('Info.plist still has NSLocalNetworkUsageDescription (dev-only local network permission)');
  if (plist.ITSAppUsesNonExemptEncryption !== false) problems.add('Info.plist ITSAppUsesNonExemptEncryption must be false');
  const locs = plist.CFBundleLocalizations || [];
  if (!(locs.includes('en') && locs.includes('da'))) problems.add('Info.plist CFBundleLocalizations must declare en and da');
  if (plist.CFBundleDevelopmentRegion !== 'en') problems.add('Info.plist CFBundleDevelopmentRegion must be en (the fallback language)');
  const skan = (plist.SKAdNetworkItems || []).map((i) => i.SKAdNetworkIdentifier);
  const wanted = JSON.parse(read('scripts/skadnetworks.json')).identifiers;
  const missing = wanted.filter((i) => !skan.includes(i));
  if (missing.length) problems.add(`Info.plist SKAdNetworkItems is missing ${missing.length} of Google's ${wanted.length} identifiers`);

  // Xcode project: release values may only come from the generated xcconfig.
  const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
  for (const key of ['PRODUCT_BUNDLE_IDENTIFIER', 'MARKETING_VERSION', 'CURRENT_PROJECT_VERSION', 'TARGETED_DEVICE_FAMILY', 'DEVELOPMENT_TEAM']) {
    if (new RegExp(`\\b${key} = `).test(pbx)) problems.add(`project.pbxproj sets ${key} directly; it must come from ${GENERATED_XCCONFIG}`);
  }
  for (const x of ['ios/debug.xcconfig', 'ios/release.xcconfig']) {
    if (!read(x).includes('#include "App/mindfill.generated.xcconfig"')) problems.add(`${x} must include App/mindfill.generated.xcconfig`);
  }
  if (!/release\.xcconfig \*\/;/.test(pbx)) problems.add('project.pbxproj Release configuration must use ios/release.xcconfig');

  // Generated xcconfig matches config and profile.
  if (!fs.existsSync(r(GENERATED_XCCONFIG))) {
    problems.add(`${GENERATED_XCCONFIG} is missing; run npm run cap:sync:${profile === 'dev' ? 'dev' : profile}`);
  } else {
    const xc = read(GENERATED_XCCONFIG);
    const get = (k) => ((xc.match(new RegExp(`^${k} = (.*)$`, 'm')) || [])[1] || '').trim();
    const ad = adIdsFor(cfg, profile);
    const expect = { PRODUCT_BUNDLE_IDENTIFIER: cfg.bundleId, MARKETING_VERSION: cfg.version, APP_DISPLAY_NAME: cfg.appName, GAD_APPLICATION_IDENTIFIER: ad.iosAppId, TARGETED_DEVICE_FAMILY: '2', MINDFILL_RELEASE_PROFILE: profile };
    for (const [k, v] of Object.entries(expect)) if (get(k) !== v) problems.add(`${GENERATED_XCCONFIG} ${k} = "${get(k)}", expected "${v}"`);
    if (!/^\d+$/.test(get('CURRENT_PROJECT_VERSION'))) problems.add(`${GENERATED_XCCONFIG} CURRENT_PROJECT_VERSION must be a number`);
  }

  // www/config.js (what actually ships) matches the profile.
  if (fs.existsSync(r('www/config.js'))) {
    const text = read('www/config.js');
    if (profile === 'dev') {
      if (text !== read('config.js')) problems.add('www/config.js is not the dev config.js; run npm run cap:sync:dev');
    } else {
      const forbidden = [
        ['.local', 'a local network hostname'], ['127.0.0.1', 'a localhost URL'], ['localhost', 'a localhost URL'],
        ['http://', 'a non-HTTPS URL'], ['development', "ENV 'development'"], ['REPLACE_ME', 'a placeholder'],
        ['eyJ', 'a legacy JWT key'], ['sb_secret_', 'a Supabase secret key'],
      ];
      if (profile === 'prod') forbidden.push(['3940256099942544', "Google's test AdMob publisher ID"]);
      for (const [needle, why] of forbidden) if (text.includes(needle)) problems.add(`www/config.js contains "${needle}" (${why})`);
      if (text !== webConfig(cfg, profile)) problems.add(`www/config.js is stale or edited by hand; run npm run cap:sync:${profile}`);
    }
  }

  // Privacy/support pages are up to date with the config.
  for (const [rel, content] of Object.entries(renderPages(cfg))) {
    if (!fs.existsSync(r(rel)) || read(rel) !== content) problems.add(`${rel} is out of date; run npm run pages`);
  }

  // The logo text in index.html spells the app name.
  const html = read('index.html');
  const logo = (html.match(/<h1 class="menuTitle"><span class="brandMind">([^<]*)<\/span><span class="brandFill">([^<]*)<\/span>/) || []).slice(1).join('');
  if (logo !== cfg.appName) problems.add(`the logo in index.html spells "${logo}" but appName is "${cfg.appName}"; update the logo text (menuTitle and splashTitle) too`);

  problems.exitIfAny(`release values for the ${profile} profile are missing or disagree`);
  console.log(`✔ release values for the ${profile} profile are complete and consistent.`);
}

function verifyArchive(archive, profile) {
  const cfg = loadConfig();
  const problems = new Problems();
  const appDir = path.join(archive, 'Products', 'Applications', 'App.app');
  const plist = plistJson(path.join(appDir, 'Info.plist'));
  const ad = adIdsFor(cfg, profile);
  const expect = { CFBundleIdentifier: cfg.bundleId, CFBundleShortVersionString: cfg.version, CFBundleDisplayName: cfg.appName, GADApplicationIdentifier: ad.iosAppId };
  for (const [k, v] of Object.entries(expect)) if (plist[k] !== v) problems.add(`built Info.plist ${k} = ${JSON.stringify(plist[k])}, expected ${JSON.stringify(v)}`);
  if (JSON.stringify(plist.UIDeviceFamily) !== '[2]') problems.add(`built UIDeviceFamily = ${JSON.stringify(plist.UIDeviceFamily)}, expected [2] (iPad only)`);
  if (!/^\d+$/.test(plist.CFBundleVersion || '')) problems.add(`built CFBundleVersion = ${plist.CFBundleVersion}`);
  if ('NSLocalNetworkUsageDescription' in plist) problems.add('built Info.plist has NSLocalNetworkUsageDescription');
  const shipped = fs.readFileSync(path.join(appDir, 'public', 'config.js'), 'utf8');
  if (shipped !== webConfig(cfg, profile)) problems.add('the archived public/config.js is not the generated config for this profile');
  problems.exitIfAny(`archive ${archive} does not match release.config.json`);
  console.log(`✔ ${archive}: ${plist.CFBundleIdentifier} ${plist.CFBundleShortVersionString} (${plist.CFBundleVersion}), iPad only, ${profile} config.`);
}

const [cmd, arg, arg2] = process.argv.slice(2);
if (cmd === 'sync' && PROFILES.includes(arg)) sync(arg);
else if (cmd === 'check' && PROFILES.includes(arg)) check(arg);
else if (cmd === 'pages') { for (const [rel, c] of Object.entries(renderPages(loadConfig()))) writeFile(rel, c); console.log('✔ docs/ regenerated'); }
else if (cmd === 'verify-archive' && arg && PROFILES.includes(arg2)) verifyArchive(arg, arg2);
else {
  console.error('usage: release.js sync|check <dev|testflight|prod> | pages | verify-archive <archive> <profile>');
  process.exit(2);
}

