// Simplified number outlines from the puzzle's own data (proof of concept for the archive).
// Groups the 24 colours into a few tones, smooths the shapes, and draws only the borders between tones.
const fs = require('fs'), path = require('path'); const { webkit } = require('@playwright/test');
const D = path.join(__dirname, 'data'), OUT = path.join(__dirname, '../assets/thumbs');
const rows = JSON.parse(fs.readFileSync(path.join(D, 'schedule.json'))), saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'saved-progress.json'))).pnb_progress_v1;
(async () => {
  const b = await webkit.launch(), p = await b.newPage(); await p.setContent('<canvas id=c></canvas>');
  for (const [n, W] of [[21, 640], [20, 420], [18, 420], [16, 420], [15, 420], [14, 420], [12, 420], [11, 420]]) {
    const svg = fs.readFileSync(path.join(D, `${n}.svg`), 'utf8'), z = rows[n - 1].puzzles;
    const [, w, h] = svg.match(/width="([\d.]+)" height="([\d.]+)"/).map(Number);
    const pal = new Set(z.palette.map((c) => c.rgb.join(',')));
    const reg = [...svg.matchAll(/<path[^>]*? d="([^"]+)"[^>]*?fill:\s*rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]]]).filter((r) => pal.has(r[1].join(',')));
    const done = (saved[z.id] || { painted: [] }).painted;
    const t0 = Date.now();
    const url = await p.evaluate(({ reg, done, w, h, W, pal }) => {
      const S = 2, cw = W * S, ch = Math.round(cw * h / w), c = document.getElementById('c'); c.width = cw; c.height = ch;
      const x = c.getContext('2d', { willReadFrequently: true });
      const L = (r) => 0.3 * r[0] + 0.59 * r[1] + 0.11 * r[2], K = 6;
      const lum = pal.map(L).sort((a, b) => a - b);
      let cen = Array.from({ length: K }, (_, i) => lum[Math.floor((i + 0.5) * lum.length / K)]);
      const near = (l) => cen.reduce((q, v, i) => Math.abs(v - l) < Math.abs(cen[q] - l) ? i : q, 0);
      for (let k = 0; k < 12; k++) cen = cen.map((v, i) => { const m = lum.filter((l) => near(l) === i); return m.length ? m.reduce((a, b) => a + b) / m.length : v; });
      const paths = reg.map((r) => new Path2D(r[0])), k = cw / w; x.lineJoin = 'round';
      const paint = (set, col) => { x.setTransform(k, 0, 0, k, 0, 0); x.lineWidth = 2.5 / k; for (const i of set) { x.fillStyle = x.strokeStyle = col(i); x.fill(paths[i]); x.stroke(paths[i]); } x.setTransform(1, 0, 0, 1, 0, 0); };
      const all = reg.map((_, i) => i);
      paint(all, (i) => `rgb(${near(L(reg[i][1])) * 40},0,0)`);
      const px = x.getImageData(0, 0, cw, ch).data, N = cw * ch; const lab = new Uint8Array(N); for (let i = 0; i < N; i++) lab[i] = Math.round(px[i * 4] / 40);
      const best = new Float32Array(N).fill(-1), out = new Uint8Array(N), R = Math.round(cw / 130);
      const blur = (a, dx, n, m, dy) => { const o = new Float32Array(N); for (let j = 0; j < m; j++) { let s = 0; const at = (i) => a[j * dy + Math.min(n - 1, Math.max(0, i)) * dx]; for (let i = -R; i <= R; i++) s += at(i); for (let i = 0; i < n; i++) { o[j * dy + i * dx] = s; s += at(i + R + 1) - at(i - R); } } return o; };
      for (let g = 0; g < K; g++) { let a = Float32Array.from(lab, (v) => +(v === g)); for (let q = 0; q < 2; q++) { a = blur(a, 1, cw, ch, cw); a = blur(a, cw, ch, cw, 1); } for (let i = 0; i < N; i++) if (a[i] > best[i]) { best[i] = a[i]; out[i] = g; } }
      x.fillStyle = '#FBF6E9'; x.fillRect(0, 0, cw, ch);
      if (done.length) paint(done, (i) => `rgb(${reg[i][1]})`);
      const im = x.getImageData(0, 0, cw, ch), r = Math.max(1, Math.round(cw / 520)), edge = new Uint8Array(N);
      for (let j = 1; j < ch - 1; j++) for (let i = 1; i < cw - 1; i++) { const q = j * cw + i; if (out[q] !== out[q + 1] || out[q] !== out[q + cw]) for (let a = -r; a <= r; a++) for (let b2 = -r; b2 <= r; b2++) if (a * a + b2 * b2 <= r * r + 1) { const u = (j + a) * cw + i + b2; if (u >= 0 && u < N) edge[u] = 1; } }
      const isDone = new Uint8Array(N); if (done.length) { paint(all, () => 'rgb(0,0,0)'); paint(done, () => 'rgb(255,0,0)'); const m = x.getImageData(0, 0, cw, ch).data; for (let i = 0; i < N; i++) isDone[i] = m[i * 4] > 127; }
      for (let i = 0; i < N; i++) if (edge[i] && !isDone[i]) { im.data[i * 4] = 122; im.data[i * 4 + 1] = 110; im.data[i * 4 + 2] = 88; }
      x.putImageData(im, 0, 0);
      const o = document.createElement('canvas'); o.width = W; o.height = Math.round(W * h / w); const y = o.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, cw * .012, ch * .012, cw * .976, ch * .976, 0, 0, o.width, o.height); return o.toDataURL('image/png');
    }, { reg, done, w, h, W, pal: z.palette.map((c) => c.rgb) });
    fs.writeFileSync(path.join(OUT, `${n}.png`), Buffer.from(url.split(',')[1], 'base64')); console.log(n, Date.now() - t0, 'ms', w, h);
  }
  await b.close();
})();
