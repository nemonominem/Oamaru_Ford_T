// The 1914 fittings on the player's Model T (C-131 part 2b): gas head lamps and their generator, kerosene side and
// tail lamps, the Ford script and the running boards. HISTORY.md H-083; gaps G8, G10 and G11 of the qa branch's
// research/model-t-1914-2026-12-18/findings.md.
//
//   FITTINGS (numbers)  ->  part builders  ->  PartBin (one merged mesh per material)  ->  chassis group
//
// To move or resize something, change FITTINGS; to change how the lamps burn, change LAMP_LIGHT. Every part is baked
// in the chassis frame (+X the car's left, +Y up, +Z forward) and merged with the others of its material, so all the
// fittings cost about as many draw calls as the plain cylinders they replaced. PartBin records each part's bounds
// under a name, and tests/modelTouring.test.mjs checks those against the body and the C-123 car footprint.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FORD_SCRIPT_BOUNDS, FORD_SCRIPT_STROKES, sampleStroke } from './fordScript';

export const FITTINGS = {
  /** Gas head lamps on forks either side of the radiator, clear of the shell (x 0.345) and above the mudguards. */
  headLamp: { x: 0.47, y: 0.92, z: 1.385, rimRadius: 0.115 },
  /** Kerosene side lamps on the ends of the wooden dash. */
  sideLamp: { x: 0.585, y: 1.03, z: 0.245, width: 0.082, height: 0.1, depth: 0.084 },
  /**
   * Kerosene tail lamp on the driver's side of the back panel: the left on US cars, so the right (-X) on this
   * right-hand-drive one (H-083: inferred from Ford's reversible 1915 bracket). 3 in red lens.
   */
  tailLamp: { x: -0.4, y: 0.79, z: -1.43, radius: 0.043, redLens: 0.038 },
  /** Acetylene generator on the left running board, between the doors. */
  generator: { x: 0.665, z: -0.53, lowerRadius: 0.055, lowerHeight: 0.16, upperRadius: 0.042, upperHeight: 0.1 },
  /** Pressed-steel boards from mudguard to mudguard, with raised diamonds around a plain panel for the script. */
  runningBoard: {
    x: 0.64, top: 0.4075, width: 0.24, thickness: 0.035, zFront: 0.72, zRear: -0.76,
    diamond: { across: 0.048, along: 0.066, ridgeWidth: 0.008, ridgeHeight: 0.0035, border: 0.012 },
    script: { z: -0.02, length: 0.3, panelMargin: 0.025, relief: 0.0045 },
  },
  /** Script stamped on the radiator's top tank, in the band between the honeycomb and the shell's crown. */
  radiatorScript: { y: 1.121, z: 1.385, length: 0.19, relief: 0.004 },
} as const;

/** How the lamps burn. Intensities are the renderer's, chosen by eye against the night reference shots. */
export const LAMP_LIGHT = {
  gas: { color: 0xfff1c4, intensity: 28, range: 36, angle: Math.PI / 5, penumbra: 0.55, decay: 1.6, coneOpacity: 0.55 },
  /** Kerosene flames glow behind their glass and throw no light on the road. */
  kerosene: { flameGlow: 1.5, redGlow: 1.3 },
} as const;

export interface LampState {
  lit: boolean;
  /** 0 in daylight to 1 at night: how far the beams show in the air. */
  night: number;
  /** Strength of the head lamps, 1 at a fast idle. */
  level: number;
}

export interface FittingMaterials {
  brass: THREE.Material;
  glass: THREE.Material;
  boards: THREE.Material;
}

export interface TouringFittings {
  group: THREE.Group;
  headlights: [THREE.SpotLight, THREE.SpotLight];
  headlightBulbs: [THREE.Mesh, THREE.Mesh];
  headlightCones: [THREE.Mesh, THREE.Mesh];
  setLamps: (state: LampState) => void;
  /** Bounds of every named part in the chassis frame. */
  partBounds: Record<string, THREE.Box3>;
}

type Track = <T extends { dispose: () => void }>(item: T) => T;
type Vec3 = readonly [number, number, number];

/** Collects geometry by material and merges each collection into one mesh, remembering every part's bounds. */
class PartBin {
  readonly bounds: Record<string, THREE.Box3> = {};
  private readonly byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(part: string, material: THREE.Material, geometry: THREE.BufferGeometry, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(1, 1, 1)
      )
    );
    flat.computeBoundingBox();
    (this.bounds[part] ??= new THREE.Box3()).union(flat.boundingBox!);
    const list = this.byMaterial.get(material);
    if (list) list.push(flat);
    else this.byMaterial.set(material, [flat]);
  }

  /** One mesh for everything collected under `material`. */
  mesh(material: THREE.Material, name: string, track: Track, castShadow = false): THREE.Mesh {
    const list = this.byMaterial.get(material) ?? [];
    const mesh = new THREE.Mesh(track(mergeGeometries(list)), material);
    list.forEach((g) => g.dispose());
    mesh.name = name;
    mesh.castShadow = castShadow;
    return mesh;
  }
}

const FORWARD: Vec3 = [Math.PI / 2, 0, 0]; // a lathe or cylinder's +Y axis turned to +Z
const lathe = (profile: readonly (readonly [number, number])[], segments = 24) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
const cylinder = (top: number, bottom: number, height: number, segments = 14) =>
  new THREE.CylinderGeometry(top, bottom, height, segments);
const tube = (points: readonly Vec3[], radius: number, segments: number) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, 6, false);

/** Triangles with flat normals from a list of corner positions (three per triangle). */
function facets(corners: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((corners.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** The Ford script as raised metal in the XY plane, facing +Z, centred, `length` metres long. */
function scriptGeometry(length: number, relief: number): THREE.BufferGeometry {
  const b = FORD_SCRIPT_BOUNDS;
  const k = length / (b.maxX - b.minX);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const out: number[] = [];
  for (const stroke of FORD_SCRIPT_STROKES) {
    const pts = sampleStroke(stroke).map(([x, y, w]) => [(x - cx) * k, (y - cy) * k, (w * k) / 2] as const);
    // At each point: outer foot, inner crown, on both sides of the pen's path.
    const rows = pts.map(([x, y, half], i) => {
      const a = pts[Math.max(0, i - 1)];
      const c = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const nx = -(c[1] - a[1]) / len;
      const ny = (c[0] - a[0]) / len;
      const crown = half * 0.62;
      return [
        [x + nx * half, y + ny * half, 0],
        [x + nx * crown, y + ny * crown, relief],
        [x - nx * crown, y - ny * crown, relief],
        [x - nx * half, y - ny * half, 0],
      ];
    });
    for (let i = 0; i < rows.length - 1; i++) {
      for (let e = 0; e < 3; e++) {
        const [p, q, r, s] = [rows[i][e], rows[i][e + 1], rows[i + 1][e + 1], rows[i + 1][e]];
        out.push(...p, ...q, ...r, ...p, ...r, ...s);
      }
    }
  }
  return facets(out);
}

/** Raised diamond tread for a board `width` across (X) and `length` along (Z), lying on y 0, clear of the panel. */
function diamondTread(width: number, length: number, panel: { z: number; halfX: number; halfZ: number }): THREE.BufferGeometry {
  const { across, along, ridgeWidth, ridgeHeight, border } = FITTINGS.runningBoard.diamond;
  const maxX = width / 2 - border;
  const maxZ = length / 2 - border;
  const out: number[] = [];
  const allowed = (x: number, z: number) =>
    Math.abs(x) <= maxX + 1e-6 && Math.abs(z) <= maxZ + 1e-6 && !(Math.abs(x) < panel.halfX && Math.abs(z - panel.z) < panel.halfZ);
  const ridge = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nx = (-(z1 - z0) / len) * (ridgeWidth / 2);
    const nz = ((x1 - x0) / len) * (ridgeWidth / 2);
    const [a, b] = [[x0, ridgeHeight, z0], [x1, ridgeHeight, z1]];
    for (const side of [1, -1]) {
      const [c, d] = [[x0 + nx * side, 0, z0 + nz * side], [x1 + nx * side, 0, z1 + nz * side]];
      if (side > 0) out.push(...a, ...c, ...d, ...a, ...d, ...b);
      else out.push(...a, ...d, ...c, ...a, ...b, ...d);
    }
  };
  // Lattice nodes on alternate half-steps; each edge runs to the next row, half a diamond to either side.
  const rows = Math.floor((maxZ * 2) / (along / 2));
  const cols = Math.ceil(width / across) + 1;
  for (let j = 0; j < rows; j++) {
    const z0 = -maxZ + (j * along) / 2;
    for (let i = -cols; i <= cols; i++) {
      const x0 = (i + (j % 2) / 2) * across;
      for (const dx of [across / 2, -across / 2]) {
        if (allowed(x0, z0) && allowed(x0 + dx, z0 + along / 2)) ridge(x0, z0, x0 + dx, z0 + along / 2);
      }
    }
  }
  return facets(out);
}

export function buildTouringFittings(mats: FittingMaterials, track: Track): TouringFittings {
  const group = new THREE.Group();
  group.name = 'touring-fittings';
  const bin = new PartBin();
  const { brass, glass, boards } = mats;

  const lampBlack = track(new THREE.MeshStandardMaterial({ color: 0x101011, roughness: 0.34, metalness: 0.2 }));
  // Darker than the shell, as the stamping's shadowed edges read, or the word is lost in the polish.
  const stampedBrass = track(new THREE.MeshStandardMaterial({ color: 0x7a5420, roughness: 0.42, metalness: 0.8 }));
  /** Silvered reflector of the gas lamps: the glow of the lit burner is its emissive term. */
  const reflector = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9ccc8, emissive: 0xffc663, emissiveIntensity: 0, roughness: 0.22, metalness: 0.55, side: THREE.DoubleSide,
    })
  );
  const flameGlass = track(
    new THREE.MeshStandardMaterial({ color: 0xb9b39c, emissive: 0xff9c38, emissiveIntensity: 0, roughness: 0.18, metalness: 0.1 })
  );
  const redGlass = track(
    new THREE.MeshStandardMaterial({ color: 0x8e1410, emissive: 0xff2412, emissiveIntensity: 0, roughness: 0.16, metalness: 0.1 })
  );

  // Gas head lamps: black drum, brass rim, chimney band and cap, silvered bowl with its burner behind clear glass.
  const { headLamp } = FITTINGS;
  const headlightBulbs: THREE.Mesh[] = [];
  const headlightCones: THREE.Mesh[] = [];
  const headlights: THREE.SpotLight[] = [];
  const gas = LAMP_LIGHT.gas;
  const coneGeo = track(new THREE.ConeGeometry(0.55, 6.2, 14, 1, true));
  // The cone's point is +Y; turned so it sits at the lamp (local z -3.1) and the beam opens towards +Z.
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = track(beamMaterial());
  const bowlGeo = track(lathe([[0.002, -0.055], [0.035, -0.05], [0.065, -0.034], [0.086, -0.006], [0.097, 0.036]]));
  bowlGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const hx = side * headLamp.x;
    const { y: hy, z: hz } = headLamp;
    const name = 'head-lamp';
    bin.add(name, lampBlack, lathe([[0.001, -0.087], [0.035, -0.084], [0.07, -0.066], [0.093, -0.03], [0.1, 0], [0.1, 0.048]]), [hx, hy, hz], FORWARD);
    bin.add(name, brass, lathe([[0.1, 0.04], [0.112, 0.042], [0.115, 0.052], [0.112, 0.064], [0.102, 0.068], [0.095, 0.063], [0.095, 0.048]]), [hx, hy, hz], FORWARD);
    bin.add(name, brass, new THREE.CylinderGeometry(0.104, 0.104, 0.05, 16, 1, true, Math.PI * 0.68, Math.PI * 0.64), [hx, hy, hz - 0.004], FORWARD);
    bin.add(name, brass, cylinder(0.036, 0.042, 0.03), [hx, hy + 0.114, hz - 0.004]);
    bin.add(name, lampBlack, cylinder(0.031, 0.031, 0.012), [hx, hy + 0.134, hz - 0.004]);
    bin.add(name, brass, lathe([[0.044, 0], [0.045, 0.004], [0.034, 0.013], [0.012, 0.018], [0.001, 0.019]]), [hx, hy + 0.139, hz - 0.004]);
    // Burner: stem from the bottom of the bowl, forked to two jets.
    bin.add(name, brass, cylinder(0.004, 0.005, 0.07, 6), [hx, hy - 0.05, hz + 0.008]);
    bin.add(name, brass, new THREE.TorusGeometry(0.012, 0.003, 5, 8, Math.PI), [hx, hy - 0.003, hz + 0.008], [0, 0, Math.PI]);
    bin.add(name, glass, new THREE.CircleGeometry(0.096, 24), [hx, hy, hz + 0.056]);
    // Fork: half ring under the lamp on a stalk down to the frame.
    bin.add('head-lamp-fork', lampBlack, new THREE.TorusGeometry(0.121, 0.007, 6, 16, Math.PI), [hx, hy, hz], [0, 0, Math.PI]);
    bin.add('head-lamp-fork', lampBlack, tube([[hx, hy - 0.121, hz], [hx, hy - 0.2, hz - 0.01], [hx - side * 0.04, hy - 0.36, hz - 0.03], [side * 0.35, 0.45, hz - 0.05]], 0.009, 12));

    const bowl = new THREE.Mesh(bowlGeo, reflector);
    bowl.name = 'head-lamp-reflector';
    bowl.position.set(hx, hy, hz);
    headlightBulbs.push(bowl);

    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(hx, hy - 0.1, hz + 0.075 + 3.1);
    cone.rotation.x = 0.1;
    cone.visible = false;
    headlightCones.push(cone);

    const spot = new THREE.SpotLight(gas.color, 0, gas.range, gas.angle, gas.penumbra, gas.decay);
    spot.position.set(hx, hy, hz + 0.075);
    spot.target.position.set(hx, 0.5, 12);
    headlights.push(spot);
    group.add(bowl, cone, spot, spot.target);
  }

  // Generator: calcium carbide below, water above, brass band, filler cap and valve; one rubber hose along the
  // board's inner edge to the lamps (inside the front wheel at full lock, x 0.46), and the tube across the foot of
  // the radiator to the far one.
  const gen = FITTINGS.generator;
  const boardTop = FITTINGS.runningBoard.top;
  const waist = boardTop + gen.lowerHeight;
  const crown = waist + gen.upperHeight;
  bin.add('gas-generator', lampBlack, cylinder(gen.lowerRadius, gen.lowerRadius, gen.lowerHeight, 18), [gen.x, boardTop + gen.lowerHeight / 2, gen.z]);
  bin.add('gas-generator', brass, cylinder(gen.lowerRadius + 0.003, gen.lowerRadius + 0.003, 0.012, 18), [gen.x, waist - 0.004, gen.z]);
  bin.add('gas-generator', lampBlack, cylinder(gen.upperRadius, gen.upperRadius, gen.upperHeight, 18), [gen.x, waist + gen.upperHeight / 2, gen.z]);
  bin.add('gas-generator', brass, lathe([[gen.upperRadius + 0.002, 0], [gen.upperRadius + 0.002, 0.006], [0.02, 0.016], [0.02, 0.024], [0.001, 0.026]], 18), [gen.x, crown, gen.z]);
  bin.add('gas-generator', brass, cylinder(0.004, 0.004, 0.026, 6), [gen.x, crown + 0.038, gen.z]);
  bin.add('gas-generator', brass, new THREE.BoxGeometry(0.034, 0.006, 0.01), [gen.x, crown + 0.05, gen.z]);
  bin.add('gas-generator', brass, cylinder(0.006, 0.006, 0.04, 6), [gen.x, waist + 0.03, gen.z + gen.upperRadius + 0.014], FORWARD);
  bin.add('gas-hose', lampBlack, tube([
    [gen.x, waist + 0.03, gen.z + 0.075], [gen.x - 0.05, waist - 0.05, gen.z + 0.13], [0.545, boardTop + 0.012, gen.z + 0.26],
    [0.54, boardTop + 0.012, 0.1], [0.54, boardTop + 0.012, 0.6], [0.4, 0.5, 0.92], [0.4, 0.64, 1.18], [headLamp.x, headLamp.y - 0.1, headLamp.z - 0.03],
  ], 0.007, 40));
  bin.add('gas-hose', brass, tube([
    [headLamp.x, headLamp.y - 0.1, headLamp.z - 0.01], [0.45, 0.62, 1.37], [0.34, 0.482, 1.405], [0, 0.478, 1.408],
    [-0.34, 0.482, 1.405], [-0.45, 0.62, 1.37], [-headLamp.x, headLamp.y - 0.1, headLamp.z - 0.01],
  ], 0.005, 36));

  // Kerosene side lamps: square black lanterns with brass-framed glass in front and outboard, a red jewel behind.
  const sl = FITTINGS.sideLamp;
  for (const side of [-1, 1]) {
    const [lx, ly, lz] = [side * sl.x, sl.y, sl.z];
    const name = 'side-lamp';
    bin.add(name, lampBlack, new THREE.BoxGeometry(sl.width, sl.height, sl.depth), [lx, ly, lz]);
    const [paneW, paneH, frame] = [0.054, 0.066, 0.008];
    const outer = side * (sl.width / 2);
    bin.add(name, flameGlass, new THREE.PlaneGeometry(paneW, paneH), [lx, ly, lz + sl.depth / 2 + 0.0015]);
    bin.add(name, flameGlass, new THREE.PlaneGeometry(paneW, paneH), [lx + outer + side * 0.0015, ly, lz], [0, (side * Math.PI) / 2, 0]);
    for (const e of [-1, 1]) {
      const dy = (e * (paneH + frame)) / 2;
      const dw = (e * (paneW + frame)) / 2;
      bin.add(name, brass, new THREE.BoxGeometry(paneW + frame * 2, frame, 0.008), [lx, ly + dy, lz + sl.depth / 2 + 0.002]);
      bin.add(name, brass, new THREE.BoxGeometry(frame, paneH, 0.008), [lx + dw, ly, lz + sl.depth / 2 + 0.002]);
      bin.add(name, brass, new THREE.BoxGeometry(0.008, frame, paneW + frame * 2), [lx + outer + side * 0.002, ly + dy, lz]);
      bin.add(name, brass, new THREE.BoxGeometry(0.008, paneH, frame), [lx + outer + side * 0.002, ly, lz + dw]);
    }
    bin.add(name, redGlass, new THREE.SphereGeometry(0.01, 8, 6), [lx, ly, lz - sl.depth / 2]);
    // Font below, two-tier chimney above.
    const [foot, head] = [ly - sl.height / 2, ly + sl.height / 2];
    bin.add(name, brass, cylinder(0.034, 0.034, 0.007), [lx, foot - 0.003, lz]);
    bin.add(name, lampBlack, cylinder(0.031, 0.026, 0.03), [lx, foot - 0.021, lz]);
    bin.add(name, lampBlack, cylinder(0.028, 0.036, 0.022), [lx, head + 0.011, lz]);
    bin.add(name, brass, cylinder(0.034, 0.034, 0.005), [lx, head + 0.024, lz]);
    bin.add(name, lampBlack, cylinder(0.023, 0.023, 0.018), [lx, head + 0.035, lz]);
    bin.add(name, brass, lathe([[0.029, 0], [0.03, 0.004], [0.02, 0.012], [0.001, 0.015]], 14), [lx, head + 0.044, lz]);
    // Bracket to the dash end (its front face is z 0.19, its edge x 0.532).
    bin.add('side-lamp-bracket', lampBlack, new THREE.BoxGeometry(0.05, 0.03, 0.012), [side * 0.535, ly - 0.01, lz - sl.depth / 2 + 0.002]);
  }

  // Kerosene tail lamp: round black body on the back panel, red lens astern, a clear one inboard for the plate.
  const tl = FITTINGS.tailLamp;
  const back = tl.z - 0.038;
  bin.add('tail-lamp', lampBlack, cylinder(tl.radius, tl.radius, 0.072, 18), [tl.x, tl.y, tl.z], FORWARD);
  bin.add('tail-lamp', lampBlack, new THREE.BoxGeometry(0.03, 0.03, 0.03), [tl.x, tl.y - 0.005, tl.z + 0.044]);
  bin.add('tail-lamp', brass, new THREE.TorusGeometry(tl.redLens + 0.003, 0.005, 6, 20), [tl.x, tl.y, back]);
  bin.add('tail-lamp', redGlass, new THREE.SphereGeometry(tl.redLens, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1), [tl.x, tl.y, back], [-Math.PI / 2, 0, 0]);
  const inboard = -Math.sign(tl.x);
  bin.add('tail-lamp', flameGlass, cylinder(0.016, 0.016, 0.006, 12), [tl.x + inboard * (tl.radius + 0.001), tl.y, tl.z], [0, 0, Math.PI / 2]);
  bin.add('tail-lamp', brass, cylinder(0.024, 0.024, 0.005), [tl.x, tl.y + tl.radius + 0.001, tl.z]);
  bin.add('tail-lamp', lampBlack, cylinder(0.018, 0.022, 0.024), [tl.x, tl.y + tl.radius + 0.014, tl.z]);
  bin.add('tail-lamp', brass, lathe([[0.024, 0], [0.024, 0.003], [0.001, 0.011]], 14), [tl.x, tl.y + tl.radius + 0.026, tl.z]);
  bin.add('tail-lamp', lampBlack, cylinder(0.024, 0.02, 0.024), [tl.x, tl.y - tl.radius - 0.01, tl.z]);

  // Ford script on the radiator's top tank.
  const rs = FITTINGS.radiatorScript;
  bin.add('radiator-script', stampedBrass, scriptGeometry(rs.length, rs.relief), [0, rs.y, rs.z]);

  // Running boards. The script reads from outside the car on both sides (its direction on the real boards is not
  // recorded in H-083). Baked in the chassis frame because the mud tint reads the vertex height.
  const rb = FITTINGS.runningBoard;
  const length = rb.zFront - rb.zRear;
  const midZ = (rb.zFront + rb.zRear) / 2;
  const scriptHeight = (rb.script.length * (FORD_SCRIPT_BOUNDS.maxY - FORD_SCRIPT_BOUNDS.minY)) / (FORD_SCRIPT_BOUNDS.maxX - FORD_SCRIPT_BOUNDS.minX);
  const panel = { z: rb.script.z - midZ, halfX: scriptHeight / 2 + rb.script.panelMargin * 0.6, halfZ: rb.script.length / 2 + rb.script.panelMargin };
  for (const side of [-1, 1]) {
    const x = side * rb.x;
    bin.add('running-board', boards, new THREE.BoxGeometry(rb.width, rb.thickness, length), [x, rb.top - rb.thickness / 2, midZ]);
    bin.add('running-board-tread', boards, diamondTread(rb.width, length, panel), [x, rb.top, midZ]);
    // Laid flat (its face up), then turned so its foot is towards the outside edge.
    const word = scriptGeometry(rb.script.length, rb.script.relief).rotateX(-Math.PI / 2);
    bin.add('running-board-script', boards, word, [x, rb.top, rb.script.z], [0, (side * Math.PI) / 2, 0]);
  }

  const lensMesh = bin.mesh(glass, 'head-lamp-glass', track);
  lensMesh.renderOrder = 2;
  group.add(
    bin.mesh(lampBlack, 'fittings-black', track, true),
    bin.mesh(brass, 'fittings-brass', track, true),
    bin.mesh(boards, 'running-boards', track, true),
    bin.mesh(stampedBrass, 'radiator-script', track),
    bin.mesh(flameGlass, 'kerosene-glass', track),
    bin.mesh(redGlass, 'red-glass', track),
    lensMesh
  );

  const setLamps = ({ lit, night, level }: LampState) => {
    const strength = lit ? level : 0;
    headlights[0].intensity = headlights[1].intensity = gas.intensity * strength;
    reflector.emissiveIntensity = lit ? 0.4 + 2.2 * level : 0;
    const beam = night > 0.2 ? (night - 0.2) * gas.coneOpacity * strength : 0;
    coneMat.opacity = beam;
    headlightCones[0].visible = headlightCones[1].visible = beam > 0.03;
    flameGlass.emissiveIntensity = lit ? LAMP_LIGHT.kerosene.flameGlow : 0;
    redGlass.emissiveIntensity = lit ? LAMP_LIGHT.kerosene.redGlow : 0;
  };

  return {
    group,
    headlights: headlights as [THREE.SpotLight, THREE.SpotLight],
    headlightBulbs: headlightBulbs as [THREE.Mesh, THREE.Mesh],
    headlightCones: headlightCones as [THREE.Mesh, THREE.Mesh],
    setLamps,
    partBounds: bin.bounds,
  };
}

/** The beam in the air: brightest at the lamp and along its axis, gone at the rim of the cone. */
function beamMaterial(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffe7b0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBeamLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBeamLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBeamLocal;')
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
float beamAlong = clamp((vBeamLocal.z + 3.1) / 6.2, 0.0, 1.0);
float beamRadial = clamp(length(vBeamLocal.xy) / max(0.05, mix(0.06, 0.55, beamAlong)), 0.0, 1.0);
float beamShaft = exp(-beamAlong * 1.15) * pow(1.0 - beamRadial, 1.45);
gl_FragColor.a *= beamShaft;`
      );
  };
  mat.customProgramCacheKey = () => 'headlight-beam';
  return mat;
}
