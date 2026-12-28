#!/usr/bin/env node
// Checks the hosted content the way the app sees it: only the publishable key.
// One active puzzle, >= MIN_ARCHIVE archived, >= MIN_DAYS_AHEAD days scheduled,
// every SVG/reference/thumbnail returns 200, and anonymous writes are refused.
'use strict';
const cfg = require('../release.config.json');
const MIN_ARCHIVE = Number(process.env.MIN_ARCHIVE || 20);
const MIN_DAYS_AHEAD = Number(process.env.MIN_DAYS_AHEAD || 21);
const U = cfg.supabase.url;
const H = { apikey: cfg.supabase.publishableKey };

(async () => {
  const problems = [];
  const res = await fetch(`${U}/rest/v1/rotation_schedule?select=active_from,active_until,puzzles(id,status,svg_storage_path,reference_png_storage_path,reference_thumbnail_storage_path)&order=active_from.asc`, { headers: H });
  if (res.status !== 200) throw new Error(`schedule read failed: ${res.status}`);
  const rows = await res.json();
  const now = new Date();
  const active = rows.filter((r) => new Date(r.active_from) <= now && new Date(r.active_until) > now);
  const archived = rows.filter((r) => new Date(r.active_until) <= now);
  const end = rows.length ? new Date(rows[rows.length - 1].active_until) : now;
  const daysAhead = (end - now) / 86400000;
  console.log(`schedule rows ${rows.length}: active ${active.length}, archived ${archived.length}, upcoming ${rows.length - active.length - archived.length}, scheduled until ${end.toISOString()} (${daysAhead.toFixed(1)} days ahead)`);
  if (active.length !== 1) problems.push(`expected exactly 1 active puzzle, found ${active.length}`);
  if (archived.length < MIN_ARCHIVE) problems.push(`expected >= ${MIN_ARCHIVE} archived, found ${archived.length}`);
  if (daysAhead < MIN_DAYS_AHEAD) problems.push(`expected >= ${MIN_DAYS_AHEAD} days ahead, found ${daysAhead.toFixed(1)}`);
  for (let i = 1; i < rows.length; i++) if (rows[i].active_from !== rows[i - 1].active_until) problems.push(`gap or overlap between #${i} and #${i + 1}`);

  let ok = 0;
  const statuses = {};
  for (const r of rows) {
    const p = r.puzzles;
    if (p.status !== 'published') problems.push(`puzzle ${p.id} is ${p.status}`);
    for (const path of [p.svg_storage_path, p.reference_png_storage_path, p.reference_thumbnail_storage_path]) {
      const f = await fetch(`${U}/storage/v1/object/public/puzzles/${path}`, { method: 'HEAD' });
      statuses[f.status] = (statuses[f.status] || 0) + 1;
      if (f.status === 200) ok++; else problems.push(`${path}: HTTP ${f.status}`);
    }
  }
  console.log(`files: ${ok}/${rows.length * 3} return 200 (${JSON.stringify(statuses)})`);

  const writes = [
    ['insert paintings', fetch(`${U}/rest/v1/paintings`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' })],
    ['update puzzles', fetch(`${U}/rest/v1/puzzles?id=eq.00000000-0000-0000-0000-000000000000`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: '{"status":"draft"}' })],
    ['delete rotation_schedule', fetch(`${U}/rest/v1/rotation_schedule?id=eq.00000000-0000-0000-0000-000000000000`, { method: 'DELETE', headers: H })],
    ['upload to storage', fetch(`${U}/storage/v1/object/puzzles/verify-content-probe.txt`, { method: 'POST', headers: { ...H, 'Content-Type': 'text/plain' }, body: 'x' })],
  ];
  for (const [name, p] of writes) {
    const w = await p;
    const refused = [400, 401, 403, 404, 405].includes(w.status);
    console.log(`${name}: HTTP ${w.status} ${refused ? 'refused' : 'ALLOWED'}`);
    if (!refused) problems.push(`anonymous ${name} was allowed (HTTP ${w.status})`);
  }
  if (problems.length) { console.error('✖ ' + problems.join('\n✖ ')); process.exit(1); }
  console.log('✔ hosted content is complete and read-only for the app');
})().catch((e) => { console.error(e); process.exit(1); });
