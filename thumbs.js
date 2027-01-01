// Small previews of unfinished paintings, drawn from the puzzle's own data:
// the 24 colours are grouped into a few tones, the shapes are smoothed, and only
// the borders between tones are drawn. Regions already painted keep their colour.
//
// One picture is made at a time, in slices of a few milliseconds, so scrolling
// stays smooth. Results are kept in IndexedDB. Never in localStorage, which holds
// the user's saved progress and has little room.
window.PnbThumbs = (function () {
  const VERSION = 1;
  const SLICE_MS = 7;
  const TONES = 6;
  let sliceStart = 0;

  // While held, the drawing under way waits at its next pause.
  let held = null;
  let letGo = () => {};
  function hold(on) {
    if (on && !held) held = new Promise((resolve) => { letGo = resolve; });
    if (!on) { held = null; letGo(); }
  }

  async function breathe() {
    while (held) await held;
    if (performance.now() - sliceStart < SLICE_MS) return;
    await new Promise((resolve) => setTimeout(resolve));
    sliceStart = performance.now();
  }

  // --- cache ---
  let dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open('pnb_thumbs', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('thumbs');
          req.onsuccess = () => resolve(req.result);
          req.onerror = req.onblocked = () => resolve(null);
        } catch (_e) { resolve(null); }
      });
    }
    return dbPromise;
  }
  async function store(mode, run) {
    const conn = await db();
    if (!conn) return null;
    return new Promise((resolve) => {
      try {
        const req = run(conn.transaction('thumbs', mode).objectStore('thumbs'));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_e) { resolve(null); }
    });
  }

  // --- drawing ---
  const lightness = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];

  function toneCentres(palette) {
    const l = palette.map((c) => lightness(c.rgb)).sort((a, b) => a - b);
    let centres = Array.from({ length: TONES }, (_, i) => l[Math.floor((i + 0.5) * l.length / TONES)]);
    for (let round = 0; round < 12; round++) {
      centres = centres.map((v, i) => {
        const own = l.filter((x) => nearest(centres, x) === i);
        return own.length ? own.reduce((a, b) => a + b) / own.length : v;
      });
    }
    return centres;
  }
  function nearest(centres, v) {
    let best = 0;
    for (let i = 1; i < centres.length; i++) if (Math.abs(centres[i] - v) < Math.abs(centres[best] - v)) best = i;
    return best;
  }

  // Box blur of `src` along one axis.
  function blur(src, count, step, lines, lineStep, radius) {
    const out = new Float32Array(src.length);
    for (let line = 0; line < lines; line++) {
      const base = line * lineStep;
      const at = (i) => src[base + Math.min(count - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < count; i++) {
        out[base + i * step] = sum;
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    return out;
  }

  // regions: [{ d, rgb }] in the app's own order. painted: indexes into it.
  async function draw({ regions, palette, painted, width, height, longSide, paper, line }) {
    sliceStart = performance.now();
    const scale = (longSide * 1.5) / Math.max(width, height);
    const w = Math.round(width * scale), h = Math.round(height * scale), n = w * h;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.lineJoin = 'round';
    // WebKit saves drawing up and does it all when pixels are read: over 200 ms in one go, in which no tap
    // is answered. Reading one pixel now and then has it done in pieces, so that `breathe` sees the time.
    const carryOut = () => ctx.getImageData(0, 0, 1, 1);
    const shapes = [];
    for (const r of regions) { shapes.push(new Path2D(r.d)); await breathe(); }
    const fill = async (indexes, colour) => {
      let waiting = 0;
      for (const i of indexes) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.lineWidth = 2.5 / scale;
        ctx.fillStyle = ctx.strokeStyle = colour(i);
        ctx.fill(shapes[i]); ctx.stroke(shapes[i]);
        if (++waiting % 8 === 0) carryOut();
        await breathe();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    const all = regions.map((_, i) => i);

    // 1. Which tone is each pixel?
    const centres = toneCentres(palette);
    await fill(all, (i) => `rgb(${nearest(centres, lightness(regions[i].rgb)) * 40},0,0)`);
    let px = ctx.getImageData(0, 0, w, h).data;
    await breathe();
    const best = new Float32Array(n).fill(-1), tone = new Uint8Array(n), radius = Math.max(2, Math.round(w / 130));
    for (let g = 0; g < TONES; g++) {
      let mask = new Float32Array(n);
      for (let i = 0; i < n; i++) mask[i] = Math.round(px[i * 4] / 40) === g ? 1 : 0;
      await breathe();
      for (let pass = 0; pass < 2; pass++) {
        mask = blur(mask, w, 1, h, w, radius); await breathe();
        mask = blur(mask, h, w, w, 1, radius); await breathe();
      }
      for (let i = 0; i < n; i++) if (mask[i] > best[i]) { best[i] = mask[i]; tone[i] = g; }
      await breathe();
    }

    // 2. Where has the user painted?
    let done = null;
    if (painted.length) {
      ctx.clearRect(0, 0, w, h);
      await fill(all, () => 'rgb(0,0,0)');
      await fill(painted, () => 'rgb(255,0,0)');
      px = ctx.getImageData(0, 0, w, h).data;
      done = new Uint8Array(n);
      for (let i = 0; i < n; i++) done[i] = px[i * 4] > 127 ? 1 : 0;
      await breathe();
    }

    // 3. Paper, painted regions, then the borders between tones.
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);
    if (painted.length) await fill(painted, (i) => `rgb(${regions[i].rgb})`);
    ctx.fillStyle = line;
    const dot = Math.max(2, Math.round(longSide / 230));
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if ((tone[i] !== tone[i + 1] || tone[i] !== tone[i + w]) && !(done && done[i])) ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
      }
      if (y % 16 === 0) carryOut();
      await breathe();
    }

    // Crop a hair off each side: the regions' outer edge is a little uneven.
    const out = document.createElement('canvas'), cut = 0.012;
    out.width = Math.round(w / 1.5); out.height = Math.round(h / 1.5);
    const octx = out.getContext('2d');
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(canvas, w * cut, h * cut, w * (1 - 2 * cut), h * (1 - 2 * cut), 0, 0, out.width, out.height);
    const url = out.toDataURL('image/png');
    canvas.width = canvas.height = out.width = out.height = 0; // hand the memory back at once (WebKit)
    return url;
  }

  // --- public ---
  let queue = Promise.resolve();

  // Resolves to { url, total, ratio } or null. `load` fetches and reads the puzzle only when nothing is cached.
  async function get({ id, painted, longSide, paper, line }, load) {
    const key = `${id}:${longSide}`;
    const cached = await store('readonly', (s) => s.get(key));
    if (cached && cached.version === VERSION && cached.count === painted.length) return cached;
    const job = queue.then(async () => {
      const puzzle = await load();
      const url = await draw({ ...puzzle, painted, longSide, paper, line });
      const entry = { version: VERSION, count: painted.length, url, total: puzzle.regions.length, ratio: puzzle.width / puzzle.height };
      await store('readwrite', (s) => s.put(entry, key));
      return entry;
    });
    queue = job.catch(() => {});
    return job;
  }

  return { get, hold };
})();
