const B = '/home/user/review-scratch/H/copy/src/sim/render/';
const { createPuffPool } = await import(B + 'puffPool.ts');
const { createDustSystem } = await import(B + 'dustSystem.ts');
const { createChimneySmoke } = await import(B + 'chimneySmoke.ts');
const dry = { dayOfYear: 45, wetness: 0, snowCover: 0, windMps: 0, timeHour: 18 };
const ground = { surfaceAt: () => 'gravel', heightAt: () => 0 };
const p = createPuffPool(256, 7); const d = createDustSystem(p, ground);
const sp = createPuffPool(256, 7);
const pots = Array.from({ length: 70 }, (_, i) => ({ building: 'STONE RESIDENCE', flue: i % 2, x: (i % 10) * 15 - 70, y: 11, z: Math.floor(i / 10) * 20 + 10 }));
const s = createChimneySmoke(sp, pots);
const cars = [9, 15, 21, 27, 33, 39, 45, 51, 57].map((z, i) => ({ kind: 'vehicle', actorType: 'car', x: (i % 3) * 3 - 3, z, yaw: 0, vx: 0, vz: 10 }));
const car = { x: 0, z: 0, yaw: 0, vx: 0, vz: 10 };
const frame = (chase) => { car.z += 10 / 60; for (const o of cars) o.z += 10 / 60; const eye = { x: 0, y: chase ? 2.6 : 1.45, z: car.z - (chase ? 6.5 : 0.3) }; d.update(car, cars, dry, eye, 1 / 60); p.step(1 / 60, 0); p.keepViewClear(eye, { x: 0, y: -0.2, z: 1 }, 1 / 60); s.update({ timeHour: 18, dayOfYear: 172, windMps: 1.8 }, eye, { x: 0, y: 0, z: 1 }, 1 / 60); };
for (let i = 0; i < 900; i++) frame(true);
for (const chase of [false, true]) {
  const t0 = performance.now(); const N = 3000; for (let i = 0; i < N; i++) frame(chase);
  console.log(chase ? 'chase' : 'cockpit', 'per frame ms', ((performance.now() - t0) / N).toFixed(3), 'dust alive', p.alive(), 'smoke alive', sp.alive());
}
// screen cover estimate in chase view: sum over puffs of (angular area of quad / view area), near fade included
{
  const eye = { x: 0, y: 2.6, z: car.z - 6.5 };
  const fovV = 50 * Math.PI / 180, aspect = 1.6; const viewArea = 4 * Math.tan(fovV / 2) * Math.tan(fovV / 2) * aspect;
  let cover = 0, big = 0, mine = 0;
  for (let i = 0; i < p.alive(); i++) {
    const dx = p.place[i * 4] - eye.x, dy = p.place[i * 4 + 1] - eye.y, dz = p.place[i * 4 + 2] - eye.z;
    if (dz < 1) continue; // behind or inside the near fade start
    const w = p.place[i * 4 + 3];
    if (Math.abs(dx) / dz > Math.tan(fovV / 2) * aspect + w / dz || Math.abs(dy) / dz > Math.tan(fovV / 2) + w / dz) continue;
    const a = Math.min(viewArea, (w / dz) * (w / dz)); cover += a / viewArea; if (a / viewArea > 0.25) big++; mine++;
  }
  console.log('chase view: puffs in the picture', mine, 'sum of quad areas as multiples of the screen', cover.toFixed(1), 'quads over a quarter of the screen', big);
}
