// The sheet-metal panels of the player's Model T (C-147): the bonnet and the four mudguards.
//
//   PANELS (numbers)  ->  sections  ->  loft() (rings joined, creased normals)  ->  two meshes on the chassis group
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
   * near-upright sides from the frame to the shoulder, then one arch over the top, the radiator shell's own curve.
   * The crown stays level with the dash top; the shell stands above it (see ISSUES.md C-147, what is left).
   */
  bonnet: {
    yBase: 0.56,
    front: { z: 1.262, halfWidthBase: 0.326, halfWidthShoulder: 0.316, shoulderY: 1.0, crownY: 1.1 },
    rear: { z: 0.188, halfWidthBase: 0.345, halfWidthShoulder: 0.336, shoulderY: 1.0, crownY: 1.1 },
    /** Steps over each half of the arch. */
    archSteps: 10,
    /** Hinge rods: one along the crown, one along each shoulder. */
    hinge: { radius: 0.0055, sides: 6 },
    /** Hold-down catches at the foot of each side panel, as fractions of the bonnet's length from the dash. */
    catches: { at: [0.22, 0.78], width: 0.05, height: 0.045, proud: 0.008 },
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

/**
 * Joins closed rings of the same length into one skin with flat end caps, facing outwards whichever way the rings
 * were wound. Returns a non-indexed geometry with creased normals.
 */
export function loft(rings: THREE.Vector3[][], creaseDegrees: number): THREE.BufferGeometry {
  const n = rings[0].length;
  const positions: number[] = [];
  for (const ring of rings) for (const p of ring) positions.push(p.x, p.y, p.z);
  const index: number[] = [];
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      const c = a + n;
      const d = b + n;
      index.push(a, b, d, a, d, c);
    }
  }
  // End caps as fans round each end ring's middle (the sections used here can all be seen whole from their middle).
  const cap = (r: number, flip: boolean) => {
    const mid = new THREE.Vector3();
    for (const p of rings[r]) mid.add(p);
    mid.multiplyScalar(1 / n);
    const m = positions.length / 3;
    positions.push(mid.x, mid.y, mid.z);
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      if (flip) index.push(m, a, b);
      else index.push(m, b, a);
    }
  };
  cap(0, false);
  cap(rings.length - 1, true);

  // Signed volume tells which way the skin faces; turn every triangle if it faces inwards.
  let volume = 0;
  const v = (i: number, k: number) => positions[i * 3 + k];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    volume +=
      v(a, 0) * (v(b, 1) * v(c, 2) - v(b, 2) * v(c, 1)) -
      v(a, 1) * (v(b, 0) * v(c, 2) - v(b, 2) * v(c, 0)) +
      v(a, 2) * (v(b, 0) * v(c, 1) - v(b, 1) * v(c, 0));
  }
  if (volume < 0) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setIndex(index);
  const creased = toCreasedNormals(raw, THREE.MathUtils.degToRad(creaseDegrees));
  raw.dispose();
  return creased;
}

type BonnetEnd = (typeof PANELS.bonnet)['front' | 'rear'];

/** One end of the bonnet as a ring: foot, shoulder, arch to the crown, and the same down the other side. */
export function bonnetSection(end: BonnetEnd): THREE.Vector3[] {
  const { yBase, archSteps } = PANELS.bonnet;
  const half: [number, number][] = [[end.halfWidthBase, yBase], [end.halfWidthShoulder, end.shoulderY]];
  // The radiator shell's curve: leaves the shoulder upright and arrives at the crown nearly level.
  const rise = end.crownY - end.shoulderY;
  const ctrlY = end.shoulderY + rise * 0.89;
  for (let i = 1; i <= archSteps; i++) {
    // Closer steps near the shoulder, where the curve is tightest.
    const t = Math.pow(i / archSteps, 1.6);
    const x = (1 - t) * (1 - t) * end.halfWidthShoulder + 2 * (1 - t) * t * end.halfWidthShoulder;
    const y = (1 - t) * (1 - t) * end.shoulderY + 2 * (1 - t) * t * ctrlY + t * t * end.crownY;
    half.push([x, y]);
  }
  const ring = half.map(([x, y]) => new THREE.Vector3(x, y, end.z));
  for (let i = half.length - 2; i >= 0; i--) ring.push(new THREE.Vector3(-half[i][0], half[i][1], end.z));
  return ring;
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
  const parts: THREE.BufferGeometry[] = [loft([bonnetSection(rear), bonnetSection(front)], PANELS.creaseDegrees)];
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

/** The strip's cross-section as [across, below the crown line], wound once round: top, edge, underside, edge. */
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
