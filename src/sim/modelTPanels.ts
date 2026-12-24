// The sheet-metal panels of the player's Model T (C-154): the bonnet and the four mudguards.
//
//   PANELS (numbers)  ->  sections  ->  bonnetSkin() (normals from the curve), loft() (mudguards: creased normals)  ->  two meshes
//
// Both used to be extruded outlines with one flat face per step, so the enamel showed the sky in stripes: blue bands
// across the bonnet from the driver's seat and white slabs on the mudguards from behind. Here each panel is a set of
// cross-sections joined into one skin whose normals turn with the curve and break only where the metal really folds
// (PANELS.creaseDegrees). To change a shape, change PANELS; to change how the enamel shines, change PANEL_PAINT.
// Everything is in the chassis frame (+X the car's left, +Y up, +Z forward) and metres. The mudguards keep their
// height in the geometry itself, because the mud tint in modelTGeometry.ts reads it.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PANELS = {
  /**
   * Bonnet: four panels on three hinge rods, narrower at the radiator than at the dash. Each end is a section:
   * near-upright sides from the frame to the shoulder, then one arch over the top (ARCH_FULLNESS), the radiator
   * shell's own curve. The crown is level with the dash top; the shell's outline is 15 mm higher, 30 mm with its bevel.
   */
  bonnet: {
    yBase: 0.56,
    front: { z: 1.262, halfWidthBase: 0.326, halfWidthShoulder: 0.316, shoulderY: 1.0, crownY: 1.1 },
    rear: { z: 0.188, halfWidthBase: 0.345, halfWidthShoulder: 0.336, shoulderY: 1.0, crownY: 1.1 },
    /** Steps over each half of the arch, and along the bonnet's length. */
    archSteps: 16,
    lengths: 3,
    /** Hinge rods: one along the crown, one along each shoulder. */
    hinge: { radius: 0.0055, sides: 6 },
    /** Hold-down catches at the foot of each side panel, as fractions of the bonnet's length from the dash. */
    catches: { at: [0.22, 0.78], width: 0.05, height: 0.045, proud: 0.008 },
  },
  /**
   * Brass radiator shell: the bonnet's front section a little proud all round, standing on the frame, level-topped
   * with rounded shoulders as on the reference car (it was an arch 8 cm higher than the bonnet). `opening` is the
   * honeycomb window; the band above it carries the Ford script. Heights are in the chassis frame. The extrusion's
   * bevel adds `bevel` all round the outline, so the built shell tops out at crownY + bevel (1.130) and is
   * halfWidth + bevel (0.345) wide: 30 mm over the bonnet and 18 mm over the dash's brass edge (C-154, left).
   */
  radiatorShell: {
    baseY: 0.44, halfWidth: 0.33, shoulderY: 1.0, crownY: 1.115, z: 1.26, depth: 0.11, bevel: 0.015,
    opening: { halfWidth: 0.255, sillY: 0.495, shoulderY: 0.94, crownY: 1.015 },
  },
  /**
   * Mudguards: a strip of pressed steel that follows `path` over its wheel, lightly crowned, with its edges turned
   * down. `path` is [metres ahead of the wheel centre, height]; the strip's crown runs exactly along it.
   */
  mudguard: {
    x: 0.68,
    width: 0.25,
    crown: 0.011,
    sheet: 0.011,
    lip: 0.024,
    lipFlare: 0.003,
    rings: 20,
    front: { wheelZ: 1.27, path: [[-0.56, 0.4], [-0.34, 0.68], [0, 0.82], [0.32, 0.76], [0.46, 0.62]] },
    rear: { wheelZ: -1.27, path: [[0.52, 0.4], [0.3, 0.74], [0, 0.84], [-0.34, 0.76], [-0.46, 0.58]] },
    wheelCentreY: 0.38,
  },
  /** Faces that meet at more than this are a fold in the metal; at less, one curved surface. */
  creaseDegrees: 38,
} as const;

/**
 * Shape of every arch here (bonnet ends, radiator shell and its opening): a quadratic curve that leaves the shoulder
 * upright and whose control point sits this far up the rise, so the top is nearly level and the shoulders round.
 */
export const ARCH_FULLNESS = 0.89;

/**
 * How the black enamel shows its surroundings. The body's own paint is in modelTGeometry.ts; these two only say how
 * much sky the big upward-facing panels throw back. Brushed 1914 enamel, not a mirror: the bonnet reads black from
 * the driver's seat (C-131 G20) and the mudguards read black from behind.
 */
export const PANEL_PAINT = {
  bonnet: { envMapIntensity: 0.34, roughness: 0.32 },
  mudguards: { envMapIntensity: 0.45, roughness: 0.34 },
} as const;

export interface PanelMaterials {
  bonnet: THREE.Material;
  mudguards: THREE.Material;
}

export interface TouringPanels {
  bonnet: THREE.Mesh;
  mudguards: THREE.Mesh;
  /** Bounds of every named panel in the chassis frame. */
  partBounds: Record<string, THREE.Box3>;
}

type Track = <T extends { dispose: () => void }>(item: T) => T;

/** Middle of a ring and its area vector (square to the ring; its length is the ring's area). */
function ringFrame(ring: THREE.Vector3[]): { mid: THREE.Vector3; area: THREE.Vector3 } {
  const mid = new THREE.Vector3();
  for (const p of ring) mid.add(p);
  mid.multiplyScalar(1 / ring.length);
  const area = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let i = 0; i < ring.length; i++) {
    a.subVectors(ring[i], mid);
    b.subVectors(ring[(i + 1) % ring.length], mid);
    area.addScaledVector(a.cross(b), 0.5);
  }
  return { mid, area };
}

/**
 * Joins closed rings of the same length into one skin with flat end caps, facing outwards whichever way the rings
 * were wound. A ring may be any simple outline (a mudguard's is a thin arch), so the caps are cut into triangles
 * properly, not fanned from the middle. Returns a non-indexed geometry with creased normals.
 */
export function loft(rings: THREE.Vector3[][], creaseDegrees: number): THREE.BufferGeometry {
  const n = rings[0].length;
  const last = rings.length - 1;
  const positions: number[] = [];
  for (const ring of rings) for (const p of ring) positions.push(p.x, p.y, p.z);
  const first = ringFrame(rings[0]);
  const along = ringFrame(rings[1]).mid.sub(first.mid);
  // Seen from the far end, a ring wound anticlockwise gives outward faces with (a, b, d); the other way, swap.
  const swap = first.area.dot(along) < 0;
  const index: number[] = [];
  for (let r = 0; r < last; r++) {
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      const c = a + n;
      const d = b + n;
      if (swap) index.push(a, d, b, a, c, d);
      else index.push(a, b, d, a, d, c);
    }
  }
  const cap = (r: number, outward: THREE.Vector3) => {
    const ring = rings[r];
    const { mid, area } = ringFrame(ring);
    const e1 = new THREE.Vector3().subVectors(ring[1], ring[0]).normalize();
    const e2 = new THREE.Vector3().crossVectors(area.normalize(), e1);
    const flat = ring.map((p) => {
      const q = new THREE.Vector3().subVectors(p, mid);
      return new THREE.Vector2(q.dot(e1), q.dot(e2));
    });
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, [])) {
      ab.subVectors(ring[j], ring[i]);
      ac.subVectors(ring[k], ring[i]);
      if (ab.cross(ac).dot(outward) >= 0) index.push(r * n + i, r * n + j, r * n + k);
      else index.push(r * n + i, r * n + k, r * n + j);
    }
  };
  cap(0, along.clone().negate());
  cap(last, ringFrame(rings[last]).mid.sub(ringFrame(rings[last - 1]).mid));

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setIndex(index);
  const creased = toCreasedNormals(raw, THREE.MathUtils.degToRad(creaseDegrees));
  raw.dispose();
  return creased;
}

type BonnetEnd = (typeof PANELS.bonnet)['front' | 'rear'];

/**
 * Where the arch's strips meet, 0 at the shoulder and 1 on the crown. Every strip takes the same share of the curve's length and turn
 * together, so none is wide at the crown, in the middle of the driver's view, and none jumps at the shoulder, where the curve is tight.
 */
function archSteps(end: BonnetEnd, steps: number): number[] {
  const rise = (end.crownY - end.shoulderY) * ARCH_FULLNESS;
  const last = end.crownY - end.shoulderY - rise;
  const FINE = 400;
  const share = [0];
  let [length, turn] = [0, 0];
  const lengths = [0];
  const turns = [0];
  for (let i = 0; i < FINE; i++) {
    const t = (i + 0.5) / FINE;
    length += Math.hypot(t * end.halfWidthShoulder, (1 - t) * rise + t * last);
    turn = Math.atan2(((i + 1) / FINE) * end.halfWidthShoulder, (1 - (i + 1) / FINE) * rise + ((i + 1) / FINE) * last);
    lengths.push(length);
    turns.push(turn);
  }
  for (let i = 1; i <= FINE; i++) share.push((lengths[i] / length + turns[i] / turn) / 2);
  return Array.from({ length: steps + 1 }, (_, k) => (k === steps ? 1 : share.findIndex((v) => v >= k / steps - 1e-12) / FINE));
}

/** The right half of a section, foot to crown: each point with the direction the metal faces there (across, up), from the curve itself. */
function bonnetHalf(end: BonnetEnd): { x: number; y: number; nx: number; ny: number }[] {
  const { yBase, archSteps: steps } = PANELS.bonnet;
  const at = archSteps(end, steps);
  const w = end.halfWidthShoulder;
  const ctrlY = end.shoulderY + (end.crownY - end.shoulderY) * ARCH_FULLNESS;
  const slant = Math.atan2(end.halfWidthBase - w, end.shoulderY - yBase);
  const half: { x: number; y: number; nx: number; ny: number }[] = [
    { x: end.halfWidthBase, y: yBase, nx: Math.cos(slant), ny: Math.sin(slant) },
    { x: w, y: end.shoulderY, nx: 1, ny: 0 },
  ];
  for (let i = 1; i <= steps; i++) {
    const t = at[i];
    const across = t * w;
    const up = (1 - t) * (ctrlY - end.shoulderY) + t * (end.crownY - ctrlY);
    const len = Math.hypot(across, up);
    half.push({
      x: (1 - t) * (1 - t) * w + 2 * (1 - t) * t * w,
      y: (1 - t) * (1 - t) * end.shoulderY + 2 * (1 - t) * t * ctrlY + t * t * end.crownY,
      // Straight up on the crown, where the two halves meet.
      nx: i === steps ? 0 : up / len,
      ny: i === steps ? 1 : across / len,
    });
  }
  return half;
}

/** One end of the bonnet as a ring: foot, shoulder, arch to the crown, and the same down the other side. */
export function bonnetSection(end: BonnetEnd): THREE.Vector3[] {
  const half = bonnetHalf(end).map(({ x, y }) => new THREE.Vector3(x, y, end.z));
  return [...half, ...half.slice(0, -1).reverse().map((p) => new THREE.Vector3(-p.x, p.y, p.z))];
}

/**
 * The bonnet's skin, dash to radiator, open at the ends and below, where the dash, the shell and the frame close it. Its normals come
 * from the curve, not from the triangles: normals averaged over long thin triangles lean one way at the dash and another at the
 * radiator, and polished enamel shows that as the staves of a barrel (Gilles, 24 Dec 2026).
 */
export function bonnetSkin(): THREE.BufferGeometry {
  const { front, rear, lengths } = PANELS.bonnet;
  const ends = [bonnetHalf(rear), bonnetHalf(front)];
  const span = front.z - rear.z;
  const n = ends[0].length;
  const ring = (f: number) => {
    const right = ends[0].map((a, i) => {
      const b = ends[1][i];
      const nx = THREE.MathUtils.lerp(a.nx, b.nx, f);
      const ny = THREE.MathUtils.lerp(a.ny, b.ny, f);
      // The bonnet narrows towards the radiator, so its sides face a little forward.
      const nz = -(nx * (b.x - a.x) + ny * (b.y - a.y)) / span;
      return {
        p: new THREE.Vector3(THREE.MathUtils.lerp(a.x, b.x, f), THREE.MathUtils.lerp(a.y, b.y, f), rear.z + span * f),
        n: new THREE.Vector3(nx, ny, nz).normalize(),
      };
    });
    const mirrored = right.slice(0, n - 1).reverse().map(({ p, n: m }) => ({ p: new THREE.Vector3(-p.x, p.y, p.z), n: new THREE.Vector3(-m.x, m.y, m.z) }));
    return [...right, ...mirrored];
  };
  const rings = Array.from({ length: lengths + 1 }, (_, i) => ring(i / lengths));
  const positions: number[] = [];
  const normals: number[] = [];
  for (let r = 0; r < lengths; r++) {
    for (let i = 0; i + 1 < rings[r].length; i++) {
      const [a, b, c, d] = [rings[r][i], rings[r][i + 1], rings[r + 1][i], rings[r + 1][i + 1]];
      for (const v of [a, d, b, a, c, d]) {
        positions.push(v.p.x, v.p.y, v.p.z);
        normals.push(v.n.x, v.n.y, v.n.z);
      }
    }
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  skin.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return skin;
}

/**
 * Closes the bonnet below and at both ends. Never seen, but without it the bonnet hardly throws a shadow: into the shadow map three.js
 * draws the faces turned away from the sun, and an open skin has almost none.
 */
export function bonnetClosing(): THREE.BufferGeometry {
  const { front, rear } = PANELS.bonnet;
  const [back, fore] = [bonnetSection(rear), bonnetSection(front)];
  const positions: number[] = [];
  const face = (out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const turned = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).dot(out) < 0;
    for (const v of turned ? [a, c, b] : [a, b, c]) positions.push(v.x, v.y, v.z);
  };
  for (const [ring, z] of [[back, -1], [fore, 1]] as const) {
    // Every third corner will do for a face nobody sees; the shoulders are kept.
    const few = ring.filter((_, i) => i < 2 || i > ring.length - 3 || i % 3 === 1);
    for (let i = 1; i + 1 < few.length; i++) face(new THREE.Vector3(0, 0, z), few[0], few[i], few[i + 1]);
  }
  const down = new THREE.Vector3(0, -1, 0);
  const last = back.length - 1;
  face(down, back[0], back[last], fore[last]);
  face(down, back[0], fore[last], fore[0]);
  const closing = new THREE.BufferGeometry();
  closing.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  closing.computeVertexNormals();
  return closing;
}

/**
 * The radiator shell's outline with its honeycomb opening, for extrusion: x across, y up from the shell's foot
 * (PANELS.radiatorShell.baseY).
 */
export function radiatorShellShape(): THREE.Shape {
  const r = PANELS.radiatorShell;
  const outline = (path: THREE.Path, halfWidth: number, footY: number, shoulderY: number, crownY: number) => {
    const ctrlY = shoulderY + (crownY - shoulderY) * ARCH_FULLNESS;
    path.moveTo(-halfWidth, footY - r.baseY);
    path.lineTo(halfWidth, footY - r.baseY);
    path.lineTo(halfWidth, shoulderY - r.baseY);
    path.quadraticCurveTo(halfWidth, ctrlY - r.baseY, 0, crownY - r.baseY);
    path.quadraticCurveTo(-halfWidth, ctrlY - r.baseY, -halfWidth, shoulderY - r.baseY);
    path.closePath();
  };
  const shape = new THREE.Shape();
  outline(shape, r.halfWidth, r.baseY, r.shoulderY, r.crownY);
  const hole = new THREE.Path();
  outline(hole, r.opening.halfWidth, r.opening.sillY, r.opening.shoulderY, r.opening.crownY);
  shape.holes.push(hole);
  return shape;
}

function rodBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides: number): THREE.BufferGeometry {
  const dir = b.clone().sub(a);
  const rod = new THREE.CylinderGeometry(radius, radius, dir.length(), sides, 1).toNonIndexed();
  rod.applyMatrix4(
    new THREE.Matrix4().compose(
      a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()),
      new THREE.Vector3(1, 1, 1)
    )
  );
  return rod;
}

function buildBonnet(): THREE.BufferGeometry {
  const { front, rear, hinge, catches, yBase } = PANELS.bonnet;
  const parts: THREE.BufferGeometry[] = [bonnetSkin(), bonnetClosing()];
  // Hinge rods, half sunk in the skin: along the crown and along each shoulder.
  const lift = hinge.radius * 0.35;
  parts.push(
    rodBetween(new THREE.Vector3(0, rear.crownY + lift, rear.z), new THREE.Vector3(0, front.crownY + lift, front.z), hinge.radius, hinge.sides)
  );
  for (const side of [1, -1]) {
    parts.push(
      rodBetween(
        new THREE.Vector3(side * (rear.halfWidthShoulder + lift), rear.shoulderY, rear.z),
        new THREE.Vector3(side * (front.halfWidthShoulder + lift), front.shoulderY, front.z),
        hinge.radius,
        hinge.sides
      )
    );
    for (const f of catches.at) {
      const z = THREE.MathUtils.lerp(rear.z, front.z, f);
      const x = THREE.MathUtils.lerp(rear.halfWidthBase, front.halfWidthBase, f);
      const box = new THREE.BoxGeometry(catches.proud * 2, catches.height, catches.width).toNonIndexed();
      box.translate(side * x, yBase + catches.height * 0.5 + 0.01, z);
      parts.push(box);
    }
  }
  // toCreasedNormals keeps no uv; the rods and boxes do. One layout for the merge.
  parts.forEach((g) => g.deleteAttribute('uv'));
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

type MudguardEnd = (typeof PANELS.mudguard)['front' | 'rear'];

/**
 * The strip's cross-section as [across, below the crown line], wound once round: top, edge, underside, edge.
 * toCreasedNormals() treats points in the same 1 cm cell as one: keep points that must not share a normal either
 * 10 mm or more apart or on faces more than creaseDegrees apart (the top edge and the lip are, at 63 degrees).
 */
export function mudguardSection(): [number, number][] {
  const { width, crown, sheet, lip, lipFlare } = PANELS.mudguard;
  const w = width / 2;
  const top = (u: number) => -crown * (u / w) * (u / w);
  const out: [number, number][] = [];
  for (const f of [-1, -0.5, 0, 0.5, 1]) out.push([f * w, top(f * w)]);
  out.push([w + lipFlare, top(w) - lip * 0.35], [w + lipFlare * 0.5, top(w) - lip], [w - sheet * 0.8, top(w) - lip]);
  for (const f of [1, 0, -1]) out.push([f * (w - sheet), top(f * (w - sheet)) - sheet]);
  out.push([-(w - sheet * 0.8), top(w) - lip], [-(w + lipFlare * 0.5), top(w) - lip], [-(w + lipFlare), top(w) - lip * 0.35]);
  return out;
}

function buildMudguard(end: MudguardEnd, side: 1 | -1): THREE.BufferGeometry {
  const { x, rings, wheelCentreY } = PANELS.mudguard;
  const curve = new THREE.SplineCurve(end.path.map(([dz, y]) => new THREE.Vector2(end.wheelZ + dz, y)));
  const section = mudguardSection();
  const skin: THREE.Vector3[][] = [];
  for (let r = 0; r <= rings; r++) {
    const u = r / rings;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    // Outward: square to the path, on the side away from the wheel centre.
    let nz = -t.y;
    let ny = t.x;
    if (nz * (p.x - end.wheelZ) + ny * (p.y - wheelCentreY) < 0) {
      nz = -nz;
      ny = -ny;
    }
    skin.push(section.map(([across, below]) => new THREE.Vector3(side * x + across, p.y + below * ny, p.x + below * nz)));
  }
  return loft(skin, PANELS.creaseDegrees);
}

/** Builds the bonnet and the mudguards. The materials are the caller's; PANEL_PAINT is applied by the caller too. */
export function buildTouringPanels(materials: PanelMaterials, track: Track): TouringPanels {
  const partBounds: Record<string, THREE.Box3> = {};
  const bounded = (name: string, g: THREE.BufferGeometry) => {
    g.computeBoundingBox();
    partBounds[name] = g.boundingBox!.clone();
    return g;
  };

  const bonnet = new THREE.Mesh(track(bounded('bonnet', buildBonnet())), materials.bonnet);
  bonnet.name = 'bonnet';
  bonnet.castShadow = true;
  bonnet.receiveShadow = true;

  const guards = [
    bounded('mudguard-front-left', buildMudguard(PANELS.mudguard.front, 1)),
    bounded('mudguard-front-right', buildMudguard(PANELS.mudguard.front, -1)),
    bounded('mudguard-rear-left', buildMudguard(PANELS.mudguard.rear, 1)),
    bounded('mudguard-rear-right', buildMudguard(PANELS.mudguard.rear, -1)),
  ];
  const mudguards = new THREE.Mesh(track(mergeGeometries(guards)), materials.mudguards);
  guards.forEach((g) => g.dispose());
  mudguards.name = 'mudguards';
  mudguards.castShadow = true;

  return { bonnet, mudguards, partBounds };
}
