// The sheet-metal panels of the player's Model T (C-154): the bonnet and the four mudguards.
//
//   PANELS (numbers)  ->  sections  ->  bonnetSkin() (normals from the curve), loft() (mudguards: creased normals)  ->  two meshes
//
// Both used to be extruded outlines with one flat face per step, so the enamel showed the sky in stripes: blue bands
// across the bonnet from the driver's seat and white slabs on the mudguards from behind. Here each panel is a set of
// cross-sections joined into one skin whose normals turn with the curve and break only where the metal really folds
// (PANELS.creaseDegrees). To change a shape, change PANELS; to change how the enamel shines, change ENAMEL.
// Everything is in the chassis frame (+X the car's left, +Y up, +Z forward) and metres. The mudguards keep their
// height in the geometry itself, because the mud tint in modelTGeometry.ts reads it.
import * as THREE from 'three';
import { FORD } from './vehicles/fordTable';
import { V, skin } from './vehicles/skins';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { radiator, bonnet: hood, mudguard: guard, wheel } = FORD;
/** Bevel round the edge of the radiator shell. */
const BEVEL = 0.015;
/** [metres ahead of the wheel centre, height] of a mudguard's line. */
const overWheel = (path: readonly (readonly [number, number])[], wheelZ: number) => path.map(([z, y]) => [z - wheelZ, y] as const);

/** The sizes come from FORD (vehicles/fordTable.ts); here stands how the skins are made. */
export const PANELS = {
  /**
   * Bonnet: four panels on three hinge rods, narrower and lower at the radiator than at the dash. Each end is a section:
   * near-upright sides from the frame to the shoulder, a straight slope and a level top, the radiator shell's own
   * outline with its corners rounder towards the dash. The shell stands 12 mm proud of it, 27 mm with its bevel.
   */
  bonnet: {
    yBase: hood.foot,
    front: { z: radiator.back + 0.002, halfWidthBase: radiator.half - 0.02, halfWidthShoulder: radiator.half - 0.027, shoulderY: radiator.shoulder - 0.008, crownY: radiator.crown - 0.027, top: radiator.top - 0.012, round: 0.022 },
    rear: { z: hood.back, halfWidthBase: hood.half + 0.008, halfWidthShoulder: hood.half, shoulderY: hood.shoulder, crownY: hood.crown, top: hood.top, round: hood.round },
    /** Steps round each corner, and along the bonnet's length. */
    cornerSteps: 5,
    lengths: 2,
    /** Hinge rods: one along the crown, one along each shoulder. */
    hinge: { radius: 0.0055, sides: 6 },
    /** Hold-down catches at the foot of each side panel, as fractions of the bonnet's length from the dash. */
    catches: { at: [0.22, 0.78], width: 0.05, height: 0.045, proud: 0.008 },
  },
  /**
   * Brass radiator shell: the bonnet's front section a little proud all round, level-topped with rounded shoulders.
   * `opening` is the honeycomb window; the band above it carries the Ford script. The extrusion's bevel adds `bevel`
   * all round the outline, so the built shell has the table's width and height.
   */
  radiatorShell: {
    baseY: radiator.foot + BEVEL, halfWidth: radiator.half - BEVEL, shoulderY: radiator.shoulder - 0.006, crownY: radiator.crown - BEVEL, top: radiator.top - 0.006, round: 0.02,
    z: radiator.back + BEVEL, depth: radiator.front - radiator.back - 2 * BEVEL, bevel: BEVEL,
    /** The honeycomb's window is square; all above it is the brass tank. */
    opening: { halfWidth: radiator.half - radiator.frame, sillY: radiator.foot + 0.042, crownY: radiator.crown - radiator.tank, round: 0.012 },
  },
  /**
   * Mudguards: a strip of pressed steel that follows `path` over its wheel, lightly crowned, with its edges turned
   * down. `path` is [metres ahead of the wheel centre, height]; the strip's crown runs exactly along it.
   */
  mudguard: {
    x: (guard.inner + guard.outer) / 2,
    width: guard.outer - guard.inner - 0.006,
    crown: 0.011,
    sheet: 0.011,
    lip: 0.024,
    lipFlare: 0.003,
    rings: 12,
    front: { wheelZ: wheel.base / 2, path: overWheel(guard.front, wheel.base / 2) },
    rear: { wheelZ: -wheel.base / 2, path: overWheel(guard.rear, -wheel.base / 2) },
    wheelCentreY: wheel.radius,
  },
  /** Faces that meet at more than this are a fold in the metal; at less, one curved surface. */
  creaseDegrees: 38,
} as const;

/**
 * The Ford's one black enamel: body, bonnet, mudguards, boards and wheels. `envMapIntensity` is how much of the sky it
 * throws back: old brushed enamel, not a mirror, so that the panels that look up read black like the sides (C-131 G20,
 * C-207). Three.js reads that number only when the material holds the sky picture itself, not through
 * `scene.environment`; hence `setSky` in modelTGeometry.ts.
 */
export const ENAMEL = { color: 0x121315, roughness: 0.3, metalness: 0.14, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 0.3 } as const;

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
 * The right half of the Ford's section, from its shoulder to the middle of its crown: a straight slope to a level top, both corners
 * rounded. Each point has the direction the metal faces there (across, up), from the curve itself.
 */
function crownHalf({ halfWidth, shoulderY, crownY, top, round, foot }: { halfWidth: number; shoulderY: number; crownY: number; top: number; round: number; foot: readonly [number, number] }, steps: number) {
  const points = [foot, [halfWidth, shoulderY], [top, crownY - 0.004], [0, crownY]] as const;
  const out: { x: number; y: number; nx: number; ny: number }[] = [];
  for (const i of [1, 2]) {
    const [a, p, b] = [points[i - 1], points[i], points[i + 1]];
    const toward = (q: readonly [number, number]) => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const k = Math.min(0.48, round / d);
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k] as const;
    };
    const [from, to] = [toward(a), toward(b)];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const at = (c: 0 | 1) => (1 - t) ** 2 * from[c] + 2 * t * (1 - t) * p[c] + t * t * to[c];
      const along = (c: 0 | 1) => (1 - t) * (p[c] - from[c]) + t * (to[c] - p[c]);
      const len = Math.hypot(along(0), along(1));
      out.push({ x: at(0), y: at(1), nx: along(1) / len, ny: -along(0) / len });
    }
  }
  // Straight up on the crown, where the two halves meet.
  return [...out, { x: 0, y: crownY, nx: 0, ny: 1 }];
}

/** The right half of a section of the bonnet, foot to crown. */
function bonnetHalf(end: BonnetEnd): { x: number; y: number; nx: number; ny: number }[] {
  const { yBase, cornerSteps } = PANELS.bonnet;
  const slant = Math.atan2(end.halfWidthBase - end.halfWidthShoulder, end.shoulderY - yBase);
  return [
    { x: end.halfWidthBase, y: yBase, nx: Math.cos(slant), ny: Math.sin(slant) },
    ...crownHalf({ ...end, halfWidth: end.halfWidthShoulder, foot: [end.halfWidthBase, yBase] }, cornerSteps),
  ];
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
      for (const v of [a, b, d, a, d, c]) {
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
  const shape = new THREE.Shape();
  const half = crownHalf({ ...r, foot: [r.halfWidth, r.baseY] }, 4);
  shape.moveTo(-r.halfWidth, 0);
  shape.lineTo(r.halfWidth, 0);
  for (const { x, y } of [...half, ...half.slice(0, -1).reverse().map((p) => ({ ...p, x: -p.x }))]) shape.lineTo(x, y - r.baseY);
  shape.closePath();
  const { halfWidth: w, sillY, crownY, round } = r.opening;
  const [low, high] = [sillY - r.baseY, crownY - r.baseY];
  const hole = new THREE.Path();
  hole.moveTo(-w + round, low);
  hole.lineTo(w - round, low);
  hole.absarc(w - round, low + round, round, -Math.PI / 2, 0, false);
  hole.lineTo(w, high - round);
  hole.absarc(w - round, high - round, round, 0, Math.PI / 2, false);
  hole.lineTo(-w + round, high);
  hole.absarc(-w + round, high - round, round, Math.PI / 2, Math.PI, false);
  hole.lineTo(-w, low + round);
  hole.absarc(-w + round, low + round, round, Math.PI, Math.PI * 1.5, false);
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

/** Builds the bonnet and the mudguards. The materials are the caller's, made from ENAMEL. */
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

  // From the front ones a plate goes down to the frame, or the road would show between wheel and bonnet; it is seen from both sides.
  const aprons = [1, -1].flatMap((s) => [1, -1].map((out) => {
    const edge = guard.front.slice(0, -1);
    const top = edge.map(([z, y]) => V(s * (guard.inner + 0.004), y - 0.018, z));
    const low = edge.map(([z, y]) => V(s * (FORD.frame.x + 0.03), Math.min(y - 0.02, FORD.bonnet.foot + 0.01), Math.min(z, FORD.radiator.back)));
    const plate = skin([top, low], { facing: V(out * s, out * -0.5, 0) });
    plate.deleteAttribute('uv');
    return plate;
  }));
  const guards = [
    bounded('mudguard-front-left', buildMudguard(PANELS.mudguard.front, 1)),
    bounded('mudguard-front-right', buildMudguard(PANELS.mudguard.front, -1)),
    bounded('mudguard-rear-left', buildMudguard(PANELS.mudguard.rear, 1)),
    bounded('mudguard-rear-right', buildMudguard(PANELS.mudguard.rear, -1)),
  ];
  const mudguards = new THREE.Mesh(track(mergeGeometries([...guards, ...aprons])), materials.mudguards);
  for (const g of [...guards, ...aprons]) g.dispose();
  mudguards.name = 'mudguards';
  mudguards.castShadow = true;

  return { bonnet, mudguards, partBounds };
}
