// Draws the app icons and launch images from assets/logo/mark.svg. Run from the repo root.
const { webkit } = require('@playwright/test'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const WALL = '#16211C', mark = fs.readFileSync('assets/logo/mark.svg', 'utf8'), bare = mark.replace(/<circle[^>]*>/g, '');
const font = fs.readFileSync('assets/fonts/josefin-sans.woff2').toString('base64');
const png = (file) => execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]).toString().match(/\d+(?=\s*$|\s*\n)/g).slice(-2).map(Number);
(async () => {
  const b = await webkit.launch(), p = await b.newPage();
  const draw = async (file, w, h, body, clear) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font});font-weight:100 700}html,body{margin:0;height:100%;background:${clear ? 'transparent' : WALL}}body{display:flex;flex-direction:column;align-items:center;justify-content:center}svg{display:block;flex:none}</style>${body}`); await p.evaluate(() => document.fonts.load('500 20px B')); await p.waitForTimeout(60); await p.screenshot({ path: file, omitBackground: !!clear }); };
  const sized = (svg, px) => svg.replace('<svg ', `<svg width="${px}" height="${px}" `);
  // Same place and size as the splash in the app, still without paint; the app then adds the three dabs.
  const splash = (w, h) => { const u = Math.max(w, h) / 1194; return `${sized(bare, 150 * u)}<div style="margin-top:${30 * u}px;font:500 ${28 * u}px/1 B;position:relative;top:.1em;letter-spacing:.24em;margin-right:-.24em;color:#D2A84E">MESTERMALER</div>`; };
  const X = 'ios/App/App/Assets.xcassets';
  await draw(`${X}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, sized(mark, 800));
  for (const n of ['', '-1', '-2']) await draw(`${X}/Splash.imageset/splash-2732x2732${n}.png`, 2732, 2732, splash(2732, 2732));
  const R = 'android/app/src/main/res';
  for (const dir of fs.readdirSync(R)) for (const f of fs.readdirSync(path.join(R, dir)).filter((x) => x.endsWith('.png'))) {
    const file = path.join(R, dir, f), [w, h] = png(file);
    if (f === 'splash.png') await draw(file, w, h, splash(w, h));
    else if (f === 'ic_launcher_foreground.png') await draw(file, w, h, sized(mark, w * 0.54), true); // inside the adaptive icon's safe zone
    else if (f === 'ic_launcher_round.png') await draw(file, w, h, `<div style="width:${w}px;height:${h}px;border-radius:50%;background:${WALL};display:grid;place-items:center">${sized(mark, w * 0.66)}</div>`, true);
    else await draw(file, w, h, `<div style="width:${w}px;height:${h}px;border-radius:20%;background:${WALL};display:grid;place-items:center">${sized(mark, w * 0.76)}</div>`, true);
  }
  await b.close();
})();
