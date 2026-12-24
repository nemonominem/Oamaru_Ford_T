const root = process.argv[2];
await import(root + '/tests/setup-node.mjs');
const { WEATHER, COAST } = await import(root + '/tools/tyreGrip/slides.mjs');
const physics = await import(root + '/src/sim/physics.ts');
const terrain = await import(root + '/src/sim/terrain.ts');
const props = await import(root + '/src/sim/propColliders.ts');
const { createInitialVehicleState, stepVehiclePhysics } = physics;
// steepest road spots
const walls = terrain.getActiveWorldColliders('pre-race'); const posts = props.getAllPropColliders();
const clear = (x, z, reach = 6) => !walls.some((b) => x > b.minX - reach && x < b.maxX + reach && z > b.minZ - reach && z < b.maxZ + reach) && !posts.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + reach);
const best = {};
for (let x = terrain.WORLD_EDGE.minX + 8; x < terrain.WORLD_EDGE.maxX - 8; x += 2) for (let z = terrain.WORLD_EDGE.minZ + 8; z < terrain.WORLD_EDGE.maxZ - 8; z += 2) {
  const s = terrain.getTerrainSample(x, z); if (s.surface === 'water') continue;
  const slope = Math.hypot(s.normalX, s.normalZ);
  if (slope > (best[s.surface]?.slope ?? 0) && clear(x, z)) best[s.surface] = { x, z, slope, nx: s.normalX, nz: s.normalZ };
}
console.log('steepest clear spots', JSON.stringify(best));
function park(spot, yaw, controls, env, secs = 30, init = {}) {
  const car = createInitialVehicleState({ bestLapSec: null });
  Object.assign(car, { x: spot.x, z: spot.z, yaw, vx: 0, vz: 0, yawRate: 0, y: terrain.getTerrainSample(spot.x, spot.z).height, ...init });
  let maxSpeed = 0;
  for (let i = 0; i < secs * 120; i++) { stepVehiclePhysics(car, { ...COAST, ...controls }, 'standard', env, 1 / 120, 'pre-race'); maxSpeed = Math.max(maxSpeed, Math.hypot(car.vx, car.vz)); }
  return { moved: Math.hypot(car.x - spot.x, car.z - spot.z).toFixed(3), maxSpeed: maxSpeed.toFixed(3), yawTurned: (car.yaw - yaw).toFixed(4), slopePct: car.slopePercent, surf: car.currentSurface, endSpeed: Math.hypot(car.vx, car.vz).toFixed(4) };
}
for (const [surf, sp] of Object.entries(best)) {
  const downhillYaw = Math.atan2(sp.nx, sp.nz); // forward along the downhill direction (normal's horizontal part points downhill)
  for (const [name, c] of [['no controls', {}], ['brake pedal', { brakePedal: true }], ['handbrake', { handbrakePos: 1 }], ['brakeInput 1', { brakeInput: 1 }]])
    for (const [yn, yaw] of [['nose downhill', downhillYaw], ['nose uphill', downhillYaw + Math.PI], ['across', downhillYaw + Math.PI / 2]])
      console.log(surf.padEnd(8), 'slope', sp.slope.toFixed(3), name.padEnd(12), yn.padEnd(13), JSON.stringify(park(sp, yaw, c, WEATHER.dry)));
}
// wind on the flat
const flat = { x: -124, z: -152 };
for (const wind of [0, 11, 18.6]) for (const [name, c] of [['no controls', {}], ['handbrake', { handbrakePos: 1 }]]) for (const yaw of [0, Math.PI / 2])
  console.log('flat macadam wind', wind, name, 'yaw', yaw.toFixed(2), JSON.stringify(park(flat, yaw, c, { ...WEATHER.dry, weather: 'windy', windMps: wind }, 60)));
