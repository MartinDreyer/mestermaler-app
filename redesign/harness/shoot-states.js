// The less common states, with selectors that exist both before and after the redesign: node shoot-states.js <outDir>
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'); const { webkit } = require('@playwright/test');
const { open, id, seed, BASE, PORT, ROOT, sleep, ACTIVE } = require('./shoot.js'); const OUT = path.resolve(process.argv[2]);
(async () => { const server = spawn(process.execPath, [path.join(ROOT, 'tests/serve.js'), String(PORT)]); await sleep(500); const b = await webkit.launch();
  try { for (const [name, v] of [['portrait', { width: 820, height: 1180 }], ['landscape', { width: 1180, height: 820 }]]) {
    fs.mkdirSync(path.join(OUT, name), { recursive: true });
    const at = async (file, hash, wait, state, act) => { const p = await open(b, v, seed, state); await p.goto(BASE + hash, { waitUntil: 'commit' }); await sleep(wait); if (act) { await p.evaluate(act); await sleep(700); } await p.screenshot({ path: path.join(OUT, name, file + '.jpg'), type: 'jpeg', quality: 85 }); console.log(name, file); await p.context().close(); };
    await at('00-splash', '', 1500, { firstBoot: true });
    await at('03b-loading', '', 2500, { slowSvg: true }, () => document.getElementById('menuTodayCard').click());
    await at('10b-photo-missing-painted-version', `#puzzle=${id(19)}`, 6000, { noPhoto: true });
    await at('10c-picture-could-not-be-fetched', `#puzzle=${id(19)}`, 6000, { noPhoto: true, noSvg: true });
    await at('13-no-current-painting', '', 6000, { noActive: true });
    await at('14-error', '', 4000, {}, () => showProductionError('LOAD_PUZZLE_FAILED'));
  } } finally { await b.close(); server.kill(); } })();
