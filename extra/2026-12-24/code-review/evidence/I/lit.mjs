import { readFileSync } from 'node:fs';
const R = await import('./repo/src/sim/railway.ts');
const H = await import('./repo/src/sim/harbourRail.ts');
const { SHUNTER_BOXES, SHUNTER_REAR_REACH } = await import('./repo/src/sim/railStock.ts');
const { sMin, sMax } = H.shunterRange(false);
const harbour = []; for (let s = sMin - SHUNTER_REAR_REACH; s <= sMax + SHUNTER_BOXES[0].front; s += 0.25) harbour.push(H.harbourRailAt(s));
const pts = [...R.MAIN_LINE.points(0.25), ...R.HARBOUR_LINK.points(0.25), ...harbour];
const d = (x, z) => Math.min(...pts.map((p) => Math.hypot(p.x - x, p.z - z)));
for (const f of ['oamaruTraffic.ts', 'oamaruWorld.ts', 'passengers.ts', 'errands.ts', 'historicalBuildings.ts']) {
  const lines = readFileSync(`./repo/src/sim/${f}`, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/x: (-?\d+(?:\.\d+)?),\s*(?:y: -?[\d.]+,\s*)?z: (-?\d+(?:\.\d+)?)/g)) {
      const dist = d(+m[1], +m[2]);
      if (dist < 2.2) console.log(`${f}:${i + 1} d=${dist.toFixed(2)} ${line.trim().slice(0, 150)}`);
    }
    for (const m of line.matchAll(/\[(-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)[,\]]/g)) {
      const dist = d(+m[1], +m[2]);
      if (dist < 2.2) console.log(`${f}:${i + 1} [pair] d=${dist.toFixed(2)} ${line.trim().slice(0, 150)}`);
    }
    for (const m of line.matchAll(/position\.set\((-?\d+(?:\.\d+)?), [^,]+, (-?\d+(?:\.\d+)?)\)/g)) {
      const dist = d(+m[1], +m[2]);
      if (dist < 2.2) console.log(`${f}:${i + 1} [pos] d=${dist.toFixed(2)} ${line.trim().slice(0, 150)}`);
    }
  });
}
