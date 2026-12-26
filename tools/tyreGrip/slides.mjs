/**
 * C-014, C-015: one slide of the car on a treadmill, measured. Used by tests/tyreGrip.test.mjs and run.mjs.
 *
 * The car is put back on the same flat spot after every tick, so the road, its grip and its slope never change under it and
 * no wall is ever met: whatever the numbers show comes from the tyre model alone. Plain Node, no browser.
 */
import '../../tests/setup-node.mjs';
import { VEHICLE_SPECS } from '../../src/sim/vehicles/vehicleSpecs.ts';

export const MPH = 2.23694;
export const G = 9.81;
export const DT = 1 / 120;

const DRY = {
  weather: 'sunny', autoWeather: false, dayOfYear: 45, seasonName: 'Summer', dateLabel: '14 Feb', temperatureC: 18,
  sunriseHour: 6, sunsetHour: 20, timePreset: 'noon', timeHour: 12, windMps: 0, wetness: 0, snowCover: 0,
  visibilityMeters: 1000,
};
export const WEATHER = {
  dry: DRY,
  rain: { ...DRY, weather: 'rainy', temperatureC: 10, wetness: 1 },
  snow: { ...DRY, weather: 'snowy', temperatureC: 1, wetness: 0.16, snowCover: 1 },
};
export const COAST = {
  steer: 0, horn: false, throttleInput: 0, brakeInput: 0, reverseInput: false, handThrottle: 0, sparkAdvance: 0.6,
  lowPedal: false, reversePedal: false, brakePedal: false, handbrakePos: 0,
};

/** Kinetic energy of the car, spin included (J). */
export const energyJ = (car, table) => {
  const half = table.wheelbase / 2;
  return 0.5 * table.massKg * (car.vx ** 2 + car.vz ** 2) + 0.5 * table.massKg * half * half * table.yawInertiaFactor * car.yawRate ** 2;
};
const side = (car) => car.vx * Math.cos(car.yaw) - car.vz * Math.sin(car.yaw);
const turned = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * `spot`: {x, z, yaw} on flat ground. `start`: mph along the nose, and optionally sideMps (to the left), yawRate, steerAngle.
 * `controls`: what the driver does, or a function of time. Sideways grip is read from how fast the direction of travel turns.
 */
export function slide(physics, { spot, mph, vehicle = 'model-t', sideMps = 0, yawRate = 0, steerAngle = 0, weather = 'dry', controls = {}, secs = 1 }) {
  const { createInitialVehicleState, stepVehiclePhysics } = physics;
  const env = { ...WEATHER[weather] };
  const car = createInitialVehicleState({ bestLapSec: null }, vehicle);
  const { chassis: table } = VEHICLE_SPECS[car.vehicle];
  const v = mph / MPH;
  Object.assign(car, { x: spot.x, z: spot.z, yaw: spot.yaw }, {
    vx: Math.sin(spot.yaw) * v + Math.cos(spot.yaw) * sideMps, vz: Math.cos(spot.yaw) * v - Math.sin(spot.yaw) * sideMps,
    yawRate, steerAngle, engineRunning: true, rpm: 950,
  });
  const out = { startJ: energyJ(car, table), maxGainJ: 0, maxYawRate: 0, maxSideMps: 0, maxCornerG: 0, headingDeg: 0, travelDeg: 0, seen: [] };
  let lastJ = out.startJ;
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) {
    const [vx, vz, yaw] = [car.vx, car.vz, car.yaw];
    stepVehiclePhysics(car, { ...COAST, ...(typeof controls === 'function' ? controls(i * DT, car) : controls) }, 'standard', env, DT, 'pre-race');
    Object.assign(car, { x: spot.x, z: spot.z });
    const j = energyJ(car, table);
    out.maxGainJ = Math.max(out.maxGainJ, j - lastJ);
    lastJ = j;
    const speed = Math.hypot(car.vx, car.vz);
    let cornerG = 0;
    if (speed > 1 && Math.abs(vx * Math.sin(yaw) + vz * Math.cos(yaw)) > 1) {
      const turn = turned(Math.atan2(vx, vz), Math.atan2(car.vx, car.vz));
      out.travelDeg += (turn * 180) / Math.PI;
      cornerG = Math.abs((turn / DT) * speed) / G;
      out.maxCornerG = Math.max(out.maxCornerG, cornerG);
    }
    out.headingDeg += (turned(yaw, car.yaw) * 180) / Math.PI;
    out.maxYawRate = Math.max(out.maxYawRate, Math.abs(car.yawRate));
    out.maxSideMps = Math.max(out.maxSideMps, Math.abs(side(car)));
    out.seen.push({ t: (i + 1) * DT, head: out.headingDeg, trav: out.travelDeg, mph: speed * MPH, yawRate: car.yawRate, steer: car.steerAngle, j, g: cornerG, side: side(car), front: car.wheels[0].slipRatio, rear: car.wheels[2].slipRatio, skid: car.skidIntensity, slide: car.slideIntensity });
  }
  return Object.assign(out, { endMph: Math.hypot(car.vx, car.vz) * MPH, endJ: lastJ, grip: car.effectiveGrip, slip: car.skidIntensity, car });
}

/** The flattest spot of each surface with no rut under a wheel and nothing solid within reach. */
export function flatSpots(terrain, props) {
  const walls = terrain.getActiveWorldColliders('pre-race');
  const posts = props.getAllPropColliders();
  const reach = 3;
  const clear = (x, z) =>
    !walls.some((b) => x > b.minX - reach && x < b.maxX + reach && z > b.minZ - reach && z < b.maxZ + reach) &&
    !posts.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + reach);
  const best = {};
  for (let x = terrain.WORLD_EDGE.minX + 6; x < terrain.WORLD_EDGE.maxX - 6; x += 2)
    for (let z = terrain.WORLD_EDGE.minZ + 6; z < terrain.WORLD_EDGE.maxZ - 6; z += 2) {
      const at = terrain.getTerrainSample(x, z);
      if (at.surface === 'water' || best[at.surface]?.unlevel === 0) continue;
      let unlevel = 0;
      for (let dx = -2; dx <= 2; dx += 1)
        for (let dz = -2; dz <= 2; dz += 1) {
          const s = terrain.getTerrainSample(x + dx, z + dz);
          if (s.surface !== at.surface) unlevel = Infinity;
          unlevel = Math.max(unlevel, Math.abs(s.height - at.height), Math.abs(s.rutPull), Math.hypot(s.normalX, s.normalZ));
        }
      if (unlevel < (best[at.surface]?.unlevel ?? 0.05) && clear(x, z)) best[at.surface] = { x, z, yaw: Math.PI / 2, unlevel };
    }
  return best;
}
