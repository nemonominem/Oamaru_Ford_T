// temporary: crops of the 1920x1080 pictures side by side, as base64 JPEG in the log
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const b = await chromium.launch();
const u = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
const show = async (name, files, w, h, cw, ch, x, y, z) => {
  const p = await b.newPage({ viewport: { width: (cw * z + 4) * files.length, height: ch * z } });
  await p.setContent(`<body style="margin:0;display:flex;gap:4px;background:#f0f">${files.map((f) => `<div style="width:${cw * z}px;height:${ch * z}px;overflow:hidden;position:relative"><img src="${u(f)}" style="image-rendering:pixelated;position:absolute;width:${w * z}px;left:${-x * z}px;top:${-y * z}px"></div>`).join('')}</body>`);
  await p.waitForTimeout(500);
  const s = (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64');
  console.log(`SHOT-BEGIN ${name}`);
  for (let i = 0; i < s.length; i += 4000) console.log(s.slice(i, i + 4000));
  console.log(`SHOT-END ${name}`);
};
const d = 'refshots-output/hd/thames-n-0900';
await show('hd-crop', [`${d}-full.png`, `${d}-tiered.png`], 1920, 1080, 480, 270, 720, 380, 2);
for (const n of ['thames-n-0900', 'thames-n-1900', 'harbour-1700']) await show(n, [`refshots-output/${n}.png`], 960, 600, 960, 600, 0, 0, 1);
await b.close();
