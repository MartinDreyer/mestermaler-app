// Production config for the App Store build. `npm run cap:sync:prod` copies this
// over www/config.js and then runs scripts/check-prod-config.js, which refuses
// the build if anything development-only is left in it (a local Supabase URL,
// ENV 'development', Google's test ad IDs or a REPLACE_ME placeholder).
// config.js stays the local development config.
//
// The publishable key is public by design: Supabase's row-level security is
// what protects the data. The secret key must never appear in this repo.
//
// AdMob: replace every REPLACE_ME with the real IDs from the AdMob console. The
// app ID must also match GADApplicationIdentifier in ios/App/App/Info.plist.
window.PNB_CONFIG = {
  SUPABASE_URL: 'https://dbopqiysimwhiiknanmj.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_7HBt7EjbLBLMRKmnKRfeqg_wrYhC2p-',
  ENV: 'production',
  ADMOB_TEST_MODE: false,
  ADMOB_APP_ID: {
    ios: 'REPLACE_ME',
  },
  ADMOB_AD_UNITS: {
    banner: { ios: 'REPLACE_ME' },
    interstitial: { ios: 'REPLACE_ME' },
    rewarded: { ios: 'REPLACE_ME' },
  },
  ADMOB_HINT_REWARD_COUNT: 3, // bonus hints granted per rewarded-ad view
};
