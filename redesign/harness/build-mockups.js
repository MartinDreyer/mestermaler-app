// Builds redesign/mockups/{home,painting}.html from real puzzle data. node redesign/harness/build-mockups.js [a|b|c]
const fs = require('fs'), path = require('path'); const R = path.join(__dirname, '..'), D = path.join(__dirname, 'data');
const rows = JSON.parse(fs.readFileSync(path.join(D, 'schedule.json'))), saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'saved-progress.json'))).pnb_progress_v1;
const I = { back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', stat: 'M5 20v-7M12 20V4M19 20v-11', num: 'M4 6h16v12H4zM8.5 9.5v5M13 9.5h3v2.2l-3 2.8h3', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', bulb: 'M9 18h6M10 21h4M8.5 14.5A6 6 0 1 1 15.500 14.500C14.700 15.300 14.500 16 14.500 18H9.500C9.500 16 9.300 15.300 8.500 14.500Z', check: 'M5 12.5l4.500 4.500L19 7.500' };
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const mark = { a: 'a-sekstallet', b: 'b-ettallet', c: 'c-firtallet' };
const page = (t, css, body) => `<!DOCTYPE html><html lang="da"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${t}</title><link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="${css}.css"><body>${body}</body></html>`;
const frame = (n, img, alt) => `<span class="fr ${['gilt-thin', 'dark', 'gilt-broad', 'oak'][n % 4]}"><i><i><i><span class="mat"><img src="${img}" alt="${alt}"></span></i></i></i></span>`;
const card = (n) => { const z = rows[n - 1].puzzles, s = saved[z.id], fin = s && s.completed;
  const tot = [...fs.readFileSync(path.join(D, `${n}.svg`), 'utf8').matchAll(/<path/g)].length;
  const st = s ? `${Math.round(100 * s.painted.length / tot)} % malet` : 'Ikke startet';
  return `<button class="card">${frame(n, fin ? `../harness/data/${n}.thumb.jpg` : `../assets/thumbs/${n}.png`, '')}<div class="plaque">${fin ? `<b>${z.paintings.title.replace(', Sunlight on the Floor', '…')}</b>${z.paintings.artist}` : `Nr. ${n} · ${st}`}</div></button>`; };
const lamp = `<svg class="lamp" viewBox="0 0 190 34" fill="none" aria-hidden="true"><path d="M95 34V14" stroke="#8a6a32" stroke-width="5"/><rect x="20" y="4" width="150" height="13" rx="6.500" fill="#b98f42"/><rect x="24" y="5.500" width="142" height="3" rx="1.500" fill="#ecd08a"/><rect x="32" y="16" width="126" height="3" rx="1.500" fill="#fff1c9"/></svg>`;
const ad = '<div class="ad"><span>Annonce (AdMob, 728 × 90)</span></div>';
for (const k of ['a', 'b', 'c']) fs.writeFileSync(path.join(R, 'mockups', k === 'a' ? 'home.html' : `home-${k}.html`), page('MesterMaler – forside', 'home', `<main class="screen">
<div class="logo"><img src="../assets/logo/${mark[k]}.svg" alt=""><span class="word">MesterMaler</span></div>
<div class="wallgrid"><section class="hero"><div class="light"></div>${lamp}${frame(2, '../assets/thumbs/21.png', '')}<div class="plaque">Nr. 21 · Ikke startet</div><button class="cta">Begynd</button></section>
<section><h2>Et nyt billede tilføjes hver uge</h2><div class="row">${[20, 19, 18, 17, 16, 15].map(card).join('')}</div>
<div class="foot"><button class="arch">Gå til arkivet ${ic('next')}</button><button class="om">Om</button></div></section></div>${ad}</main>`));

// Painting: number 18 at 42 %, colour 20 selected.
const n = 18, z = rows[n - 1].puzzles, pal = new Map(z.palette.map((c) => [c.rgb.join(','), c.num])), done = new Set(saved[z.id].painted), tot = {}, got = {}; let i = -1;
let svg = fs.readFileSync(path.join(D, `${n}.svg`), 'utf8').replace(/<\?xml.*?\?>/, '');
const [, w, h] = svg.match(/width="([\d.]+)" height="([\d.]+)"/).map(Number);
svg = svg.replace(/<svg width="[\d.]+" height="[\d.]+"/, `<svg viewBox="0 0 ${w} ${h}"`).replace(/(<path[^>]*? style=")fill:\s*rgb\((\d+),\s*(\d+),\s*(\d+)\);[^"]*("><\/path>)(<g class="label")?/g, (m, a, r, g, b, e, l) => { const c = pal.get(`${r},${g},${b}`); if (c == null) return m; i++; tot[c] = (tot[c] || 0) + 1; const d = done.has(i); if (d) got[c] = (got[c] || 0) + 1; return `${a}fill:${d ? `rgb(${r},${g},${b})` : '#fff'};stroke:${d ? `rgb(${r},${g},${b})` : '#8f8672'};stroke-width:1.500px${e}${l ? l + (d ? ' display="none"' : '') : ''}`; });
const blobs = ['M30 4C46 1 60 12 59 28 58 44 47 53 31 52 14 52 2 43 3 27 4 13 14 6 30 4Z', 'M27 5C44 2 58 9 60 24 61 41 48 50 34 53 18 55 4 46 3 30 2 16 12 8 27 5Z', 'M34 3C49 4 60 15 58 31 57 46 43 54 28 52 12 51 1 41 4 25 6 11 19 3 34 3Z'];
const dab = (c, cls = 'd') => { const f = `rgb(${c.rgb})`; return `<svg class="${cls}" viewBox="0 0 62 56" aria-hidden="true"><path d="${blobs[c.num % 3]}" fill="${f}" stroke="#2A262040" stroke-width="1"/><path d="M15 17C20 11 28 9 36 10" stroke="#fff" stroke-opacity=".32" stroke-width="3.500" stroke-linecap="round" fill="none"/></svg>`; };
const left = (c) => (tot[c.num] || 0) - (got[c.num] || 0), P = [...z.palette].sort((a, b) => (left(a) === 0) - (left(b) === 0) || a.num - b.num), sel = P.find((c) => c.num === 20);
fs.writeFileSync(path.join(R, 'mockups/painting.html'), page('MesterMaler – maleskærm', 'painting', `<main class="screen">
<header class="bar"><button class="ib" aria-label="Tilbage til menuen">${ic('back')}</button><span class="nr">Nr. ${n}</span><div class="prog"><span class="track"><i></i></span><span>42 %</span></div><button class="ib on" aria-pressed="true" aria-label="Vis fremgangslinje">${ic('stat')}</button><button class="ib" aria-pressed="false" aria-label="Skjul tal på malede felter">${ic('num')}</button></header>
<svg class="easel" id="easel" aria-hidden="true"></svg><div class="canvas" style="--ar:${w}/${h}">${svg}</div>
<section class="tray"><div class="head"><div class="sel"><span class="big">${dab(sel)}</span><span><b>${sel.num}</b><small>${left(sel)} tilbage</small></span></div>
<div class="tools"><button class="hint">${ic('bulb')}Hint<em>3</em></button><div class="pill"><button class="ib" aria-label="Zoom ud">${ic('minus')}</button><button class="ib" aria-label="Nulstil zoom">${ic('fit')}</button><button class="ib" aria-label="Zoom ind">${ic('plus')}</button></div></div></div>
<div class="paper"><div class="grid">${P.map((c) => `<button class="sw${left(c) ? '' : ' done'}${c === sel ? ' on' : ''}" aria-label="Farve ${c.num}">${dab(c)}<b>${c.num}</b>${left(c) ? `<small>${left(c)}</small>` : `<span class="ok">${ic('check')}</span>`}</button>`).join('')}</div><span class="scroll"></span></div></section>${ad}</main>
<script>
// Drawn easel: two legs, a mast and a ledge, placed from the canvas so it follows any painting.
const c=document.querySelector('.canvas').getBoundingClientRect(),H=innerHeight-60,m=c.left+c.width/2,b=c.bottom-60,t=c.top-60,W='#4A3425',e=document.getElementById('easel');
e.style.cssText='width:100%;height:'+H+'px';const leg=(x1,x2,w)=>'<path d="M'+x1+' -10L'+x2+' '+H+'" stroke="#0c1410" stroke-width="'+(w+5)+'"/><path d="M'+x1+' -10L'+x2+' '+H+'" stroke="'+W+'" stroke-width="'+w+'"/>';
e.innerHTML='<g opacity=".8">'+leg(m-c.width*.42,m-c.width*.62,20)+leg(m+c.width*.42,m+c.width*.62,20)+leg(m,m,26)+'</g><rect x="'+(m-c.width/2-46)+'" y="'+(b-1)+'" width="'+(c.width+92)+'" height="15" rx="3" fill="#5d4330" stroke="#0c1410" stroke-width="2"/><rect x="'+(m-c.width/2-44)+'" y="'+b+'" width="'+(c.width+88)+'" height="3" fill="#83624a"/>';
</script>`));
