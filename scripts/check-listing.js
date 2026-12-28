#!/usr/bin/env node
// Checks release/app-store-listing.json against Apple's limits and prints the
// text with {{APP_NAME}} filled in from release.config.json.
'use strict';
const cfg = require('../release.config.json');
const listing = require('../release/app-store-listing.json');
const fill = (s) => s.replace(/\{\{APP_NAME\}\}/g, cfg.appName);
const LIMITS = { name: [30, 'chars'], subtitle: [30, 'chars'], promotionalText: [170, 'chars'], description: [4000, 'chars'], keywords: [100, 'bytes'], whatsNew: [4000, 'chars'] };
const problems = [];
for (const locale of ['en-GB', 'da']) {
  const l = listing[locale];
  for (const [field, [max, unit]] of Object.entries(LIMITS)) {
    const text = fill(l[field] || '');
    const size = unit === 'bytes' ? Buffer.byteLength(text, 'utf8') : [...text].length;
    const required = !['whatsNew'].includes(field);
    const ok = size <= max && (!required || size > 0);
    console.log(`${ok ? '✔' : '✖'} ${locale} ${field}: ${size}/${max} ${unit}`);
    if (!ok) problems.push(`${locale} ${field}`);
  }
  const words = l.keywords.split(',');
  if (words.some((w) => w.trim() !== w || w.length < 2)) problems.push(`${locale} keywords: no spaces around commas, each over 1 character`);
  if (new RegExp(cfg.appName, 'i').test(l.keywords)) problems.push(`${locale} keywords repeat the app name`);
}
const notes = Buffer.byteLength(listing.reviewNotes, 'utf8');
console.log(`${notes <= 4000 ? '✔' : '✖'} reviewNotes: ${notes}/4000 bytes`);
if (notes > 4000) problems.push('reviewNotes');
if (problems.length) { console.error('✖ ' + problems.join(', ')); process.exit(1); }
