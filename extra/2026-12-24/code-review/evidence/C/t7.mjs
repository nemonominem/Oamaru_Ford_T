const R = await import('/home/user/review-main/src/sim/railway.ts');
const DT = 1 / 120; const FAR = { x: 0, z: 100 };
const kinds = { walker: { v: [1.08, 1.32, 1.7], nose: 0.3, tail: 0.3, rate: 30, hw: 0.3 }, dray: { v: [1.15, 2.45, 3.1], nose: 3.4, tail: 2.6, rate: 4.5, hw: 0.95 }, cyclist: { v: [3, 5, 8], nose: 1.1, tail: 1.0, rate: 5, hw: 0.4 }, car: { v: [5, 7.9, 11.8, 14.1], nose: 2.0, tail: 1.7, rate: 5.2, hw: 0.9 } };
for (const trainId of ['goods-pm', 'goods-up']) {
  const rw = R.createRailway(); rw.runForQa(trainId, 84.5);
  const frames = [];
  for (let i = 0; i < 32 * 120; i++) { rw.step(DT, { hour: 12, weekday: 'Sunday', car: FAR }); frames.push({ cr: [{ ...rw.crossings[0] }], veh: rw.vehicles().map((v) => [v.x, v.box.front, v.box.halfWidth]) }); }
  const cz = rw.crossings[0].z;
  for (const [name, k] of Object.entries(kinds)) for (const v0 of k.v) for (const x of [-96.9, -104, -111.2]) {
    const struckAt = [];
    for (let d0 = 0; d0 <= 70; d0 += 0.25) {
      let z = cz - d0, v = v0, struck = false;
      for (const f of frames) {
        const hold = R.crossingHoldSpeed(f.cr, x, z, 1, v, k.nose);
        let want = hold === null ? v0 : Math.min(v0, hold);
        if (name === 'walker') want = hold !== null && hold < 0.5 ? 0 : v0;
        v += (want - v) * (1 - Math.exp(-k.rate * DT));
        z += v * DT;
        for (const [tx, tf, thw] of f.veh) if (Math.abs(tx - x) < tf + k.hw && z + k.nose > cz - thw && z - k.tail < cz + thw) struck = true;
      }
      if (struck) struckAt.push(d0);
    }
    if (struckAt.length) console.log(trainId, name, 'v', v0, 'x', x, 'struck when centre starts', struckAt[0], '..', struckAt[struckAt.length - 1], 'm before the track at closing (n=' + struckAt.length + ')');
  }
}
console.log('done');
