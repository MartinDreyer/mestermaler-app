// Writes saved-progress.json: the exact value the app keeps in localStorage['pnb_progress_v1'].
// Regions are numbered the way index.html's loadAndShow does it: document order, paths whose fill is in the palette.
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, 'data');
const rows = JSON.parse(fs.readFileSync(path.join(D, 'schedule.json')));
const regions = (n) => {
  const pal = new Map(rows[n - 1].puzzles.palette.map((c) => [c.rgb.join(','), c.num]));
  const svg = fs.readFileSync(path.join(D, String(n).padStart(2, '0') + '.svg'), 'utf8');
  return [...svg.matchAll(/<path[^>]*?fill:\s*rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)].map((m) => pal.get(`${m[1]},${m[2]},${m[3]}`)).filter((x) => x != null);
};
// Like a real session: whole colours finished in order, then one colour half done.
const paint = (n, share) => {
  const r = regions(n), out = [];
  for (let c = 0; c <= 60 && out.length < r.length * share; c++) r.forEach((x, i) => { if (x === c && out.length < r.length * share) out.push(i); });
  return { painted: out, completed: false };
};
const done = (n) => ({ painted: regions(n).map((_, i) => i), completed: true });
const store = {};
const put = (n, v) => { store[rows[n - 1].puzzles.id] = v; };
put(18, paint(18, 0.42)); put(20, paint(20, 0.15)); put(15, paint(15, 0.8));
for (const n of [19, 17, 13, 7, 4]) put(n, done(n));
fs.writeFileSync(path.join(__dirname, 'saved-progress.json'), JSON.stringify({ pnb_progress_v1: store, pnb_hide_painted_numbers: '1', pnb_zoom_hint_seen: '1', pnb_swatch_hint_seen: '1' }, null, 1));
for (const [id, v] of Object.entries(store)) console.log(rows.findIndex((r) => r.puzzles.id === id) + 1, v.painted.length, v.completed);
