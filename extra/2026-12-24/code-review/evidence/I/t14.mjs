// The same hand COPY as flee.mjs, run on the setting of tests/sheepFlock.test.mjs:377-405, with and without the paddock clamp.
const F = await import('./repo/src/sim/sheepFlock.ts');
const damp = (x, y, l, dt) => x + (y - x) * (1 - Math.exp(-l * dt));
for (const useClamp of [true, false]) for (const bandPush of [true, false]) {
  const clamp = (v, a, b) => (useClamp ? Math.max(a, Math.min(b, v)) : v);
  const list = F.SHEEP_SPOTS.map((sp, idx) => ({ ...sp, homeX: sp.x, homeZ: sp.z, vx: 0, vz: 0, panicTimer: 0, scatterBias: ((idx % 3) - 1) * 0.38 }));
  const step = (dt, p) => {
    for (const sh of list) if (Math.hypot(p.x - sh.x, p.z - sh.z) < 13.5) sh.panicTimer = Math.max(sh.panicTimer, 4.4);
    for (const a of list) if (a.panicTimer > 3.2) for (const b of list) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 12) b.panicTimer = Math.max(b.panicTimer, 3.8);
    for (const sh of list) {
      if (sh.panicTimer > 0) sh.panicTimer = Math.max(0, sh.panicTimer - dt);
      if (sh.panicTimer > 0) {
        const a = Math.atan2(sh.x - p.x, sh.z - p.z) + sh.scatterBias; let dx = Math.sin(a), dz = Math.cos(a);
        if (bandPush) { if (sh.x < sh.minX + 2.5) dx += 0.9; if (sh.x > sh.maxX - 2.5) dx -= 0.9; if (sh.z < sh.minZ + 2.5) dz += 0.9; if (sh.z > sh.maxZ - 2.5) dz -= 0.9; }
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const v = sh.panicTimer > 1.2 ? 5.3 : 3.2;
        sh.vx = damp(sh.vx, dx * v, 6, dt); sh.vz = damp(sh.vz, dz * v, 6, dt);
      } else { sh.vx = damp(sh.vx, 0, 5, dt); sh.vz = damp(sh.vz, 0, 5, dt); }
      sh.x = clamp(sh.x + sh.vx * dt, sh.minX, sh.maxX); sh.z = clamp(sh.z + sh.vz * dt, sh.minZ, sh.maxZ);
    }
  };
  const run = (sec, p) => { for (let i = 0; i < sec * 60; i++) step(1 / 60, p); };
  run(1, { x: 60, z: 60 }); const calm = list.map((s) => ({ x: s.x, z: s.z }));
  run(0.5, { x: 24, z: 128 }); run(1.5, { x: 24, z: 128 });
  let ok = true; const out = [];
  for (let i = 4; i < 7; i++) { const s = list[i];
    const ran = Math.hypot(s.x - 24, s.z - 128) > Math.hypot(calm[i].x - 24, calm[i].z - 128) + 2;
    const inside = s.x >= s.minX && s.x <= s.maxX && s.z >= s.minZ && s.z <= s.maxZ;
    ok &&= ran && inside; out.push(`#${i}(${s.x.toFixed(1)},${s.z.toFixed(2)})${inside ? '' : ' OUT'}`); }
  console.log(`clamp ${useClamp ? 'on ' : 'OFF'} band push ${bandPush ? 'on ' : 'OFF'}: test's assertions at 394-396 would ${ok ? 'PASS' : 'FAIL'}  ${out.join(' ')}`);
}
