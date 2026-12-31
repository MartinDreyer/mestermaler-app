// Contact sheet: node sheet.js <out.jpg> <columnWidth> <images...>
const { webkit } = require('@playwright/test'); const fs = require('fs');
(async () => { const [out, w, ...f] = process.argv.slice(2); const b = await webkit.launch(); const p = await b.newPage({ viewport: { width: Math.min(6, f.length) * (+w + 8), height: 400 } });
  await p.setContent('<body style="margin:0;display:flex;align-items:flex-start;flex-wrap:wrap;gap:8px;background:#888">' + f.map((x) => `<img width=${w} src="data:image/jpeg;base64,${fs.readFileSync(x).toString('base64')}">`).join('')); await p.waitForTimeout(500);
  await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 80 }); await b.close(); })();
