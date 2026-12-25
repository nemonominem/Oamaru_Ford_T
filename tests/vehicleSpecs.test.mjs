// The vehicles' table (src/sim/vehicles/vehicleSpecs.ts): every row must be a car the driving model can drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup-node.mjs';

const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
const { slide, flatSpots } = await import('../tools/tyreGrip/slides.mjs');
const physics = await import('../src/sim/physics.ts');
const spots = flatSpots(await import('../src/sim/terrain.ts'), await import('../src/sim/propColliders.ts'));

for (const [id, v] of Object.entries(VEHICLE_SPECS)) {
  test(`${id}: weight on the axles, wheels under the body, reverse goes back`, () => {
    const { chassis: c, footprint: f, drive } = v;
    assert.ok(Math.abs(c.frontWeightShare + c.rearWeightShare - 1) < 1e-9);
    assert.ok(f.front >= c.wheelbase / 2 && f.rear >= c.wheelbase / 2 && f.halfWidth >= c.halfTrack);
    assert.ok(drive.gears.LOW > drive.gears.HIGH && drive.gears.HIGH > 0 && drive.gears.REV < 0);
  });

  test(`${id}: pulls away on the flat, and stops on its brakes`, () => {
    const at = { spot: spots.macadam, vehicle: id };
    const pull = slide(physics, { ...at, mph: 0, secs: 8, controls: { throttleInput: 1 } });
    assert.ok(pull.endMph > 8 && pull.endMph < 45, `${pull.endMph.toFixed(1)} mph after 8 s`);
    const stop = slide(physics, { ...at, mph: 20, secs: 6, controls: { brakePedal: true } });
    assert.ok(stop.endMph < 0.5, `${stop.endMph.toFixed(1)} mph after 6 s of braking`);
  });
}

test('a new game starts in the Ford', () => {
  assert.equal(physics.createInitialVehicleState().vehicle, 'model-t');
});
