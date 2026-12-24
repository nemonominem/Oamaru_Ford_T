import { raceStart } from './race.mjs';
import { loadRapier, createRapierWorld } from '../../src/sim/contacts/rapierWorld.ts';
await loadRapier();
const r = await raceStart(createRapierWorld, 'rammer', Number(process.argv[2]), 200, true);
const m = /^(\w+) (\d) at ([\d.]+)/.exec(r.rivalInTrainWhat);
console.log(`PROBE ${process.argv[3]} seed ${r.seed}: ${r.ranOver.toFixed(2)} s, ${r.rivalInTrainWhat}; in wall ${r.insideStatic.toFixed(3)} shoved ${r.shovedInside.toFixed(3)} (${r.shovedInsideWhat}) car in train ${r.insideTrain.toFixed(3)}; stops ${r.rivals.map((v) => v.longestStopS)} went ${r.rivals.map((v) => v.wentM)}`);
if (m && r.ranOver > 0 && m[1] === 'car') {
  const w = 3 + 2 * r.rivals.length, at = Math.round(m[3] * 10);
  for (let k = Math.max(0, at - 60); k < at + 6; k += 2)
    console.log(`TRACE ${process.argv[3]} ${r.seed} ${(k / 10).toFixed(1)} s car ${r.trace[k * w].toFixed(1)} ${r.trace[k * w + 1].toFixed(1)} him ${r.trace[k * w + 3 + 2 * m[2]].toFixed(1)} ${r.trace[k * w + 4 + 2 * m[2]].toFixed(1)}`);
}
