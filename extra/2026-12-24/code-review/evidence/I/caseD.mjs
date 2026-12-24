// Hand COPY again: the proposed test (car parked at (2,141), 3 s) with the clamp on and off.
const F = await import('./repo/src/sim/sheepFlock.ts');
const damp = (x, y, l, dt) => x + (y - x) * (1 - Math.exp(-l * dt));
for (const useClamp of [true, false]) {
  const clamp = (v, a, b) => (useClamp ? Math.max(a, Math.min(b, v)) : v);
  const list = F.SHEEP_SPOTS.map((sp, idx) => ({ ...sp, vx: 0, vz: 0, panicTimer: 0, scatterBias: ((idx % 3) - 1) * 0.38 }));
  const p = { x: 2, z: 141 };
  for (let i = 0; i < 360; i++) { const dt = 1 / 120;
    for (const sh of list) if (Math.hypot(p.x - sh.x, p.z - sh.z) < 13.5) sh.panicTimer = Math.max(sh.panicTimer, 4.4);
    for (const a of list) if (a.panicTimer > 3.2) for (const b of list) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 12) b.panicTimer = Math.max(b.panicTimer, 3.8);
    for (const sh of list) { if (sh.panicTimer > 0) sh.panicTimer = Math.max(0, sh.panicTimer - dt);
      if (sh.panicTimer > 0) { const a = Math.atan2(sh.x - p.x, sh.z - p.z) + sh.scatterBias; let dx = Math.sin(a), dz = Math.cos(a);
        if (sh.x < sh.minX + 2.5) dx += 0.9; if (sh.x > sh.maxX - 2.5) dx -= 0.9; if (sh.z < sh.minZ + 2.5) dz += 0.9; if (sh.z > sh.maxZ - 2.5) dz -= 0.9;
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const v = sh.panicTimer > 1.2 ? 5.3 : 3.2; sh.vx = damp(sh.vx, dx * v, 6, dt); sh.vz = damp(sh.vz, dz * v, 6, dt); }
      sh.x = clamp(sh.x + sh.vx * dt, sh.minX, sh.maxX); sh.z = clamp(sh.z + sh.vz * dt, sh.minZ, sh.maxZ); } }
  console.log(`clamp ${useClamp ? 'on' : 'OFF'}: sheep 4 at z ${list[4].z.toFixed(2)} (edge 126.8), wanted speed ${Math.hypot(list[4].vx, list[4].vz).toFixed(1)}`);
}
