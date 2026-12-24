const S = '/home/user/review-main/src/sim/';
const { resolveTrafficContacts } = await import(S + 'trafficContacts.ts');
const { keepFigureOutsideCar } = await import(S + 'carFootprint.ts');
const damp = (x, y, l, dt) => x + (y - x) * (1 - Math.exp(-l * dt));
// One walker standing in the road (stand-in for the traffic's walker: knock + keep-out as in oamaruTraffic.ts 4375-4381, 4097-4112, 6172-6181).
function run(mph, rate, lookEvery60) {
  const dt = 1 / rate, v0 = mph / 2.23694;
  const car = { x: 0, z: 0, yaw: Math.PI / 2, vx: v0, vz: 0, yawRate: 0, speedMps: v0, impactStrength: 0 };
  const w = { baseX: 6, baseZ: 0.25, knockX: 0, knockZ: 0, kvx: 0, kvz: 0, stumble: 0 };
  const obs = { x: w.baseX, z: w.baseZ, radius: 0.42, kind: 'pedestrian', restitution: 0.92, actorType: 'walker', actorIdx: 0 };
  let touches = 0, impulses = 0, living = 0, since = 1; const look = { x: 0, z: 0, yaw: car.yaw };
  for (let i = 0; i < rate * 3; i++) {
    car.x += car.vx * dt; car.z += car.vz * dt; car.speedMps = Math.hypot(car.vx, car.vz);
    resolveTrafficContacts(car, [obs], {
      onTouch: (o, idx, inbound) => { touches++; if (inbound > 0) impulses++; },
      strikeActor: (o, dx, dz, spd) => { const b = Math.min(8, Math.max(3.2, spd * 1.15)); if (spd === 0) return; w.kvx = dx * b; w.kvz = dz * b; w.stumble = 1.6; },
      onLivingHit: () => living++,
    });
    w.stumble = Math.max(0, w.stumble - dt);
    w.knockX += w.kvx * dt; w.knockZ += w.kvz * dt; w.kvx = damp(w.kvx, 0, 5.5, dt); w.kvz = damp(w.kvz, 0, 5.5, dt);
    if (w.stumble <= 0) { w.knockX = damp(w.knockX, 0, 2.5, dt); w.knockZ = damp(w.knockZ, 0, 2.5, dt); }
    let wx = w.baseX + w.knockX, wz = w.baseZ + w.knockZ;
    since += dt * 60;
    if (!lookEvery60 || since > 0.99) { since = 0; look.x = car.x; look.z = car.z; }
    const k = keepFigureOutsideCar(wx, wz, 0.34, look); wx = k.x; wz = k.z;
    obs.x = wx; obs.z = wz;
  }
  return { mph, rate, touches, impulses, living, endMph: +(Math.hypot(car.vx, car.vz) * 2.23694).toFixed(2), lostPct: +((1 - Math.hypot(car.vx, car.vz) / v0) * 100).toFixed(1), yawRate: +car.yawRate.toFixed(3) };
}
console.log('yesterday: one update per 1/60 s frame, keep-out every update; today: 120 ticks, keep-out look every 1/60 s');
for (const mph of [3, 5, 6, 8, 10, 15, 20, 25]) console.log(JSON.stringify(run(mph, 60, false)), ' | ', JSON.stringify(run(mph, 120, true)));
