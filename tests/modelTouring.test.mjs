// C-131 part 2: the player's Model T as a 1914 Touring: black raked windscreen (G7), bulb horn (G9), top folded in
// fine weather and up in rain (G12), pedal arms through a floor plate (G14), black hand lever (G15), and the
// bulb horn and folded top stay inside the car footprint used by every contact (C-123).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stubDocument } from './stub-document.mjs';
import { FORD } from '../src/sim/vehicles/fordTable.ts';

test('C-131 part 2: windscreen, horn, top by weather, pedals and hand lever', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
    const MODEL_T_FOOTPRINT = VEHICLE_SPECS['model-t'].footprint;
    const modelT = buildFordModelT();
    const { cabMeshes } = modelT.getSeatAuditRefs();

    // G12: folded by default (fine weather), up on demand, folded again.
    assert.equal(cabMeshes.canopyRoof.visible, false, 'top folded in fine weather');
    modelT.setTopUp(true);
    assert.equal(cabMeshes.canopyRoof.visible, true, 'top up in rain');
    modelT.setTopUp(false);
    assert.equal(cabMeshes.canopyRoof.visible, false);

    // G7: the screen frame is black, not brass; the upper pane is upright.
    const brassish = (m) => m && m.color && m.metalness > 0.8 && m.color.r > 0.6;
    assert.equal(cabMeshes.wsGlass.rotation.x, 0);
    const frame = modelT.chassisGroup.getObjectByName('ford-black');
    assert.ok(frame && !brassish(frame.material) && Math.abs(modelT.bodyBounds.screen.max.y - FORD.screen.top) < 0.02, 'a black windscreen frame');

    // G9: bulb horn present, outside the body side, inside the footprint.
    const horn = modelT.chassisGroup.getObjectByName('bulb-horn');
    assert.ok(horn, 'bulb horn');
    modelT.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(horn);
    assert.ok(box.max.x < 0 && box.min.x > -FORD.mudguard.outer && box.max.z > FORD.dash.front + 0.2, 'horn on the driver side, its bell before the dash');
    assert.ok(box.min.x > -MODEL_T_FOOTPRINT.halfWidth, 'horn inside the car footprint width');
    assert.ok(box.max.z < MODEL_T_FOOTPRINT.front, 'horn inside the footprint length');

    // G14: each pedal pad carries its arm and ribs (children move with the pad).
    for (const k of ['low', 'reverse', 'brake']) assert.ok(modelT.pedals[k].children.length >= 4, `${k} pedal arm + ribs`);

    // G15: the hand lever has no brass.
    let leverBrass = 0;
    modelT.handbrakeLever.traverse((o) => { if (o.isMesh && brassish(o.material)) leverBrass++; });
    assert.equal(leverBrass, 0, 'black hand lever');

    // The folded top sits behind the rear seat, inside the contact footprint (C-123).
    modelT.setTopUp(false);
    modelT.root.updateMatrixWorld(true);
    const folded = modelT.chassisGroup.getObjectByName('folded-top');
    assert.ok(folded && folded.visible, 'folded top shown in fine weather');
    const fb = new THREE.Box3().setFromObject(folded);
    // Its bag is inside; only the two thin bows stand out behind, less than a person's girth.
    assert.ok(fb.min.z > -MODEL_T_FOOTPRINT.rear - 0.22 && Math.abs(fb.min.x) < MODEL_T_FOOTPRINT.halfWidth, `folded top in the footprint: ${fb.min.z}`);
    modelT.dispose();
  } finally {
    restore();
  }
});

test('C-131 part 2b: lamps, generator, Ford script and running boards', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
    const fp = VEHICLE_SPECS['model-t'].footprint;
    const modelT = buildFordModelT();
    const b = modelT.fittingBounds;
    assert.ok(b, 'fittings are built');

    // C-123: every fitting stays inside the one car footprint, so no contact rule needs to change.
    for (const [name, box] of Object.entries(b)) {
      assert.ok(box.min.x > -fp.halfWidth && box.max.x < fp.halfWidth, `${name} inside the footprint width`);
      assert.ok(box.min.z > -fp.rear && box.max.z < fp.front, `${name} inside the footprint length`);
      assert.ok(box.min.y > 0.3, `${name} clear of the road`);
    }
    // And so does the whole car, measured afresh (the check behind carFootprint.ts).
    modelT.root.updateMatrixWorld(true);
    const whole = new THREE.Box3();
    modelT.root.traverse((o) => {
      if (!o.isMesh || modelT.headlightCones.includes(o)) return;
      for (let p = o; p; p = p.parent) if (!p.visible || p.name === 'folded-top') return; // its bows stand out, see above
      whole.expandByObject(o, true);
    });
    assert.ok(whole.min.x > -fp.halfWidth && whole.max.x < fp.halfWidth && whole.min.z > -fp.rear && whole.max.z < fp.front,
      `car ${JSON.stringify(whole)} inside the footprint`);

    // G8: head lamps beside the radiator shell with the generator standing on the left board.
    assert.ok(b['head-lamp'].max.x > FORD.headLamp.x && b['head-lamp'].min.x < -FORD.headLamp.x, 'a head lamp on each side');
    assert.ok(modelT.headlights.every((l) => Math.abs(l.position.x) - FORD.headLamp.radius > FORD.radiator.half), 'head lamps clear of the radiator');
    assert.ok(Math.abs(b['gas-generator'].min.y - b['running-board'].max.y) < 0.002, 'generator stands on the board');
    assert.ok(b['gas-generator'].min.x > FORD.plan[3][1], 'generator on the left board, outside the body');
    // Side lamps on the ends of the dash; the tail lamp behind the back panel on the driver's side.
    assert.ok(b['side-lamp'].max.x > FORD.dash.half && b['side-lamp'].min.x < -FORD.dash.half, 'side lamps on both ends of the dash');
    assert.ok(b['tail-lamp'].max.z < FORD.plan.at(-1)[0] + 0.02 && b['tail-lamp'].max.x < -0.2, 'tail lamp at the back, driver side');

    // Nothing floats: pins join fork (inner radius 0.114) and drum (0.1), brackets join dash and side lamps,
    // and the hose lies on the board, not in it.
    const { FITTINGS } = await import('../src/sim/modelTFittings.ts');
    const pin = b['head-lamp-pin'].max.x - FITTINGS.headLamp.x;
    assert.ok(pin > 0.114 && pin - 0.03 < 0.1, 'head lamp pins reach from fork to drum');
    assert.ok(b['side-lamp-bracket'].min.z < FORD.dash.front, 'side lamp bracket meets the dash');
    assert.ok(b['side-lamp-bracket'].max.z > FITTINGS.sideLamp.z - FITTINGS.sideLamp.depth / 2, 'and the lamp');
    assert.ok(b['gas-hose'].min.y > FITTINGS.runningBoard.top - 0.0015, `hose on the board: ${b['gas-hose'].min.y}`);

    // Lamps are dark until lit, then the gas and kerosene ones burn together; only the two gas lamps throw light.
    const glows = () => {
      const out = [];
      for (const lamps of [modelT.chassisGroup.getObjectByName('touring-fittings'), ...modelT.headBeams])
        lamps.traverse((o) => {
          if (o.isMesh && o.material.emissive?.getHex()) out.push(o.material.emissiveIntensity);
        });
      return out;
    };
    modelT.setLamps({ lit: false, night: 1 });
    assert.ok(glows().length >= 4 && glows().every((g) => g === 0), 'no glow unlit');
    assert.ok(modelT.headlights.every((l) => l.intensity === 0) && modelT.headlightCones.every((c) => !c.visible));
    modelT.setLamps({ lit: true, night: 1 });
    assert.ok(glows().every((g) => g > 0.5), 'every lamp glows lit');
    assert.ok(modelT.headlights.every((l) => l.intensity > 0) && modelT.headlightCones.every((c) => c.visible));
    // A gas flame: warmer than the old white beam (blue well under red), and nothing about the engine in its state.
    assert.ok(modelT.headlights.every((l) => l.color.b < l.color.r * 0.5), 'warm flame colour');
    // The road stays as easy to see as under the old beam (white 0xfff1c4, 28 x 1.18 at full revs).
    const luminance = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const old = 28 * 1.18 * luminance(new THREE.Color(0xfff1c4));
    assert.ok(modelT.headlights.every((l) => l.intensity * luminance(l.color) >= old), 'no darker than the old beam');
    let lights = 0;
    modelT.root.traverse((o) => { if (o.isLight) lights++; });
    assert.equal(lights, 2, 'no extra light sources');

    // G10: the script fits the brass band above the honeycomb and stands proud of it.
    const script = b['radiator-script'];
    assert.ok(script.min.y > FORD.radiator.crown - FORD.radiator.tank && script.max.y < FORD.radiator.crown - 0.01, `script in the top tank band: ${script.min.y} to ${script.max.y}`);
    assert.ok(Math.abs(script.min.z - FORD.radiator.front) < 1e-3 && script.max.z - script.min.z > 0.003, 'raised on the shell face');

    // G11: boards from mudguard to mudguard, raised tread, the script across them (1913 on; lengthwise before).
    assert.ok(b['running-board'].max.z >= FORD.mudguard.front[0][0] && b['running-board'].min.z <= FORD.mudguard.rear[0][0], 'boards meet the mudguards');
    assert.ok(b['running-board-tread'].max.y - b['running-board'].max.y > 0.003, 'raised diamonds');
    const word = b['running-board-script'];
    assert.ok(word.max.z - word.min.z < 0.1 && word.max.x < FORD.runningBoard.outer, 'script runs across the board and fits it');
    assert.ok(b['running-board-script'].max.y > b['running-board-tread'].max.y, 'script stands above the tread');

    // Merged by layer and kept low-sided: the views' draw call and triangle budgets have little room.
    let meshes = 0;
    let triangles = 0;
    modelT.chassisGroup.getObjectByName('touring-fittings').traverse((o) => {
      if (!o.isMesh || modelT.headlightCones.includes(o)) return;
      meshes++;
      triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3;
    });
    console.log(`fittings: ${meshes} meshes, ${triangles} triangles`);
    assert.ok(meshes <= 10, `fittings use ${meshes} meshes`);
    assert.ok(triangles <= 4800, `fittings use ${triangles} triangles (tools/visual/budget-baseline.json)`);
    modelT.dispose();
  } finally {
    restore();
  }
});
