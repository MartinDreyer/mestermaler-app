#!/usr/bin/env node
// Refuses a production build whose config still contains development-only
// values. Run by `npm run cap:sync:prod` on www/config.js after
// config.production.js has been copied over it; exits non-zero on any hit.
const fs = require('fs');

const file = process.argv[2] || 'www/config.js';
const text = fs.readFileSync(file, 'utf8');
// Only the active config counts, not explanatory comments.
const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const forbidden = [
  ['.local', 'a local network hostname (Bonjour/mDNS) in SUPABASE_URL'],
  ['127.0.0.1', 'a localhost Supabase URL'],
  ['localhost', 'a localhost Supabase URL'],
  ['http://', 'a non-HTTPS URL'],
  ['development', "ENV 'development'"],
  ['3940256099942544', "Google's test AdMob publisher ID"],
  ['REPLACE_ME', 'a placeholder that still needs a real value'],
  ['eyJ', 'a legacy JWT Supabase key (use the sb_publishable_ key)'],
  ['sb_secret_', 'a Supabase SECRET key, which must never ship in the app'],
];

const problems = forbidden.filter(([needle]) => code.includes(needle));
const required = [
  [/ENV:\s*'production'/, "ENV: 'production'"],
  [/ADMOB_TEST_MODE:\s*false/, 'ADMOB_TEST_MODE: false'],
  [/SUPABASE_PUBLISHABLE_KEY:\s*'sb_publishable_/, 'a SUPABASE_PUBLISHABLE_KEY'],
].filter(([re]) => !re.test(code));

if (problems.length || required.length) {
  console.error(`\n✖ ${file} is not a valid production config:`);
  for (const [needle, why] of problems) console.error(`  - contains "${needle}": ${why}`);
  for (const [, what] of required) console.error(`  - missing ${what}`);
  console.error('\nFix config.production.js and run `npm run cap:sync:prod` again.\n');
  process.exit(1);
}
console.log(`✔ ${file} looks like a valid production config.`);
