// A hand COPY of the sheep step in src/sim/oamaruTraffic.ts 4750-4831 (101605c), to try cases the tests do not. Not the real code.
const F = await import('./repo/src/sim/sheepFlock.ts');
const damp = (x, y, l, dt) => x + (y - x) * (1 - Math.exp(-l * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sad = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const make = () => F.SHEEP_SPOTS.map((sp, idx) => ({ ...sp, homeX: sp.x, homeZ: sp.z, vx: 0, vz: 0, panicTimer: 0, scatterBias: ((idx % 3) - 1) * 0.38, moved: 0 }));
function step(list, dt, p) {
  for (const sh of list) {
    const d = Math.hypot(p.x - sh.x, p.z - sh.z);
    if ((d < 34 && p.bad > 0.08) || (d < 35 && p.horn) || (d < 28 && p.speed > 6) || (d < 28 && p.surface === 'grass' && p.speed > 1.8) || d < 13.5) sh.panicTimer = Math.max(sh.panicTimer, 4.4);
  }
  for (const a of list) if (a.panicTimer > 3.2) for (const b of list) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 12) b.panicTimer = Math.max(b.panicTimer, 3.8);
  for (const sh of list) {
    if (sh.panicTimer > 0) sh.panicTimer = Math.max(0, sh.panicTimer - dt);
    if (sh.panicTimer > 0) {
      const a = Math.atan2(sh.x - p.x, sh.z - p.z) + sh.scatterBias;
      let dx = Math.sin(a), dz = Math.cos(a);
      if (sh.x < sh.minX + 2.5) dx += 0.9; if (sh.x > sh.maxX - 2.5) dx -= 0.9;
      if (sh.z < sh.minZ + 2.5) dz += 0.9; if (sh.z > sh.maxZ - 2.5) dz -= 0.9;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const v = sh.panicTimer > 1.2 ? 5.3 : 3.2;
      sh.vx = damp(sh.vx, dx * v, 6, dt); sh.vz = damp(sh.vz, dz * v, 6, dt);
    } else {
      const hx = sh.homeX - sh.x, hz = sh.homeZ - sh.z, hd = Math.hypot(hx, hz);
      if (hd > 5) { sh.vx = damp(sh.vx, hx / hd * 1.1, 3, dt); sh.vz = damp(sh.vz, hz / hd * 1.1, 3, dt); }
      else { sh.vx = damp(sh.vx, 0, 5, dt); sh.vz = damp(sh.vz, 0, 5, dt); }
    }
    const fx = sh.x, fz = sh.z;
    sh.x = clamp(sh.x + sh.vx * dt, sh.minX, sh.maxX); sh.z = clamp(sh.z + sh.vz * dt, sh.minZ, sh.maxZ);
    const sp = Math.hypot(sh.vx, sh.vz);
    if (sp > 0.25) sh.yaw += sad(sh.yaw, Math.atan2(sh.vx, sh.vz)) * Math.min(1, dt * 8);
    sh.real = Math.hypot(sh.x - fx, sh.z - fz) / dt; sh.want = sp;
  }
}
const show = (t, list, idxs) => console.log(`t=${t.toFixed(1)} ` + idxs.map((i) => `#${i}(${list[i].x.toFixed(1)},${list[i].z.toFixed(1)}) want ${list[i].want.toFixed(1)} real ${list[i].real.toFixed(1)} panic ${list[i].panicTimer.toFixed(1)}`).join(' | '));
for (const dt of [1 / 120, 1 / 60]) {
  console.log(`\n== A: car drives west along z=128 inside the headland pasture at 5 m/s from x=40 (on grass), dt=1/${Math.round(1 / dt)}`);
  const list = make(); let t = 0; let minPair = 1e9, pinnedSec = [0, 0, 0], sameSpot = 0, yawFlip = 0, lastYaw = list[6].yaw, turn = 0;
  const p = { x: 40, z: 128, speed: 5, surface: 'grass', bad: 0, horn: false };
  while (t < 30) { p.x = Math.max(-44, 40 - 5 * t); if (p.x <= -44) p.speed = 0; step(list, dt, p); t += dt;
    for (const i of [4, 5, 6]) { if (list[i].want > 3 && list[i].real < 0.3) pinnedSec[i - 4] += dt; }
    for (const [a, b] of [[4, 5], [4, 6], [5, 6]]) { const d = Math.hypot(list[a].x - list[b].x, list[a].z - list[b].z); minPair = Math.min(minPair, d); if (d < 0.5) sameSpot += dt / 3; }
    turn = Math.max(turn, Math.abs(sad(lastYaw, list[6].yaw)) / dt); lastYaw = list[6].yaw;
    if (Math.abs(t % 3) < dt) show(t, list, [4, 5, 6]);
  }
  console.log('closest two sheep came:', minPair.toFixed(2), 'm; seconds a pair stood within 0.5 m:', sameSpot.toFixed(1), '; seconds wanting >3 m/s but moving <0.3 m/s (sheep 4,5,6):', pinnedSec.map((x) => x.toFixed(1)).join(', '), '; fastest turn', turn.toFixed(1), 'rad/s');
}
console.log('\n== B: car parked 6 m from sheep #7 home (-16,174) for 90 s: how many times does #7 bolt?');
{ const list = make(); let t = 0, bolts = 0, was = 0; const p = { x: -22, z: 174, speed: 0, surface: 'grass', bad: 0, horn: false };
  while (t < 90) { step(list, 1 / 120, p); t += 1 / 120; if (list[7].panicTimer > 0 && was === 0) bolts++; was = list[7].panicTimer; }
  console.log('bolts of #7 in 90 s:', bolts, 'final', list[7].x.toFixed(1), list[7].z.toFixed(1)); }
console.log('\n== C: car chases north through headland towards minZ 126.8 at x=7 (sheep #5 bias +0.38, #4 bias 0, #6 bias -0.38)');
{ const list = make(); let t = 0; const p = { x: 4, z: 148, speed: 4, surface: 'grass', bad: 0, horn: false };
  while (t < 8) { p.z = Math.max(131, 148 - 4 * t); if (p.z <= 131) p.speed = 0; step(list, 1 / 120, p); t += 1 / 120; if (Math.abs(t % 1) < 1 / 120) show(t, list, [4, 5, 6]); } }
console.log('\n== D: car parked at (2,141), 12 m south of sheep #4 (2,129), bias 0');
{ const list = make(); let t = 0; const p = { x: 2, z: 141, speed: 0, surface: 'gravel', bad: 0, horn: false };
  while (t < 4) { step(list, 1 / 120, p); t += 1 / 120; if (Math.abs(t % 0.5) < 1 / 120) show(t, list, [4]); } }
