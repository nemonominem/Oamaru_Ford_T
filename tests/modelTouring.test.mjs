// C-131 part 2: the player's Model T as a 1914 Touring: black raked windscreen (G7), bulb horn (G9), top folded in
// fine weather and up in rain (G12), pedal arms through a floor plate (G14), black hand lever (G15), and the
// bulb horn and folded top stay inside the car footprint used by every contact (C-123).
import { test } from 'node:test';
import assert from 'node:assert/strict';

function stubDocument() {
  const ctx = new Proxy({}, {
    get: (_t, k) => {
      if (k === 'measureText') return (s) => ({ width: String(s).length * 8 });
      if (k === 'getImageData' || k === 'createImageData')
        return (a, b, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, (w || a) * (h || b)) * 4) });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  });
  const canvas = () => ({ width: 128, height: 128, style: {}, getContext: () => ctx });
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? canvas() : {}) },
  });
  return () => {
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  };
}

test('C-131 part 2: windscreen, horn, top by weather, pedals and hand lever', async () => {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const { MODEL_T_FOOTPRINT } = await import('../src/sim/carFootprint.ts');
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
    let frameBrass = 0;
    modelT.chassisGroup.traverse((o) => {
      if (o.isMesh && o.geometry?.type === 'CylinderGeometry' && Math.abs(o.position.z - 0.21) < 1e-6 && o.position.y > 1.3) {
        if (brassish(o.material)) frameBrass++;
      }
    });
    assert.equal(frameBrass, 0, 'no brass windscreen frame members');

    // G9: bulb horn present, outside the body side, inside the footprint.
    const horn = modelT.chassisGroup.getObjectByName('bulb-horn');
    assert.ok(horn, 'bulb horn');
    modelT.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(horn);
    assert.ok(box.max.x < -0.52, 'horn outside the driver-side body panel');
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
    assert.ok(fb.min.z > -MODEL_T_FOOTPRINT.rear && Math.abs(fb.min.x) < MODEL_T_FOOTPRINT.halfWidth, 'folded top inside the footprint');
    modelT.dispose();
  } finally {
    restore();
  }
});
