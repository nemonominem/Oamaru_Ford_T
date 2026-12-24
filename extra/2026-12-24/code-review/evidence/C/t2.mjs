const RI = await import('/home/user/review-main/src/sim/roadIslands.ts');
const CP = await import('/home/user/review-main/src/sim/circuitPath.ts');
const T = await import('/home/user/review-main/src/sim/terrain.ts');
const M = await import('/home/user/review-main/src/sim/troopersMemorial.ts');
console.log('islands', RI.islandsOnCircuit(), 'len', CP.TOTAL_CIRCUIT_LEN, 'half', M.TROOPERS_MEMORIAL.half);
const isl = RI.islandsOnCircuit()[0];
for (let d = -60; d <= 40; d += 5) {
  const p = CP.sampleCircuitLoop(isl.dist + d, 0);
  const l = CP.sampleCircuitLoop(isl.dist + d, -3.95);
  const r = CP.sampleCircuitLoop(isl.dist + d, 3.95);
  console.log(d, 'c', p.x.toFixed(1), p.z.toFixed(1), 'f', p.fx.toFixed(2), p.fz.toFixed(2), 'n', p.nx.toFixed(2), p.nz.toFixed(2), 'lo', l.x.toFixed(1), l.z.toFixed(1), 'hi', r.x.toFixed(1), r.z.toFixed(1), 'fp lo/hi', T.isOnFootpath(l.x, l.z), T.isOnFootpath(r.x, r.z));
}
for (const rad of [0.4, 1, 1.55, 1.75]) console.log('keepOut r', rad, RI.laneKeepOut(isl.dist - 10, rad));
