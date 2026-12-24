import { readFileSync } from 'node:fs';
const R = await import('./repo/src/sim/railway.ts');
const H = await import('./repo/src/sim/harbourRail.ts');
const { SHUNTER_BOXES, SHUNTER_REAR_REACH } = await import('./repo/src/sim/railStock.ts');
const { sMin, sMax } = H.shunterRange(false);
const harbour = []; for (let s = sMin - SHUNTER_REAR_REACH; s <= sMax + SHUNTER_BOXES[0].front; s += 0.25) harbour.push(H.harbourRailAt(s));
const pts = [...R.MAIN_LINE.points(0.25), ...R.HARBOUR_LINK.points(0.25), ...harbour];
const d = (x, z) => Math.min(...pts.map((p) => Math.hypot(p.x - x, p.z - z)));
const segD = (x1, z1, x2, z2) => { let m = 1e9; const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.25) + 1; for (let i = 0; i <= n; i++) m = Math.min(m, d(x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n)); return m; };
for (const f of ['oamaruTraffic.ts', 'oamaruWorld.ts', 'circuitDriving.ts', 'terrain.ts']) {
  const lines = readFileSync(`./repo/src/sim/${f}`, 'utf8').split('\n');
  lines.forEach((line, i) => {
    let m = line.match(/x1: (-?[\d.]+), z1: (-?[\d.]+), x2: (-?[\d.]+), z2: (-?[\d.]+)/);
    if (m) { const dist = segD(+m[1], +m[2], +m[3], +m[4]); if (dist < 2.3) console.log(`${f}:${i + 1} route d=${dist.toFixed(2)} ${line.trim().slice(0, 140)}`); }
    for (const mm of line.matchAll(/(?:cx|homeX|baseX|px|ax|bx|wx|sx): (-?\d+(?:\.\d+)?),\s*(?:cz|homeZ|baseZ|pz|az|bz|wz|sz): (-?\d+(?:\.\d+)?)/g)) {
      const dist = d(+mm[1], +mm[2]); if (dist < 4) console.log(`${f}:${i + 1} d=${dist.toFixed(2)} ${line.trim().slice(0, 140)}`);
    }
  });
}
