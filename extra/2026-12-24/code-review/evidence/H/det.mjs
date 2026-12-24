const B = '/home/user/review-scratch/H/copy/src/sim/render/';
const { createPuffPool, PUFF_BUDGET } = await import(B + 'puffPool.ts');
const { createDustSystem } = await import(B + 'dustSystem.ts');
const { createChimneySmoke } = await import(B + 'chimneySmoke.ts');
const dry = { dayOfYear: 45, wetness: 0, snowCover: 0, windMps: 1.8 };
const ground = { surfaceAt: () => 'gravel', heightAt: () => 0 };
function run(pool, dust, frames, dt, speed = 10) {
  const car = { x: 0, z: 0, yaw: 0, vx: 0, vz: speed };
  for (let i = 0; i < frames; i++) { car.z += speed * dt; dust.update(car, [], dry, { x: 0, y: 1.5, z: car.z }, dt); pool.step(dt, 1.8); }
  return Array.from(pool.place.slice(0, pool.alive() * 4));
}
// 1. clear() after a history with an odd number of puffs vs a fresh system
{
  const a = createPuffPool(256, 7); const da = createDustSystem(a, ground);
  const fresh = run(a, da, 120, 1 / 60);
  let differs = 0;
  for (const pre of [1, 2, 3, 4, 5, 7, 11]) {
    const b = createPuffPool(256, 7); const db = createDustSystem(b, ground);
    run(b, db, pre, 1 / 60);            // some earlier driving
    b.clear(7); db.clear();              // what airborne.clear(seed) does
    const again = run(b, db, 120, 1 / 60);
    const same = again.length === fresh.length && again.every((v, i) => v === fresh[i]);
    if (!same) differs++;
    console.log(`history of ${pre} frames then clear(seed): same picture numbers as fresh = ${same}` + (same ? '' : `; first puff x fresh ${fresh[0].toFixed(3)} vs ${again[0].toFixed(3)}`));
  }
}
// 2. frame rate: same 2 s at 60, 30 and uneven frames
{
  const out = {};
  for (const [name, dts] of [['60 fps', Array(120).fill(1 / 60)], ['30 fps', Array(60).fill(1 / 30)], ['uneven', Array.from({ length: 80 }, (_, i) => (i % 2 ? 1 / 30 : 1 / 60)).slice(0, 80)]]) {
    const p = createPuffPool(256, 7); const d = createDustSystem(p, ground); const car = { x: 0, z: 0, yaw: 0, vx: 0, vz: 10 };
    let t = 0; for (const dt of dts) { car.z += 10 * dt; t += dt; d.update(car, [], dry, { x: 0, y: 1.5, z: car.z }, dt); p.step(dt, 1.8); }
    out[name] = { t: t.toFixed(2), alive: p.alive(), firstX: p.place[0].toFixed(4), firstZrel: (p.place[2] - car.z).toFixed(3) };
  }
  console.log('frame rate:', JSON.stringify(out));
}
// 3. one tick of a teleporting obstacle (velocity = jump / dt)
{
  const p = createPuffPool(256, 7); const d = createDustSystem(p, ground);
  const o = { kind: 'vehicle', x: 0, z: 0, yaw: 0, vx: 0, vz: 3 };
  const eye = { x: 0, y: 1.5, z: 0 };
  for (let i = 0; i < 60; i++) { o.z += 3 / 60; d.update(null, [o], dry, eye, 1 / 60); p.step(1 / 60, 0); }
  const before = p.alive();
  o.z += 60; o.vz = 60 / (1 / 120);  // moved 60 m in one 1/120 s tick, as (x - prevX) / dt gives
  d.update(null, [o], dry, eye, 1 / 60); p.step(1 / 60, 0);
  o.vz = 3;
  let far = [];
  for (let i = 0; i < 30; i++) { o.z += 3 / 60; d.update(null, [o], dry, eye, 1 / 60); p.step(1 / 60, 0); }
  for (let i = 0; i < p.alive(); i++) { const dz = o.z - p.place[i * 4 + 2]; if (dz > 5) far.push(dz.toFixed(1)); }
  console.log(`teleport tick: puffs before ${before}, after ${p.alive()}, puffs left in mid-air between the old and new place (m behind the vehicle): ${far.join(', ') || 'none'}`);
}
// 4. pause: update with dt 0 repeated, keepViewClear multiplies alpha?
{
  const p = createPuffPool(256, 7); const d = createDustSystem(p, ground);
  const cars = [9, 15, 21].map((z) => ({ kind: 'vehicle', actorType: 'car', x: 0, z, yaw: 0, vx: 0, vz: 10 }));
  const car = { x: 0, z: 0, yaw: 0, vx: 0, vz: 10 };
  const w = { ...dry, windMps: 0 };
  for (let i = 0; i < 480; i++) { car.z += 10 / 60; for (const o of cars) o.z += 10 / 60; d.update(car, cars, w, { x: 0, y: 1.45, z: car.z }, 1 / 60); p.step(1 / 60, 0); p.keepViewClear({ x: 0, y: 1.45, z: car.z }, { x: 0, y: 0, z: 1 }, 1 / 60); }
  const sum = () => { let s = 0; for (let i = 0; i < p.alive(); i++) s += p.tint[i * 4 + 3]; return s.toFixed(3); };
  const a0 = sum();
  for (let i = 0; i < 5; i++) { p.step(0, 0); p.keepViewClear({ x: 0, y: 1.45, z: car.z }, { x: 0, y: 0, z: 1 }, 0); }
  console.log('dt = 0 frames (stepSim(0)): total alpha before', a0, 'after 5 zero-dt updates', sum());
  // keepViewClear twice without a step in between (two cameras, or an update order change)
  p.keepViewClear({ x: 0, y: 1.45, z: car.z }, { x: 0, y: 0, z: 1 }, 1 / 60);
  console.log('second keepViewClear without a step:', sum());
}
// 5. smoke: frame-rate and choose
{
  const pots = Array.from({ length: 70 }, (_, i) => ({ building: 'STONE RESIDENCE', flue: i % 2, x: (i % 10) * 15 - 70, y: 11, z: Math.floor(i / 10) * 20 + 10 }));
  const res = [];
  for (const dts of [Array(300).fill(1 / 60), Array(150).fill(1 / 30)]) {
    const p = createPuffPool(256, 7); const s = createChimneySmoke(p, pots);
    for (const dt of dts) s.update({ timeHour: 18, dayOfYear: 172, windMps: 1.8 }, { x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }, dt);
    res.push({ alive: p.alive(), flues: s.flues(), x0: p.place[0].toFixed(4), y0: p.place[1].toFixed(4) });
  }
  console.log('smoke 5 s at 60 and 30 fps:', JSON.stringify(res));
}
