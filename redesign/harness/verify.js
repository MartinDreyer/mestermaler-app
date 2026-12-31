// Runtime checks for the "Done when" list, against the real app in WebKit. Run: node redesign/harness/verify.js
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'); const { webkit } = require('@playwright/test');
const { open, id, rows, seed, BASE, PORT, ROOT, problems, sleep, paintEverything, ACTIVE } = require('./shoot.js');
const P = { width: 820, height: 1180 }, L = { width: 1180, height: 820 }; let failed = 0;
const say = (ok, text) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', text); };
const indices = (p) => p.evaluate(() => [...document.querySelectorAll('#pnb-svg path[data-painted="1"]')].map((e) => +e.dataset.pnbIndex).sort((a, b) => a - b));
const store = (p) => p.evaluate(() => localStorage.getItem('pnb_progress_v1'));
const go = async (p, n) => { await p.goto(`${BASE}?${n}#puzzle=${id(n)}`); await p.locator('#pnb-svg.show, .svgWrap.revealed').first().waitFor(); await sleep(300); };
const home = async (p) => { await p.goto(BASE); await p.locator('#menuHistoryStrip .menuHistoryItem').first().waitFor(); };
const words = (p) => p.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('body *')].filter((e) => !e.closest('script')).flatMap((e) => ['aria-label', 'alt', 'title', 'aria-description'].map((a) => e.getAttribute(a) || ''))].join(' | '));
(async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'tests/serve.js'), String(PORT)]); await sleep(500);
  const b = await webkit.launch();
  try {
    console.log('\n# Saved progress (Phase 0 fixture)'); let p = await open(b, P, seed); const saved = seed.pnb_progress_v1;
    for (let n = 1; n <= rows.length; n++) { const s = saved[id(n)]; if (!s) continue; await go(p, n);
      if (s.completed) say(await p.locator('.svgWrap.revealed').count() === 1, `#${n}: finished before, opens as finished`);
      else { const got = await indices(p); say(JSON.stringify(got) === JSON.stringify([...s.painted].sort((x, y) => x - y)), `#${n}: ${got.length} of ${s.painted.length} saved regions, same regions`); } }
    say(await store(p) === JSON.stringify(saved), 'stored value is byte-identical after opening all of them');

    console.log('\n# No spoilers'); p = await open(b, P, {}); await home(p); await p.locator('#menuArchiveBtn').click(); await p.locator('#archiveGrid .menuHistoryItem').nth(19).waitFor(); await p.locator('#archiveOverlay').evaluate(async (e) => { for (let y = 0; y < e.scrollHeight; y += 400) { e.scrollTop = y; await new Promise((r) => setTimeout(r, 150)); } });
    let text = await words(p); for (const n of [21, 18, 3]) { await go(p, n); text += await words(p); }
    const secret = rows.flatMap((r) => { const x = r.puzzles.paintings || {}; return [x.title, x.artist]; }).filter(Boolean);
    const leaks = [...new Set(secret.filter((s) => text.includes(s)))]; say(secret.length > 30 && !leaks.length, `${secret.length} titles/artists searched in all text and labels, found: ${leaks.join(', ') || 'none'}`);

    console.log('\n# Start, paint, leave, resume, finish'); const before = problems.length; p = await open(b, L, { pnb_swatch_hint_seen: '1', pnb_zoom_hint_seen: '1' }); await home(p);
    await p.locator('#menuTodayCard').click(); await p.locator('#pnb-svg.show').waitFor(); await sleep(1200);
    const spots = await p.evaluate(() => [...document.querySelectorAll('#pnb-svg path[data-painted="0"]')].map((e) => { const t = getPathLabel(e); return t && { n: e.dataset.colorNum, i: e.dataset.pnbIndex, r: t.getBoundingClientRect() }; }).filter((s) => s && s.n !== '-1' && s.r.width > 6).slice(0, 5).map((s) => ({ n: s.n, i: +s.i, x: s.r.x + s.r.width / 2, y: s.r.y + s.r.height / 2 })));
    const fill = (i) => p.evaluate((k) => document.querySelector(`#pnb-svg path[data-pnb-index="${k}"]`).dataset.painted, i);
    const wrong = await p.evaluate((n) => [...document.querySelectorAll('.swatch[data-num]')].find((e) => e.dataset.num !== n).dataset.num, spots[0].n);
    await p.locator(`.swatch[data-num="${wrong}"]`).click(); await sleep(400); await p.mouse.click(spots[0].x, spots[0].y); await sleep(200); say(await fill(spots[0].i) === '0', 'wrong colour does nothing');
    for (const s of spots) { await p.locator(`.swatch[data-num="${s.n}"]`).click(); await sleep(400); await p.mouse.click(s.x, s.y); await sleep(150); }
    const mine = await indices(p); say(spots.length === 5 && spots.every((s) => mine.includes(s.i)), `${spots.filter((s) => mine.includes(s.i)).length} of ${spots.length} regions painted by tapping swatch and region`);
    await p.locator('#homeBtn').click(); await p.locator('#menuTodayStatus').waitFor(); await p.waitForFunction(() => /%/.test(document.getElementById('menuTodayStatus').textContent)); say(true, `home says "${await p.locator('#menuTodayPlaque').innerText()}" and "${await p.locator('#menuTodayAction').innerText()}"`);
    await p.locator('#menuTodayCard').click(); await p.locator('#pnb-svg.show').waitFor(); say(JSON.stringify(await indices(p)) === JSON.stringify(mine), 'the same regions are painted after coming back');
    await paintEverything(p); await p.locator('.svgWrap.sActions').waitFor({ timeout: 30000 }); say(true, `finished; plaque: ${(await p.locator('.revealPlaque').innerText()).replace('\n', ' / ')}`);
    await p.locator('#toArchiveBtn').click(); await p.locator('#archiveGrid .menuHistoryItem').waitFor(); say(await p.locator('#archiveGrid .menuHistoryItem').count() === 1, '"Til arkivet" shows it among the finished');
    say(problems.length === before, `console errors: ${problems.slice(before).join('; ') || 'none'}`);

    console.log('\n# Network off'); const off = { offline: false }; p = await open(b, P, { pnb_swatch_hint_seen: '1' }, off); await home(p); await p.goto(`${BASE}#puzzle=${id(18)}`); await p.reload(); await p.locator('#pnb-svg.show').waitFor(); await p.goto(BASE + '?a'); await p.locator('.pic img.show').first().waitFor(); await p.waitForFunction(() => document.querySelectorAll('#menuOverlay .pic img.show').length >= 5); off.offline = true;
    await p.goto(BASE); await p.locator('#menuTodayStatus').waitFor(); await sleep(1500);
    const look = () => p.evaluate(async () => { await document.fonts.ready; return { fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')), broken: [...document.images].filter((i) => i.getAttribute('src') && i.complete && !i.naturalWidth).length, icons: [...document.querySelectorAll('use')].every((u) => document.querySelector(u.getAttribute('href'))), pics: document.querySelectorAll('#menuOverlay .pic img.show').length }; });
    let r = await look(); say(r.fonts.length >= 2 && !r.broken && r.icons && r.pics > 0, `home, seen before: ${JSON.stringify(r)}`); fs.mkdirSync(path.join(ROOT, 'redesign/after/offline'), { recursive: true }); await p.screenshot({ path: path.join(ROOT, 'redesign/after/offline/home.jpg'), type: 'jpeg', quality: 85 });
    await go(p, 18); say(await p.locator('#pnb-svg.show').count() === 1, 'a painting opened before opens offline'); await p.screenshot({ path: path.join(ROOT, 'redesign/after/offline/painting.jpg'), type: 'jpeg', quality: 85 });
    p = await open(b, P, {}, { offline: true }); await p.goto(BASE); await p.locator('#offlineOverlay.show').waitFor(); r = await look(); say(r.fonts.length >= 2 && !r.broken && r.icons, `first launch without network: ${JSON.stringify(r)}`);

    console.log('\n# Tap targets, text size, contrast'); p = await open(b, P, seed); const small = [], tiny = new Set(); const measure = async (where) => { const x = await p.evaluate(() => { const seen = (e) => { const s = getComputedStyle(e), q = e.getBoundingClientRect(); return s.visibility !== 'hidden' && q.width > 1 && !e.closest('[inert]') && !e.closest('#pnb-svg') && !e.closest('.splashOverlay'); }; return { small: [...document.querySelectorAll('button,a')].filter(seen).map((e) => [e.id || e.className || e.textContent, e.getBoundingClientRect()]).filter(([, q]) => q.width < 44 || q.height < 44).map(([n, q]) => `${n} ${Math.round(q.width)}x${Math.round(q.height)}`), tiny: [...document.querySelectorAll('body *')].filter((e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className) }; }); small.push(...x.small.map((s) => `${where}: ${s}`)); x.tiny.forEach((s) => tiny.add(s)); };
    await home(p); await measure('home'); await p.locator('#aboutBtn').click(); await sleep(400); await measure('om'); await p.locator('#aboutCloseBtn').click(); await p.locator('#menuArchiveBtn').click(); await sleep(600); await measure('archive'); await go(p, 18); await measure('studio'); await go(p, 19); await sleep(1800); await measure('reveal');
    say(!small.length, `controls under 44 px: ${small.join(', ') || 'none'}`); say(!tiny.size, `text under 13 px: ${[...tiny].join(', ') || 'none'}`);
    const css = fs.readFileSync(path.join(ROOT, 'app.css'), 'utf8'), lum = (n) => { const h = css.match(new RegExp(`--${n}: #(\\w{6})`))[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0); };
    for (const [f, g, min] of [['cream', 'wall', 4.5], ['cream', 'raised', 4.5], ['cream', 'raised-on', 4.5], ['cream', 'wood', 4.5], ['cream', 'wood-dark', 4.5], ['muted', 'wall', 4.5], ['muted', 'raised', 4.5], ['gold', 'wall', 4.5], ['ink', 'gold', 4.5], ['ink', 'brass-dark', 4.5], ['ink', 'brass-light', 4.5], ['ink', 'paper', 4.5], ['ink-soft', 'paper', 4.5], ['ink-soft', 'paper-light', 4.5], ['paper', 'wood', 4.5], ['ink', 'canvas', 4.5], ['line', 'canvas', 3], ['edge', 'wall', 3], ['edge', 'raised', 3], ['wood-edge', 'wood', 3], ['gold', 'raised-on', 3]]) { const [x, y] = [lum(f), lum(g)].sort((m, n) => n - m), c = (x + 0.05) / (y + 0.05); say(c >= min, `${f} on ${g}: ${c.toFixed(1)} (needs ${min})`); }

    console.log('\n# Storage: open every painting, then paint'); p = await open(b, P, {}); await home(p); for (let n = 1; n <= ACTIVE; n++) await go(p, n); await go(p, 21); const s0 = await store(p); await p.locator('#cheatBtn').click(); await sleep(400);
    const inPage = (await indices(p)).length, kept = JSON.parse(await store(p) || '{}')[id(21)]; const used = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k.replace(/(svg_text_|puzzle_|facts_da_|number_).*/, '$1*'), 0]).map(([k]) => [k, Object.keys(localStorage).filter((x) => x.startsWith(k.replace('*', ''))).reduce((s, x) => s + localStorage[x].length, 0)])));
    say(kept && kept.painted.length === inPage, `painted ${inPage}, saved ${kept ? kept.painted.length : 0}; characters stored: ${JSON.stringify(used)}`);
  } catch (e) { failed++; console.log('FAIL', e.message.split('\n').slice(0, 6).join('\n')); }
  finally { await b.close(); server.kill(); }
  console.log(`\nconsole/page errors in total: ${problems.length ? problems.join('\n') : 'none'}\n${failed ? failed + ' FAILED' : 'ALL PASSED'}`);
})();
