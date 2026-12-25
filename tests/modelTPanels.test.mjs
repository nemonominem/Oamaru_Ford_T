// C-154: the bonnet and mudguards of the player's Model T are curved skins, not stepped slabs: their normals turn
// with the curve, they face outwards, they keep to the car footprint used by every contact (C-123) and to the wheels,
// and they stay cheap to draw.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { PANELS, PANEL_PAINT, bonnetClosing, bonnetSection, bonnetSkin, buildTouringPanels, loft, mudguardSection, radiatorShellShape } = await import('../src/sim/modelTPanels.ts');
const { VEHICLE_SPECS } = await import('../src/sim/vehicles/vehicleSpecs.ts');
const fp = VEHICLE_SPECS['model-t'].footprint;

const track = (x) => x;
const build = () => buildTouringPanels({ bonnet: new THREE.MeshStandardMaterial(), mudguards: new THREE.MeshStandardMaterial() }, track);

/** Triangles of a non-indexed geometry as { p: [Vector3 x3], n: [Vector3 x3] }. */
function triangles(geo) {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const out = [];
  for (let i = 0; i < pos.count; i += 3) {
    out.push({
      p: [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k)),
      n: [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(nor, i + k)),
    });
  }
  return out;
}
const faceNormal = (t) => new THREE.Vector3().subVectors(t.p[1], t.p[0]).cross(new THREE.Vector3().subVectors(t.p[2], t.p[0])).normalize();
const isFlat = (t) => t.n[0].distanceTo(t.n[1]) < 1e-4 && t.n[0].distanceTo(t.n[2]) < 1e-4;

test('C-154: loft() faces outwards whichever way its rings are wound, and creases only real folds', () => {
  const ring = (z, flip) => {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = ((flip ? -i : i) / 24) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), z));
    }
    return pts;
  };
  for (const flip of [false, true]) {
    const tube = loft([ring(0, flip), ring(1, flip), ring(2, flip)], 38);
    const tris = triangles(tube);
    assert.equal(tris.length, 24 * 2 * 2 + 22 * 2);
    for (const t of tris) {
      const mid = new THREE.Vector3().add(t.p[0]).add(t.p[1]).add(t.p[2]).multiplyScalar(1 / 3);
      const out = Math.abs(mid.z - 1) > 0.999 ? new THREE.Vector3(0, 0, Math.sign(mid.z - 1)) : new THREE.Vector3(mid.x, mid.y, 0).normalize();
      assert.ok(faceNormal(t).dot(out) > 0.9, `faces outwards (flip ${flip})`);
    }
    // Round the tube the normals turn with it (no triangle is flat-shaded); the end caps are flat and creased off.
    const wall = tris.filter((t) => Math.abs(faceNormal(t).z) < 0.5);
    assert.equal(wall.filter(isFlat).length, 0, 'the wall is smooth');
    for (const t of wall) for (const n of t.n) assert.ok(Math.abs(n.z) < 1e-3, 'cap normals do not leak onto the wall');
    tube.dispose();
  }
});

test('C-154: the bonnet is one curved skin from the radiator shell to the dash', () => {
  const { bonnet, partBounds } = build();
  const { front, rear, yBase } = PANELS.bonnet;
  // The skin alone (the mesh also carries the hinge rods and catches).
  const skin = bonnetSkin();
  const tris = triangles(skin);
  // Every face looks outwards and agrees with the normals the light is reckoned from, and those turn in small steps: polished enamel
  // shows a jump as the stave of a barrel.
  for (const t of tris) {
    const face = faceNormal(t);
    for (const n of t.n) assert.ok(face.dot(n) > Math.cos(THREE.MathUtils.degToRad(9)), `a face ${THREE.MathUtils.radToDeg(face.angleTo(n)).toFixed(1)} degrees off its normal at ${t.p[0].x.toFixed(3)}, ${t.p[0].y.toFixed(3)}`);
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) assert.ok(t.n[a].angleTo(t.n[b]) < THREE.MathUtils.degToRad(12), 'normals jump across a strip');
  }
  const crown = bonnetSection(rear).filter((p) => p.y > rear.crownY - 0.02).map((p) => p.x).sort((a, b) => a - b);
  for (let i = 1; i < crown.length; i++) assert.ok(crown[i] - crown[i - 1] < 0.055, `a strip ${(crown[i] - crown[i - 1]).toFixed(3)} m wide in the middle of the driver's view`);

  // The arch: every skin triangle above the shoulders has normals that turn across it.
  const arch = tris.filter((t) => t.p.every((p) => p.y > front.shoulderY + 0.002 && p.y < front.crownY + 1e-6) && Math.abs(faceNormal(t).z) < 0.5);
  assert.ok(arch.length >= PANELS.bonnet.archSteps * 4 - 4, `arch triangles: ${arch.length}`);
  const flat = arch.filter(isFlat).length;
  assert.equal(flat, 0, 'no flat-shaded step on the arch (the old extrusion had one per step)');
  // From the driver's seat the crown looks up, and the normals lean smoothly outwards towards the shoulders.
  for (const t of arch) for (const [k, n] of t.n.entries()) {
    assert.ok(n.y > 0.05, 'arch normals look up');
    assert.ok(Math.sign(n.x) === Math.sign(t.p[k].x) || Math.abs(n.x) < 0.12, 'and lean to their own side');
  }

  // It fits what it joins: inside the radiator shell's outline at the front (half-width 0.33, shoulders at 1.00),
  // wider at the dash than at the radiator, no higher than the dash's brass edge (1.112), and on the frame.
  const fs = bonnetSection(front);
  const rs = bonnetSection(rear);
  assert.ok(Math.max(...fs.map((p) => Math.abs(p.x))) <= 0.33, 'front section inside the shell');
  assert.ok(Math.max(...rs.map((p) => Math.abs(p.x))) > Math.max(...fs.map((p) => Math.abs(p.x))) + 0.01, 'tapers to the radiator');
  assert.ok(partBounds.bonnet.max.y < 1.112 && partBounds.bonnet.max.y > 1.09, `crown ${partBounds.bonnet.max.y}`);
  assert.ok(Math.abs(partBounds.bonnet.min.y - yBase) < 1e-6, 'stands on the frame line');
  assert.ok(partBounds.bonnet.max.z >= 1.26 && partBounds.bonnet.max.z < 1.275, 'meets the back of the shell');
  assert.ok(partBounds.bonnet.min.z <= 0.19 && partBounds.bonnet.min.z > 0.15, 'meets the dash, not through it');
  // Symmetric left to right.
  assert.ok(Math.abs(partBounds.bonnet.min.x + partBounds.bonnet.max.x) < 1e-6);

  const all = bonnet.geometry.getAttribute('position').count / 3;
  assert.ok(all > tris.length && all <= 360, `bonnet triangles: ${all}`);
  skin.dispose();
  bonnet.geometry.dispose();
});

test('U-065: the bonnet throws a whole shadow: skin and closing faces have an inside from every side', () => {
  // Into the shadow map go the faces turned away from the sun. Of a closed shape those cover the same ground as the ones turned to it.
  const all = [...triangles(bonnetSkin()), ...triangles(bonnetClosing())];
  for (const sun of [[1, 2.5, 0], [1, 1, 0], [0, 1, 1], [0, 1, -1], [-0.6, 1, 0.7]].map((d) => new THREE.Vector3(...d).normalize())) {
    let [lit, away] = [0, 0];
    for (const t of all) {
      const area = new THREE.Vector3().subVectors(t.p[1], t.p[0]).cross(new THREE.Vector3().subVectors(t.p[2], t.p[0])).dot(sun) / 2;
      if (area > 0) lit += area;
      else away -= area;
    }
    assert.ok(away > lit * 0.95 && away < lit * 1.05, `sun ${sun.toArray().map((v) => v.toFixed(2))}: ${away.toFixed(2)} m2 in shadow of ${lit.toFixed(2)}`);
  }
});

test('C-154: the radiator shell is the bonnet front section, a little proud, with room for the script', () => {
  const r = PANELS.radiatorShell;
  const f = PANELS.bonnet.front;
  // Level with the bonnet, not an arch above it: 10 to 25 mm proud at the crown and at the sides, same shoulder height.
  assert.ok(r.crownY - f.crownY >= 0.01 && r.crownY - f.crownY <= 0.025, `shell crown ${r.crownY} over bonnet ${f.crownY}`);
  assert.ok(r.halfWidth - f.halfWidthShoulder >= 0.01 && r.halfWidth - f.halfWidthShoulder <= 0.025);
  assert.equal(r.shoulderY, f.shoulderY);
  // With its bevel the shell tops out at 1.130: still 18 mm above the dash's brass edge (1.112), under the windscreen foot.
  assert.ok(r.crownY + r.bevel < 1.14, 'shell top below the windscreen foot');
  // A band of brass at least 9 cm deep between the honeycomb and the crown for the script, and a frame all round.
  assert.ok(r.crownY - r.opening.crownY >= 0.09);
  assert.ok(r.halfWidth - r.opening.halfWidth >= 0.06 && r.opening.sillY - r.baseY >= 0.05);
  const shape = radiatorShellShape();
  assert.equal(shape.holes.length, 1);
  const pts = shape.getPoints(16);
  const top = Math.max(...pts.map((p) => p.y));
  assert.ok(Math.abs(top - (r.crownY - r.baseY)) < 1e-9, 'outline reaches the crown');
  assert.ok(Math.max(...pts.map((p) => Math.abs(p.x))) <= r.halfWidth + 1e-9);
  // Nearly level across the middle half: at a quarter of the width out, the top is within 2 cm of the crown.
  const middle = pts.filter((p) => Math.abs(p.x) < r.halfWidth / 2 && p.y > r.shoulderY - r.baseY);
  assert.ok(middle.length >= 8 && middle.every((p) => r.crownY - r.baseY - p.y < 0.02), 'level-topped');
});

test('C-154: four crowned mudguards with turned-down edges, in one mesh', () => {
  const { mudguards, partBounds } = build();
  const tris = triangles(mudguards.geometry);
  const m = PANELS.mudguard;

  // One draw call for the four (they were four meshes), inside the triangle allowance.
  assert.ok(tris.length <= 2600, `mudguard triangles: ${tris.length}`);

  // Top surface: normals turn along the strip and across its crown; none of it is flat-shaded.
  const top = tris.filter((t) => faceNormal(t).y > 0.75);
  assert.ok(top.length > 4 * m.rings * 2, `top triangles: ${top.length}`);
  assert.equal(top.filter(isFlat).length, 0, 'no flat-shaded step along the top');
  for (const t of top) for (const n of t.n) assert.ok(n.y > 0.5, 'top normals look up');

  // The ends are closed properly: every flat end triangle faces away from the strip (a fan from the middle of this
  // thin arch would turn some of them inside out), so none of them looks up at the sky.
  const flatUp = tris.filter((t) => isFlat(t) && faceNormal(t).y > 0.75);
  assert.equal(flatUp.length, 0, 'no end triangle turned inside out');
  // And the whole mesh is closed and faces outwards: its volume is that of four strips of sheet.
  let volume = 0;
  for (const t of tris) volume += t.p[0].dot(new THREE.Vector3().crossVectors(t.p[1], t.p[2])) / 6;
  assert.ok(volume > 0.004 && volume < 0.03, `mudguard metal volume: ${volume}`);

  // The section: crowned (edges lower than the middle), a lip turned down below the sheet, wound once round.
  const sec = mudguardSection();
  const mid = sec.find(([u]) => u === 0);
  assert.ok(Math.abs(mid[1]) < 1e-12, 'the crown line is the path itself');
  assert.ok(Math.min(...sec.map(([, v]) => v)) <= -(m.crown + m.lip) + 1e-9, 'lip below the crown');
  assert.ok(Math.max(...sec.map(([, v]) => v)) === 0, 'nothing above the crown line, so the old extents hold');

  for (const [name, box] of Object.entries(partBounds)) {
    if (!name.startsWith('mudguard')) continue;
    // C-123: inside the one car footprint.
    assert.ok(box.min.x > -fp.halfWidth && box.max.x < fp.halfWidth, `${name} inside the footprint width: ${box.min.x} ${box.max.x}`);
    assert.ok(box.min.z > -fp.rear && box.max.z < fp.front, `${name} inside the footprint length: ${box.min.z} ${box.max.z}`);
    // The mud tint in modelTGeometry.ts reads the height: its band runs from 0.42 to 0.70 m.
    assert.ok(box.min.y > 0.33 && box.min.y < 0.42 && box.max.y > 0.8 && box.max.y < 0.86, `${name} heights ${box.min.y} to ${box.max.y}`);
    // Over its wheel: centred on x 0.68, wider than the tyre.
    const side = name.endsWith('left') ? 1 : -1;
    assert.ok(Math.abs((box.min.x + box.max.x) / 2 - side * m.x) < 1e-6, `${name} centred on its wheel line`);
  }

  // Clear of the tyre at rest: no point of a mudguard within the wheel's 0.38 m radius plus 1.5 cm, inside the tyre's width.
  const pos = mudguards.geometry.getAttribute('position');
  let closest = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i));
    if (x < 0.655 || x > 0.765) continue;
    const wheelZ = pos.getZ(i) > 0 ? m.front.wheelZ : m.rear.wheelZ;
    closest = Math.min(closest, Math.hypot(pos.getZ(i) - wheelZ, pos.getY(i) - m.wheelCentreY));
  }
  assert.ok(closest > 0.395, `mudguard to wheel centre: ${closest}`);
  mudguards.geometry.dispose();
});

test('C-154: the car carries the panels, and its enamel is calmer than a mirror', async () => {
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
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? { width: 128, height: 128, style: {}, getContext: () => ctx } : {}) },
  });
  try {
    const { buildFordModelT } = await import('../src/sim/modelTGeometry.ts');
    const modelT = buildFordModelT();
    const bonnet = modelT.chassisGroup.getObjectByName('bonnet');
    const guards = modelT.chassisGroup.getObjectByName('mudguards');
    assert.ok(bonnet && guards, 'bonnet and mudguards are on the chassis');
    assert.equal(guards.material, modelT.fenderPaint, 'mudguards keep the mud-tinted paint');
    assert.equal(bonnet.material.envMapIntensity, PANEL_PAINT.bonnet.envMapIntensity);
    assert.equal(guards.material.envMapIntensity, PANEL_PAINT.mudguards.envMapIntensity);
    assert.ok(bonnet.material.envMapIntensity < 0.5 && guards.material.envMapIntensity < 0.6, 'less sky than the body sides throw back');
    assert.ok(bonnet.material.color.r < 0.1, 'black');
    assert.deepEqual(Object.keys(modelT.panelBounds).sort(),
      ['bonnet', 'mudguard-front-left', 'mudguard-front-right', 'mudguard-rear-left', 'mudguard-rear-right']);
    // No separate extruded mudguard meshes left behind.
    let extrudedBlack = 0;
    modelT.chassisGroup.traverse((o) => {
      if (o.isMesh && o.geometry?.type === 'ExtrudeGeometry' && o.material === modelT.fenderPaint) extrudedBlack++;
    });
    assert.equal(extrudedBlack, 0);
    modelT.dispose();
  } finally {
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  }
});
