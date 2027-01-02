// C-211: the carved detail of the old fronts: mouldings with a true outline and ornaments that are modelled once and stand everywhere.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { ORNAMENTS, ornamentShapes } = await import('../src/sim/render/ornaments.ts');
const { PROFILES, levelMoulding, archMoulding } = await import('../src/sim/render/mouldings.ts');
const { MEASURED } = await import('../src/sim/frontMeasures.ts');
const { frontLayout } = await import('../src/sim/frontLayout.ts');
const { TOWN_BUILDINGS } = await import('../src/sim/townBuildings.ts');
const { Parts, drawPart } = await import('../src/sim/render/frontParts.ts');

const triangles = (g) => (g.index ?? g.attributes.position).count / 3;
const sound = (g, what) => {
  for (const name of ['position', 'normal']) for (const v of g.attributes[name].array) assert.ok(Number.isFinite(v), `${what}: ${name} is no number`);
};

test('C-211: an ornament fills the box it is given, near and far, and gets lighter with the distance', () => {
  for (const name of Object.keys(ORNAMENTS)) {
    const shapes = ornamentShapes(name).filter(Boolean);
    let last = Infinity;
    for (const [k, g] of shapes.entries()) {
      sound(g, name);
      // What the eye sees: the near shape carries the corners of its shadow too.
      const box = new THREE.Box3();
      for (let i = 0; i < triangles(g) * 3; i++) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i) : i));
      const { min, max } = box;
      const off = Math.max(Math.abs(min.x + 0.5), Math.abs(max.x - 0.5), Math.abs(min.y), Math.abs(max.y - 1));
      assert.ok(off < (k ? 0.12 : 0.005), `${name}, shape ${k}: ${off.toFixed(3)} off its box`);
      assert.ok(triangles(g) <= last, `${name}: shape ${k} is heavier than the one before`);
      last = triangles(g);
    }
    // Dalgety's crest stands once in the town; the others are repeated.
    assert.ok(triangles(shapes[0]) <= (['yearCrest', 'corinthian'].includes(name) ? 1250 : 1100), `${name}: ${triangles(shapes[0])} triangles near by`);
  }
});

test('C-211: a moulding looks out of its wall, and its far shape keeps the reach', () => {
  for (const name of Object.keys(PROFILES)) {
    const reach = [false, true].map((far) => {
      const g = levelMoulding(name, -2, 2, 1, 1.3, 0, 0.2, [], false, far);
      sound(g, name);
      const { position: p, normal: n } = g.attributes;
      let area = 0;
      const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      const at = g.index ? (i) => g.index.getX(i) : (i) => i;
      for (let i = 0; i < triangles(g) * 3; i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, at(i + k)));
        area += b.clone().sub(a).cross(c.clone().sub(a)).z / 2;
      }
      assert.ok(Math.abs(area - 4 * 0.3) < 0.02, `${name}: shows ${area.toFixed(3)} m² of 1.2 to the street`);
      assert.ok(n.count === p.count);
      g.computeBoundingBox();
      return g.boundingBox.max.z;
    });
    assert.ok(Math.abs(reach[0] - reach[1]) < 0.03, `${name}: ${reach}`);
  }
  sound(archMoulding('rim', [0, 1, 2, 3, 4].map((k) => { const a = (Math.PI * k) / 4; const n = [-Math.cos(a), Math.sin(a)]; return { p: n, n }; }), 0.1, 0, 0.1), 'arch');
});

test('C-211: no part of a measured front is broken', () => {
  for (const b of TOWN_BUILDINGS.filter((x) => x.row && MEASURED[x.row.id])) {
    const layout = frontLayout(b);
    for (const p of layout.parts) {
      if (p.part.is === 'opening') continue;
      const to = { wall: new Parts(), trim: new Parts(), relief: new Parts(), joint: new Parts(), faces: new Parts(), ornaments: [] };
      drawPart(p, 0, layout.levels.at(-1), to);
      for (const x of Object.values(to)) if (x instanceof Parts) for (const g of x.list) sound(g, `${b.row.id}, ${p.name}`);
      for (const o of to.ornaments) assert.ok(o.at.elements.every(Number.isFinite) && o.at.determinant() > 0, `${b.row.id}, ${p.name}`);
    }
  }
});
