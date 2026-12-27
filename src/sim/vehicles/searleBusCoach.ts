// The coachwork of Searle's bus: body panels, canvas roof and curtains, benches (U-077). Sizes in searleBusTable.ts, shapes from
// skins.ts. What meets on the bus meets here: the panels, the rail and the canvas over it follow one line round the body
// (`waist`), and every curtain hangs from the roof's edge as the table draws it.
import * as THREE from 'three';
import { BUS, roofEdgeAt } from './searleBusTable';
import { V, box, rounded, skin, tube } from './skins';

/** What a part is made of: searleBus.ts turns it into a material, a cell of the picture and a colour. */
export type Stuff = 'paint' | 'guard' | 'canvasRoof' | 'canvas' | 'canvasRoll' | 'canvasFlap' | 'canvasPlain' | 'leather' | 'leatherPlain' | 'wood' | 'steel' | 'dark';
export type Put = (part: string, stuff: Stuff, g: THREE.BufferGeometry) => void;

const { tub, back, doorway, rail, roof } = BUS;
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const SIDES = [1, -1] as const;
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** The body's outline seen from above, on the side `s`: where it widens behind the driver, along it, round the corner to the doorway. */
function waist(s: 1 | -1): THREE.Vector3[] {
  const w = back.halfWidth;
  return [
    ...rounded([V(s * tub.halfWidth, 0, back.front), V(s * w, 0, back.front), V(s * w, 0, back.front - 0.12)], 0.04, 2).slice(0, -1),
    ...steps(3).map((t) => V(s * w, 0, lerp(back.front - 0.12, back.rear + back.bend, t))),
    ...rounded([V(s * w, 0, back.rear + back.bend), V(s * w, 0, back.rear), V(s * (w - back.bend), 0, back.rear)], back.bend * 1.99, 4).slice(1, -1),
    ...steps(2).map((t) => V(s * lerp(w - back.bend, doorway.halfWidth, t), 0, back.rear)),
  ];
}

/** The direction out of the body at each point of a line round it. */
function outwards(line: THREE.Vector3[], s: 1 | -1): THREE.Vector3[] {
  return line.map((_, i) => {
    const d = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize();
    return V(-d.z * s, 0, d.x * s);
  });
}

/** Half width of the lower body beside the driver at height y: a little rounder than flat, and drawn in at the sill. */
export function tubHalfWidth(y: number): number {
  const t = clamp((y - tub.sill) / (tub.top - tub.sill), 0, 1);
  return tub.halfWidth - tub.bulge + tub.bulge * Math.sin(Math.PI * t) - 0.022 * (1 - smoothstep(t, 0, 0.09));
}

export function putPanels(put: Put): void {
  for (const s of SIDES) {
    // Beside the driver: outside, lining, and the edge turned in towards the wheel.
    const zRear = (y: number) => (y >= back.bottom ? tub.rear : lerp(tub.rearAtSill, tub.rear, (y - tub.sill) / (back.bottom - tub.sill)));
    const heights = [tub.top, 1.07, 0.98, 0.86, 0.74, 0.63, 0.58, 0.555, tub.sill];
    put('tub', 'paint', skin(heights.map((y) => [
      ...steps(4).map((t) => V(s * tubHalfWidth(y), y, lerp(tub.front, zRear(y), t))),
      V(s * back.innerHalfWidth, y, zRear(y) - 0.02),
    ]), { facing: V(s, 0, 0) }));
    put('tub', 'leatherPlain', skin([tub.top, 0.9, 0.72, tub.sill].map((y) => steps(2).map((t) => V(s * (tub.halfWidth - tub.sheet), y, lerp(tub.front, zRear(y) + 0.03, t)))), { facing: V(-s, 0, 0) }));

    // Behind: a panel with a bead under it, bent round the corner.
    const line = waist(s);
    const out = outwards(line, s);
    const panel = [[back.top, 0], [lerp(back.top, back.bottom, 0.4), 0.005], [back.bottom + 0.016, 0], [back.bottom + 0.012, 0.007], [back.bottom - 0.002, 0.007], [back.bottom - 0.006, 0], [back.bottom - 0.01, -0.02]];
    put('back', 'paint', skin(panel.map(([y, o]) => line.map((p, i) => p.clone().addScaledVector(out[i], o).setY(y))), { facing: V(s, 0, -0.4) }));
    // Turned under to the frame, and closed by the tail in the same outline.
    const under = [[back.bottom - 0.01, back.halfWidth - 0.02], ...[0.75, 0.45, 0].map((a) => {
      const k = Math.asin(1 - a); // round, from under the panel to upright beside the frame
      return [back.bottom - 0.01 - back.turnUnder * (1 - Math.cos(k)) * 1.6, lerp(back.innerHalfWidth, back.halfWidth - 0.02, a)];
    }), [back.floor - 0.03, back.innerHalfWidth]] as [number, number][];
    // It starts behind the slanted edge of the front body, which would show daylight otherwise.
    const zs = (y: number) => [y > 0.9 ? back.front - 0.02 : tub.rearAtSill + 0.03, -1.3, -1.8, -2.2, back.rear + 0.012];
    put('back', 'paint', skin(under.map(([y, x]) => zs(y).map((z) => V(s * x, y, z))), { facing: V(s, -0.5, 0) }));
    put('tail', 'paint', skin(under.map(([y, x]) => [doorway.halfWidth, lerp(doorway.halfWidth, x, 0.5), x].map((at) => V(s * at, y, back.rear + 0.012))), { facing: V(0, 0, -1) }));

    // One rail from the windscreen to the doorway; the door post stands from the floor to the roof.
    const top = [V(s * (tub.halfWidth - 0.012), rail.y, tub.front - 0.01), V(s * (tub.halfWidth - 0.012), rail.y, -0.2), ...line.map((p, i) => p.clone().addScaledVector(out[i], -0.004).setY(rail.y))];
    put('rail', 'dark', tube(top, rail.radius, 3));
    put('door-post', 'wood', box(s * (doorway.halfWidth - 0.026), s * (doorway.halfWidth + 0.006), back.floor, roofEdgeAt(back.rear) + 0.03, back.rear - 0.012, back.rear + 0.034));

    // The driver's door on both sides: a dark gap round it, two hinges at its rear edge.
    const d = BUS.door;
    const gap = rounded([V(0, tub.top - 0.004, d.front), V(0, d.bottom, d.front), V(0, d.bottom, d.rear), V(0, tub.top - 0.004, d.rear)], d.corner, 3);
    const onPanel = (points: THREE.Vector3[]) => points.map((p) => p.clone().setX(s * (tubHalfWidth(p.y) + 0.0005)));
    const cut = (a: THREE.Vector3[]) => a.flatMap((p, i) => (i && p.distanceTo(a[i - 1]) > 0.2 ? [a[i - 1].clone().lerp(p, 0.33), a[i - 1].clone().lerp(p, 0.67), p] : [p]));
    put('door', 'dark', tube(onPanel(cut(gap)), 0.0038, 3));
    for (const y of [0.78, 1.0]) {
      const x = tubHalfWidth(y);
      put('door', 'steel', box(s * (x - 0.004), s * (x + 0.006), y - 0.011, y + 0.011, d.rear - 0.05, d.rear + 0.05));
    }
  }
}

/** Height of the canvas over the hoops at u (-1 to 1 across) and z; it sags a little between them. */
function roofTop(u: number, z: number): number {
  const i = clamp(roof.hoops.findIndex((h) => z >= h), 1, roof.hoops.length - 1);
  const t = clamp((z - roof.hoops[i]) / (roof.hoops[i - 1] - roof.hoops[i]), 0, 1);
  return roofEdgeAt(z) + roof.crown * (1 - u * u) - roof.sag * Math.sin(Math.PI * t) * (1 - u ** 8);
}

export function putRoof(put: Put): void {
  const w = roof.halfWidth;
  const [front, rear] = [roof.line[0][0], roof.line[roof.line.length - 1][0]];
  const stations = [front, ...roof.hoops.flatMap((h, i) => (i ? [lerp(roof.hoops[i - 1], h, 0.5), h] : [h])), rear];
  // The hem turns down all round.
  const across = steps(10).map((t) => 1 - 2 * t);
  const edge = 1 - 0.018 / w;
  const row = (z: number) => {
    const e = roofEdgeAt(z);
    return [V(w + 0.004, e - roof.hem, z), V(w + 0.003, e - 0.014, z), ...across.map((u) => V(u * w * edge, roofTop(u * edge, z), z)), V(-w - 0.003, e - 0.014, z), V(-w - 0.004, e - roof.hem, z)];
  };
  put('roof', 'canvasRoof', skin(stations.map(row), { crease: 62, facing: V(0, 1, 0) }));
  for (const [z, d] of [[front, 1], [rear, -1]])
    put('roof', 'canvasPlain', skin([[0, 0], [0.012, 0.008], [roof.hem, 0.01]].map(([down, out]) => [1 + 0.004 / w, ...across.slice(1, -1), -1 - 0.004 / w].map((u) => V(u * w, roofTop(clamp(u, -1, 1), z) - down, z + d * out))), { facing: V(0, 0, d) }));
  // Seen from inside: the lining, and the wooden hoops that carry it.
  put('roof', 'canvasPlain', skin(steps(6).map((t) => lerp(front, rear, t)).map((z) => steps(6).map((t) => 1 - 2 * t).map((u) => V(u * (w - 0.004), roofEdgeAt(z) + roof.crown * (1 - u * u) - 0.02, z))), { facing: V(0, -1, 0) }));
  for (const z of roof.hoops) put('hoop', 'wood', tube(steps(5).map((t) => 1 - 2 * t).map((u) => V(u * (w - 0.045), roofEdgeAt(z) + roof.crown * (1 - u * u) - 0.03, z)), 0.014, 3));
  for (const s of SIDES) {
    put('hoop', 'wood', tube([V(s * (w - 0.02), roofEdgeAt(front) - 0.03, front - 0.02), ...[-0.3, -1.4].map((z) => V(s * (w - 0.02), roofEdgeAt(z) - 0.03, z)), V(s * (w - 0.02), roofEdgeAt(rear) - 0.03, rear + 0.02)], 0.012, 3));
    for (const z of BUS.posts) put('post', 'wood', tube([V(s * (back.halfWidth - 0.006), rail.y, z), V(s * (back.halfWidth - 0.006), roofEdgeAt(z) - 0.01, z)], 0.016, 6));
  }

  // Luggage rails: one bent tube each, on short uprights.
  const k = BUS.rack;
  const onRoof = (z: number) => roofTop(k.halfWidth / w, z);
  for (const [a, e] of k.loops) {
    const y = (z: number) => onRoof(z) + k.height - 0.03;
    const loop = rounded([V(k.halfWidth, y(a) - 0.03, a), V(k.halfWidth, y(e), e), V(-k.halfWidth, y(e), e), V(-k.halfWidth, y(a) - 0.03, a)], k.bend, 3, true);
    put('rack', 'canvasPlain', tube(loop, k.radius, 4, true));
    for (const s of SIDES)
      for (const t of [0.14, 0.5, 0.86]) {
        const z = lerp(a, e, t);
        put('rack', 'canvasPlain', tube([V(s * k.halfWidth, onRoof(z) - 0.01, z), V(s * k.halfWidth, lerp(y(a) - 0.03, y(e), t), z)], k.radius * 0.85, 3));
      }
  }
  // Canvas rolled up between them, with two straps.
  const r = BUS.roll;
  const lumps = (t: number, a: number) => r.radius * (0.93 + 0.05 * Math.sin(t * 31 + a) + 0.05 * Math.sin(t * 13 - 2 * a)) * (1 - 0.16 * Math.exp(-(((Math.abs(t - 0.5) - 0.24) / 0.02) ** 2))) * (t < 0.01 || t > 0.99 ? 0.72 : 1);
  put('roll', 'canvasRoll', tube(steps(10).map((t) => V(lerp(-r.halfLength, r.halfLength, t), roofTop(lerp(-r.halfLength, r.halfLength, t) / w, r.z) + r.radius * 0.82, r.z + 0.008 * Math.sin(t * 9))), lumps, 7));
  for (const t of [0.26, 0.74]) {
    const x = lerp(-r.halfLength, r.halfLength, t);
    put('roll', 'leatherPlain', tube([V(x - 0.012, roofTop(x / w, r.z) + r.radius * 0.82, r.z), V(x + 0.012, roofTop(x / w, r.z) + r.radius * 0.82, r.z)], r.radius * 0.9, 7));
  }
}

/** Folds of hanging cloth: 0 in the valley, 1 on the ridge, no two alike. */
const fold = (u: number, n: number, seed: number) => {
  const a = u * n * Math.PI * 2 + 1.3 * Math.sin(u * 7 + seed) + seed;
  return (0.5 + 0.5 * Math.sin(a)) ** 1.5 * (0.7 + 0.3 * Math.sin(a * 0.37 + seed));
};

export function putCanvas(put: Put): void {
  const c = BUS.curtain;
  const h = BUS.drape;
  for (const s of SIDES) {
    // The side curtain rolled up under the roof's edge: it sags between its straps and is drawn in under them.
    const at = (z: number) => V(s * (roof.halfWidth - 0.014), roofEdgeAt(z) - roof.hem - 0.012, z);
    const stops = [c.from, ...c.ties, c.to];
    const path = [at(c.from), ...stops.slice(1).flatMap((e, i) => [0.12, 0.5, 0.88, 1].map((t) => {
      const p = at(lerp(stops[i], e, t));
      p.y -= 0.022 * Math.sin(Math.PI * t) + 0.004 * Math.sin(p.z * 23 + s);
      return p;
    }))];
    const drawn = (z: number) => Math.max(...c.ties.map((t) => Math.exp(-(((z - t) / 0.05) ** 2))));
    const radius = (t: number, a: number) => {
      const z = lerp(c.from, c.to, t);
      const end = t < 0.001 || t > 0.999 ? 0.6 : 1;
      return c.radius * end * (1 + 0.09 * Math.sin(z * 17 + a) + 0.07 * Math.sin(z * 41 - 2 * a) - 0.32 * drawn(z)) * (1 + 0.12 * Math.cos(a));
    };
    put('curtain-roll', 'canvasRoll', tube(path, radius, 6));
    for (const z of c.ties) {
      const p = at(z);
      put('curtain-roll', 'leatherPlain', tube([p.clone().add(V(0, 0, 0.008)), p.clone().add(V(0, 0, -0.008))], c.radius * 0.86, 6));
      // The strap goes up over the roof's side rail and its end hangs down.
      put('curtain-roll', 'leatherPlain', skin([0, 0.5, 1].map((t) => [-1, 1].map((e) => V(p.x + s * (0.026 + 0.004 * t), p.y + 0.035 - 0.125 * t, z + e * 0.009 + 0.006 * t))), { facing: V(s, 0, 0) }));
    }
    // A bunch of cloth that has come out of the roll, as on the plate.
    const b = at(c.loose + 0.07);
    put('curtain-roll', 'canvasRoll', tube([V(0, 0.012, 0.1), V(0.012, 0.0, 0.06), V(0.02, -0.018, 0), V(0.018, -0.045, -0.06), V(0.01, -0.07, -0.1)].map((p) => b.clone().add(V(s * p.x, p.y, p.z))), (t, a) => 0.034 * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08))) * (1 + 0.2 * Math.sin(3 * a + t * 8)), 6));

    // Behind the driver a curtain drawn together and tied to the rail.
    const xIn = tub.halfWidth + 0.055;
    put('drape', 'canvas', skin(steps(6).map((v) => {
      const width = v < 0.55 ? 0.72 + 0.28 * smoothstep(v, 0, 0.55) : lerp(1, 0.2, smoothstep(v, 0.55, 1.02));
      const mid = lerp((h.front + h.rear) / 2, h.front - 0.09, v * v);
      return steps(15).map((u) => {
        const deep = (0.018 + 0.03 * (1 - width)) * (0.35 + 0.65 * smoothstep(v, 0, 0.3));
        return V(s * (xIn + deep * (2 * fold(u, 4.5, 1 + s) - 1)), lerp(roofEdgeAt(h.front) - 0.03, rail.y + 0.012, v), mid + (0.5 - u) * width * (h.front - h.rear));
      });
    }), { crease: 70, facing: V(s, 0, 0) }));

    // The closed rear corner: one canvas from the side, round the corner, to the door post, buttoned over the rail.
    const line = waist(s);
    const from = line.findIndex((p) => p.z < h.corner);
    const round = [V(line[from].x, 0, h.corner), ...line.slice(from)].flatMap((p, i, a) => (i ? [a[i - 1].clone().lerp(p, 0.5), p] : [p]));
    const out = outwards(round, s);
    const length = round.reduce<number[]>((l, p, i) => [...l, i ? l[i - 1] + p.distanceTo(round[i - 1]) : 0], []);
    put('drape', 'canvas', skin([0, 0.2, 0.45, 0.72, 0.88, 1].map((v) => {
      const over = smoothstep(v, 0.72, 0.86);
      return round.map((p, i) => {
        const u = length[i] / length[length.length - 1];
        const loose = Math.sin(Math.PI * Math.min(1, v * 1.02)) * 0.7 + 0.3 * v;
        const y = lerp(roofEdgeAt(p.z) - 0.016 + (Math.abs(p.x) < 0.69 ? roof.crown * (1 - (p.x / roof.halfWidth) ** 2) * 0.8 : 0), h.foot, v);
        const q = p.clone().addScaledVector(out[i], -0.004 + 0.025 * Math.max(over, smoothstep(u, 0.62, 0.97)) + (0.042 - 0.03 * over) * loose * fold(u, 5.5, 2.2 + s) * (i === round.length - 1 ? 0 : 1)).setY(y);
        if (i === 0) q.z += 0.05 * v * v - 0.02 * Math.sin(Math.PI * v); // the free edge hangs in a curve
        return q;
      });
    }), { crease: 70, facing: V(s, 0, -0.6) }));
  }

  // The storm flap over the windscreen: folded up on itself, so it lies in slanting folds above a straight hem.
  const v = BUS.valance;
  const z0 = roof.line[0][0] - 0.004;
  const wide = v.halfWidth;
  put('valance', 'canvasFlap', skin(steps(3).map((t) => steps(24).map((k) => {
    const u = 1 - 2 * k;
    const saw = (((k * v.folds + t * 0.55) % 1) + 1) % 1;
    const bulge = saw < 0.75 ? saw / 0.75 : (1 - saw) / 0.25;
    return V(u * wide, roofEdgeAt(z0) + roof.crown * (1 - (u * wide / roof.halfWidth) ** 2) * (1 - t) - 0.02 - v.drop * t - 0.006 * Math.sin(k * 9) * t, z0 - 0.012 + 0.05 * bulge * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)));
  })), { crease: 50, facing: V(0, 0, 1) }));
}

/** How far in from an end a padded block is drawn together, and by how much: its ends are stuffed too, not sawn off. */
const PAD_END = { near: [[0, 0.016], [0.005, 0.007], [0.018, 0.0015], [0.04, 0]], far: [[0, 0.014], [0.012, 0]] } as const;

/** How far the curve must leave the straight line between two corners before it gets a corner of its own, in metres. */
const PAD_BEND = 0.0015;

/** A padded block: `ring` is its outline across at each place along it, pressed in at every other seam. The driver's bench, close to his eye
 * (`near`), is bent round between its points too. */
function pad(ring: (press: number) => THREE.Vector3[], along: THREE.Vector3, pleats: number, detail: 'near' | 'far' = 'far'): THREE.BufferGeometry {
  const ends = PAD_END[detail];
  const long = along.length();
  /** The point between corner i and the next on the curve through their neighbours. */
  const between = (corners: THREE.Vector3[], i: number) =>
    corners[i].clone().add(corners[i + 1]).multiplyScalar(9 / 16).addScaledVector(corners[Math.max(0, i - 1)], -1 / 16).addScaledVector(corners[Math.min(corners.length - 1, i + 2)], -1 / 16);
  // Only where the curve leaves the straight line: a flat back needs no more corners. The same corners in every row.
  const plain = ring(0.5);
  const bends = plain.map((p, i) => detail === 'near' && i < plain.length - 1 && new THREE.Line3(p, plain[i + 1]).closestPointToPoint(between(plain, i), true, new THREE.Vector3()).distanceTo(between(plain, i)) > PAD_BEND);
  const row = (t: number, press: number, drawnIn = 0) => {
    const corners = ring(press);
    const n = corners.length;
    const middle = corners.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(n);
    const round = corners.flatMap((p, i) => (bends[i] ? [p.clone(), between(corners, i)] : [p.clone()]));
    return round.map((p) => p.addScaledVector(middle.clone().sub(p).normalize(), drawnIn).addScaledVector(along, t - 0.5));
  };
  const rows = [
    ...ends.map(([at, by]) => row(at / long, 1, by)),
    ...Array.from({ length: pleats - 1 }, (_, i) => row((i + 1) / pleats, (i + 1) % 2 ? 0 : 0.5)),
    ...[...ends].reverse().map(([at, by]) => row(1 - at / long, 1, by)),
  ];
  return skin(rows, { wrap: true, caps: true, crease: 80 });
}

/** Outline of a cushion in its own plane: a along its depth, b up. */
const cushionRing = (depth: number, height: number, press: number): [number, number][] => {
  const [d, soft] = [depth / 2, 0.012 * press];
  return [[-d + 0.01, 0], [-d, 0.4 * height], [-d + 0.012, height - 0.012], [-d * 0.6, height + 0.006 - soft], [0, height + 0.012 - soft], [d * 0.6, height + 0.006 - soft], [d - 0.016, height - 0.014], [d, 0.4 * height], [d - 0.01, 0]];
};

export function putBenches(put: Put): void {
  const { driver, side } = BUS.benches;
  const inside = tub.halfWidth - tub.sheet - 0.008;
  // The driver's: a cushion on a box, and a back that leans.
  const thick = 0.1;
  put('driver-bench', 'leather', pad((press) => cushionRing(driver.depth, thick, press).map(([a, b]) => V(0, driver.y - thick + b - 0.006, driver.z - a)), V(2 * inside, 0, 0), 6, 'near'));
  put('driver-bench', 'wood', box(-inside, inside, back.floor, driver.y - thick - 0.004, driver.z - driver.depth / 2, driver.z + driver.depth / 2 - 0.04));
  const foot = driver.z - driver.depth / 2;
  const lean = 0.045;
  const backRing = (press: number): [number, number][] => [[-0.075, 0], [-0.08, 0.2], [-0.085, 0.36], [-0.079, 0.403], [-0.058, 0.426], [-0.035, 0.43], [-0.012, 0.421], [0.004, 0.396], [0.007 - 0.006 * press, 0.355], [0.003 - 0.014 * press, 0.29], [-0.012 * press, 0.2], [0.008 - 0.012 * press, 0.06], [0, 0]];
  put('driver-bench', 'leather', pad((press) => backRing(press).map(([a, b]) => V(0, driver.y + b - 0.02, foot + a - lean * (b / 0.42))), V(2 * inside, 0, 0), 6, 'near'));

  // Along the sides, with no corners where they lie against the wall: a cushion on a boarded front, and a padded back that stands on the body's rail and rolls over at the top.
  const wall = back.halfWidth - 0.05;
  const [zMid, length] = [(side.front + side.rear) / 2, side.front - side.rear];
  for (const s of SIDES) {
    put('side-bench', 'leather', pad((press) => cushionRing(side.depth, 0.07, press).filter((_, i) => i !== 1).map(([a, b]) => V(s * (wall - side.depth / 2 - a), side.y - 0.07 + b - 0.006, zMid)), V(0, 0, length), 8));
    put('side-bench', 'wood', box(s * (wall - side.depth + 0.03), s * (wall - side.depth + 0.05), back.floor, side.y - 0.068, side.front, side.rear));
    const y0 = rail.y + 0.008;
    const outline = (press: number): [number, number][] => [[0.668, y0], [0.68, y0 + 0.235], [0.668, y0 + 0.264], [0.634, y0 + 0.262], [0.617, y0 + 0.23], [0.634, y0 + 0.19], [0.622 + 0.014 * press, y0 + 0.09], [0.634, side.y - 0.01], [0.66, side.y - 0.01]];
    put('side-bench', 'leather', pad((press) => outline(press).map(([x, y]) => V(s * x, y, zMid)), V(0, 0, length), 8));
  }
}
