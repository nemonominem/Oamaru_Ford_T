// The 1914 fittings on the player's Model T (C-131 part 2b): gas head lamps and their generator, kerosene side and
// tail lamps, the Ford script and the running boards. HISTORY.md H-083; gaps G8, G10 and G11 of the qa branch's
// research/model-t-1914-2026-12-18/findings.md.
//
//   FITTINGS (numbers)  ->  part builders  ->  PartBin (one merged mesh per layer)  ->  chassis group
//
// To move or resize something, change FITTINGS; to change how the lamps burn, change LAMP_LIGHT. Every part is baked
// in the chassis frame (+X the car's left, +Y up, +Z forward) and merged with the others of its layer, so all the
// fittings cost about as many draw calls as the plain cylinders they replaced. Triangles are budgeted
// (tools/visual/budget-baseline.json), so round parts use as few sides as they can. PartBin records each part's bounds
// under a name, and tests/modelTouring.test.mjs checks those against the body and the C-123 car footprint.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FORD } from './vehicles/fordTable';
import { FORD_SCRIPT_BOUNDS, FORD_SCRIPT_STROKES, sampleStroke } from './fordScript';

const { headLamp: gasLamp, sideLamp: oilLamp, runningBoard: board, radiator, frame, dash } = FORD;

/** Where each fitting stands and how large it is comes from FORD (vehicles/fordTable.ts); here stands what only this file uses. */
export const FITTINGS = {
  /** Gas head lamps on forks from the frame, close either side of the radiator. */
  headLamp: { x: gasLamp.x, y: gasLamp.y, z: gasLamp.z, rimRadius: gasLamp.radius },
  /** Kerosene side lamps before the ends of the wooden dash. */
  sideLamp: oilLamp,
  /**
   * Kerosene tail lamp on the driver's side of the back panel: the left on US cars, so the right (-X) on this
   * right-hand-drive one (H-083: inferred from Ford's reversible 1915 bracket). 3 in red lens.
   */
  tailLamp: { ...FORD.tailLamp, radius: 0.043, redLens: 0.038 },
  /** Acetylene generator on the left running board, before the rear door. */
  generator: FORD.generator,
  /** Pressed-steel boards from mudguard to mudguard, with raised diamonds either side of a plain band for the script. */
  runningBoard: {
    x: (board.inner + board.outer) / 2, top: board.top, width: board.outer - board.inner, thickness: 0.035, zFront: board.front, zRear: board.rear,
    diamond: { across: 0.056, along: 0.078, ridgeWidth: 0.008, ridgeHeight: 0.0035, border: 0.012 },
    /** Across the board, as on boards from 1913 (lengthwise before); which way up it faced is not recorded. */
    script: { z: 0.12, length: 0.18, panelMargin: 0.022, relief: 0.0045 },
  },
  /** Script stamped on the radiator's top tank, in the band between the honeycomb and the shell's crown. */
  radiatorScript: { y: radiator.crown - 0.006 - radiator.tank / 2, z: radiator.front + 0.0005, length: 0.16, relief: 0.004 },
} as const;

/**
 * How the lamps burn. Intensities are the renderer's, checked against the night reference shots. A gas flame does not
 * know the engine's speed (H-083): the lamps burn the same at a standstill, in Low or with the engine stopped. The road
 * is never darker than under the white beam this replaced, which reached 33 at full revs: 40 of this warmer light.
 */
export const LAMP_LIGHT = {
  gas: {
    color: 0xffd9a0, glowColor: 0xffdfb0, coneColor: 0xffd596,
    intensity: 40, glow: 1, range: 36, angle: Math.PI / 5, penumbra: 0.55, decay: 1.6, coneOpacity: 0.42,
  },
  /** Kerosene flames glow behind their glass and throw no light on the road. */
  kerosene: { flameGlow: 1.5, redGlow: 1.3 },
} as const;

export interface LampState {
  lit: boolean;
  /** 0 in daylight to 1 at night: how far the beams show in the air. */
  night: number;
}

export interface FittingMaterials {
  brass: THREE.Material;
  glass: THREE.Material;
  boards: THREE.Material;
}

export interface TouringFittings {
  group: THREE.Group;
  /** What shines of each head lamp (reflector, beam, light), the right one first. Not in `group`: another vehicle's lamps shine with them too. */
  headBeams: [THREE.Group, THREE.Group];
  headlights: [THREE.SpotLight, THREE.SpotLight];
  headlightBulbs: [THREE.Mesh, THREE.Mesh];
  headlightCones: [THREE.Mesh, THREE.Mesh];
  setLamps: (state: LampState) => void;
  /** Bounds of every named part in the chassis frame. */
  partBounds: Record<string, THREE.Box3>;
}

type Track = <T extends { dispose: () => void }>(item: T) => T;
type Vec3 = readonly [number, number, number];

/** One merged mesh of the fittings: what it is made of and how it is drawn. */
export interface Layer {
  name: string;
  material: THREE.Material;
  castShadow?: boolean;
  renderOrder?: number;
}

/** Collects geometry by layer and merges each layer into one mesh, remembering every part's bounds. */
export class PartBin {
  readonly bounds: Record<string, THREE.Box3> = {};
  private readonly layers = new Map<Layer, THREE.BufferGeometry[]>();

  add(part: string, layer: Layer, geometry: THREE.BufferGeometry, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]) {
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
    const list = this.layers.get(layer);
    if (list) list.push(flat);
    else this.layers.set(layer, [flat]);
  }

  meshes(track: Track): THREE.Mesh[] {
    return [...this.layers].map(([layer, list]) => {
      const mesh = new THREE.Mesh(track(mergeGeometries(list)), layer.material);
      list.forEach((g) => g.dispose());
      mesh.name = layer.name;
      mesh.castShadow = layer.castShadow ?? false;
      mesh.renderOrder = layer.renderOrder ?? 0;
      return mesh;
    });
  }
}

const FORWARD: Vec3 = [Math.PI / 2, 0, 0]; // a lathe or cylinder's +Y axis turned to +Z
const lathe = (profile: readonly (readonly [number, number])[], segments = 18) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
const cylinder = (top: number, bottom: number, height: number, segments = 10, open = false) =>
  new THREE.CylinderGeometry(top, bottom, height, segments, 1, open);
const tube = (points: readonly Vec3[], radius: number, segments: number) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, 4, false);

/** Triangles with flat normals from a list of corner positions (three per triangle). */
function facets(corners: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((corners.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** The Ford script as raised metal in the XY plane, facing +Z, centred, `length` metres long, `per` facets a span. */
function scriptGeometry(length: number, relief: number, per: number): THREE.BufferGeometry {
  const b = FORD_SCRIPT_BOUNDS;
  const k = length / (b.maxX - b.minX);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const out: number[] = [];
  for (const stroke of FORD_SCRIPT_STROKES) {
    const pts = sampleStroke(stroke, per).map(([x, y, w]) => [(x - cx) * k, (y - cy) * k, (w * k) / 2] as const);
    // At each point: the foot on either side of the pen's path and the crown along it.
    const rows = pts.map(([x, y, half], i) => {
      const a = pts[Math.max(0, i - 1)];
      const c = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const nx = -(c[1] - a[1]) / len;
      const ny = (c[0] - a[0]) / len;
      return [
        [x + nx * half, y + ny * half, 0],
        [x, y, relief],
        [x - nx * half, y - ny * half, 0],
      ];
    });
    for (let i = 0; i < rows.length - 1; i++) {
      for (let e = 0; e < 2; e++) {
        const [p, q, r, s] = [rows[i][e], rows[i][e + 1], rows[i + 1][e + 1], rows[i + 1][e]];
        out.push(...p, ...q, ...r, ...p, ...r, ...s);
      }
    }
  }
  return facets(out);
}

/** Raised diamond tread for a board `width` across (X) and `length` along (Z), lying on y 0, clear of the script's band. */
function diamondTread(width: number, length: number, panel: { z: number; halfX: number; halfZ: number }): THREE.BufferGeometry {
  const { across, along, ridgeWidth, ridgeHeight, border } = FITTINGS.runningBoard.diamond;
  const maxX = width / 2 - border;
  const maxZ = length / 2 - border;
  const out: number[] = [];
  const ridge = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < ridgeWidth) return;
    const nx = (-(z1 - z0) / len) * (ridgeWidth / 2);
    const nz = ((x1 - x0) / len) * (ridgeWidth / 2);
    const [a, b] = [[x0, ridgeHeight, z0], [x1, ridgeHeight, z1]];
    for (const side of [1, -1]) {
      const [c, d] = [[x0 + nx * side, 0, z0 + nz * side], [x1 + nx * side, 0, z1 + nz * side]];
      if (side > 0) out.push(...a, ...c, ...d, ...a, ...d, ...b);
      else out.push(...a, ...d, ...c, ...a, ...b, ...d);
    }
  };
  // Two families of parallel ridges, z = z0 +- slope x, each cut to the board and around the panel.
  const slope = along / across;
  const reach = maxZ + slope * maxX;
  for (const lean of [slope, -slope]) {
    for (let z0 = -Math.floor(reach / along) * along; z0 <= reach; z0 += along) {
      const span = (halfX: number, zMin: number, zMax: number): [number, number] => {
        const xs = [(zMin - z0) / lean, (zMax - z0) / lean].sort((p, q) => p - q);
        return [Math.max(-halfX, xs[0]), Math.min(halfX, xs[1])];
      };
      const [from, to] = span(maxX, -maxZ, maxZ);
      if (to <= from) continue;
      const [cutFrom, cutTo] = span(panel.halfX, panel.z - panel.halfZ, panel.z + panel.halfZ);
      const pieces: [number, number][] = cutTo > cutFrom ? [[from, cutFrom], [cutTo, to]] : [[from, to]];
      for (const [p, q] of pieces) if (q > p) ridge(p, z0 + lean * p, q, z0 + lean * q);
    }
  }
  return facets(out);
}

export function buildTouringFittings(mats: FittingMaterials, track: Track): TouringFittings {
  const group = new THREE.Group();
  group.name = 'touring-fittings';
  const bin = new PartBin();

  const std = (params: THREE.MeshStandardMaterialParameters) => track(new THREE.MeshStandardMaterial(params));
  /** Silvered bowl of the gas lamps: the glow of the lit burner is its emissive term. */
  const reflector = std({
    color: 0xc9ccc8, emissive: LAMP_LIGHT.gas.glowColor, emissiveIntensity: 0, roughness: 0.22, metalness: 0.55, side: THREE.DoubleSide,
  });
  const flameGlass = std({ color: 0xb9b39c, emissive: 0xff9c38, emissiveIntensity: 0, roughness: 0.18, metalness: 0.1 });
  const redGlass = std({ color: 0x8e1410, emissive: 0xff2412, emissiveIntensity: 0, roughness: 0.16, metalness: 0.1 });

  const brass: Layer = { name: 'fittings-brass', material: mats.brass };
  const black: Layer = { name: 'fittings-black', material: std({ color: 0x101011, roughness: 0.34, metalness: 0.2 }) };
  const glass: Layer = { name: 'head-lamp-glass', material: mats.glass, renderOrder: 2 };
  const flame: Layer = { name: 'kerosene-glass', material: flameGlass };
  const red: Layer = { name: 'red-glass', material: redGlass };
  // Darker than the shell, as the stamping's shadowed edges read, or the word is lost in the polish.
  const stamped: Layer = { name: 'radiator-script', material: std({ color: 0x7a5420, roughness: 0.42, metalness: 0.8 }) };
  // Only the slabs cast a shadow. The lamps' would be drawn a second time and the triangle budget has no room for it.
  const slab: Layer = { name: 'running-boards', material: mats.boards, castShadow: true };
  const relief: Layer = { name: 'running-board-relief', material: mats.boards };

  // Gas head lamps: black drum, brass rim, chimney band and cap, silvered bowl with its burner behind clear glass.
  const { headLamp } = FITTINGS;
  const headlightBulbs: THREE.Mesh[] = [];
  const headlightCones: THREE.Mesh[] = [];
  const headlights: THREE.SpotLight[] = [];
  const headBeams: THREE.Group[] = [];
  const gas = LAMP_LIGHT.gas;
  const coneGeo = track(new THREE.ConeGeometry(0.55, 6.2, 14, 1, true));
  // The cone's point is +Y; turned so it sits at the lamp (local z -3.1) and the beam opens towards +Z.
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = track(beamMaterial());
  const bowlGeo = track(lathe([[0.002, -0.055], [0.045, -0.047], [0.08, -0.018], [0.097, 0.036], [0.0965, 0.056]]));
  bowlGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const hx = side * headLamp.x;
    const { y: hy, z: hz } = headLamp;
    const name = 'head-lamp';
    bin.add(name, black, lathe([[0.001, -0.087], [0.05, -0.08], [0.088, -0.04], [0.1, 0], [0.1, 0.048]]), [hx, hy, hz], FORWARD);
    bin.add(name, brass, lathe([[0.1, 0.04], [0.114, 0.044], [0.113, 0.063], [0.101, 0.068], [0.094, 0.056]]), [hx, hy, hz], FORWARD);
    bin.add(name, brass, new THREE.CylinderGeometry(0.104, 0.104, 0.05, 8, 1, true, Math.PI * 0.68, Math.PI * 0.64), [hx, hy, hz - 0.004], FORWARD);
    bin.add(name, brass, cylinder(0.036, 0.044, 0.054, 10, true), [hx, hy + 0.102, hz - 0.004]);
    bin.add(name, black, cylinder(0.031, 0.031, 0.012, 10, true), [hx, hy + 0.134, hz - 0.004]);
    bin.add(name, brass, lathe([[0.031, -0.001], [0.045, 0.002], [0.032, 0.013], [0.001, 0.019]], 10), [hx, hy + 0.139, hz - 0.004]);
    // Burner: stem from the bottom of the bowl, forked to two jets.
    bin.add(name, brass, cylinder(0.004, 0.005, 0.07, 4, true), [hx, hy - 0.05, hz + 0.008]);
    bin.add(name, brass, new THREE.TorusGeometry(0.012, 0.003, 3, 6, Math.PI), [hx, hy - 0.003, hz + 0.008], [0, 0, Math.PI]);
    bin.add(name, glass, new THREE.CircleGeometry(0.096, 18), [hx, hy, hz + 0.056]);
    // Fork: half ring under the lamp on a stalk down to the frame, holding the drum by a pin on each side.
    for (const end of [-1, 1]) {
      bin.add('head-lamp-pin', black, cylinder(0.006, 0.006, 0.03, 6, true), [hx + end * 0.11, hy, hz], [0, 0, Math.PI / 2]);
    }
    bin.add('head-lamp-fork', black, new THREE.TorusGeometry(0.121, 0.007, 4, 8, Math.PI), [hx, hy, hz], [0, 0, Math.PI]);
    bin.add('head-lamp-fork', black, tube([[hx, hy - 0.121, hz], [hx, hy - 0.17, hz - 0.015], [hx - side * 0.02, hy - 0.25, hz - 0.05], [side * frame.x, frame.y, hz - 0.08]], 0.009, 6));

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
    const shining = new THREE.Group();
    shining.name = 'head-beam';
    shining.add(bowl, cone, spot, spot.target);
    headBeams.push(shining);
  }

  // Generator: calcium carbide below, water above, brass band, filler cap and valve; one rubber hose along the
  // board's inner edge and the frame to the lamps (inside the front wheel at full lock), and the tube across the foot of
  // the radiator to the far one.
  const gen = FITTINGS.generator;
  const boardTop = FITTINGS.runningBoard.top;
  const waist = boardTop + gen.lowerHeight;
  const crown = waist + gen.upperHeight;
  bin.add('gas-generator', black, cylinder(gen.lowerRadius, gen.lowerRadius, gen.lowerHeight, 14, true), [gen.x, boardTop + gen.lowerHeight / 2, gen.z]);
  bin.add('gas-generator', brass, cylinder(gen.lowerRadius + 0.003, gen.lowerRadius + 0.003, 0.012, 14), [gen.x, waist - 0.004, gen.z]);
  bin.add('gas-generator', black, cylinder(gen.upperRadius, gen.upperRadius, gen.upperHeight, 14, true), [gen.x, waist + gen.upperHeight / 2, gen.z]);
  bin.add('gas-generator', brass, lathe([[gen.upperRadius + 0.002, 0], [gen.upperRadius + 0.002, 0.006], [0.02, 0.018], [0.001, 0.026]], 14), [gen.x, crown, gen.z]);
  bin.add('gas-generator', brass, cylinder(0.004, 0.004, 0.026, 4, true), [gen.x, crown + 0.038, gen.z]);
  bin.add('gas-generator', brass, new THREE.BoxGeometry(0.034, 0.006, 0.01), [gen.x, crown + 0.05, gen.z]);
  bin.add('gas-generator', brass, cylinder(0.006, 0.006, 0.04, 4, true), [gen.x, waist + 0.03, gen.z + gen.upperRadius + 0.014], FORWARD);
  const inner = board.inner + 0.02;
  bin.add('gas-hose', black, tube([
    [gen.x, waist + 0.03, gen.z + 0.075], [gen.x - 0.06, waist - 0.05, gen.z + 0.13], [inner, boardTop + 0.02, gen.z + 0.26],
    [inner, boardTop + 0.018, board.front - 0.1], [inner - 0.02, boardTop + 0.045, board.front + 0.04], [frame.x + 0.12, frame.y - 0.01, board.front + 0.25], [frame.x + 0.06, frame.y + 0.02, 0.95], [frame.x + 0.05, frame.y + 0.08, 1.2],
    [headLamp.x, headLamp.y - 0.1, headLamp.z - 0.03],
  ], 0.007, 22));
  const foot = radiator.foot + 0.012;
  const before = radiator.front + 0.008;
  bin.add('gas-hose', brass, tube([1, -1].flatMap((side) => {
    const way: Vec3[] = [[side * headLamp.x, headLamp.y - 0.1, headLamp.z - 0.01], [side * (headLamp.x - 0.03), foot + 0.1, before + 0.03], [side * radiator.half, foot, before]];
    return side > 0 ? [...way, [0, foot, before] as Vec3] : way.reverse();
  }), 0.005, 22));

  // Kerosene side lamps: square black lanterns with brass-framed glass in front and outboard, a red jewel behind.
  const sl = FITTINGS.sideLamp;
  for (const side of [-1, 1]) {
    const [lx, ly, lz] = [side * sl.x, sl.y, sl.z];
    const name = 'side-lamp';
    bin.add(name, black, new THREE.BoxGeometry(sl.width, sl.height, sl.depth), [lx, ly, lz]);
    const [paneW, paneH, rim] = [sl.width - 0.028, sl.height - 0.034, 0.008];
    const outer = side * (sl.width / 2);
    bin.add(name, flame, new THREE.PlaneGeometry(paneW, paneH), [lx, ly, lz + sl.depth / 2 + 0.0015]);
    bin.add(name, flame, new THREE.PlaneGeometry(paneW, paneH), [lx + outer + side * 0.0015, ly, lz], [0, (side * Math.PI) / 2, 0]);
    for (const e of [-1, 1]) {
      const dy = (e * (paneH + rim)) / 2;
      const dw = (e * (paneW + rim)) / 2;
      bin.add(name, brass, new THREE.BoxGeometry(paneW + rim * 2, rim, 0.008), [lx, ly + dy, lz + sl.depth / 2 + 0.002]);
      bin.add(name, brass, new THREE.BoxGeometry(rim, paneH, 0.008), [lx + dw, ly, lz + sl.depth / 2 + 0.002]);
      bin.add(name, brass, new THREE.BoxGeometry(0.008, rim, paneW + rim * 2), [lx + outer + side * 0.002, ly + dy, lz]);
      bin.add(name, brass, new THREE.BoxGeometry(0.008, paneH, rim), [lx + outer + side * 0.002, ly, lz + dw]);
    }
    bin.add(name, red, new THREE.SphereGeometry(0.01, 6, 4), [lx, ly, lz - sl.depth / 2]);
    // Font below, two-tier chimney above.
    const [foot, head] = [ly - sl.height / 2, ly + sl.height / 2];
    bin.add(name, brass, cylinder(0.034, 0.034, 0.007), [lx, foot - 0.003, lz]);
    bin.add(name, black, cylinder(0.031, 0.026, 0.03, 10, true), [lx, foot - 0.021, lz]);
    bin.add(name, black, cylinder(0.028, 0.036, 0.022, 10, true), [lx, head + 0.011, lz]);
    bin.add(name, brass, cylinder(0.034, 0.034, 0.005), [lx, head + 0.024, lz]);
    bin.add(name, black, cylinder(0.023, 0.023, 0.018, 10, true), [lx, head + 0.035, lz]);
    bin.add(name, brass, lathe([[0.022, -0.001], [0.03, 0.003], [0.001, 0.015]], 10), [lx, head + 0.044, lz]);
    // Bracket from the front of the dash to the back of the lamp.
    bin.add('side-lamp-bracket', black, new THREE.BoxGeometry(0.03, 0.05, sl.z - sl.depth / 2 - dash.front + 0.004), [lx, ly, (sl.z - sl.depth / 2 + dash.front) / 2]);
  }

  // Kerosene tail lamp: round black body on the back panel, red lens astern, a clear one inboard for the plate.
  const tl = FITTINGS.tailLamp;
  const back = tl.z - 0.038;
  bin.add('tail-lamp', black, cylinder(tl.radius, tl.radius, 0.072, 14), [tl.x, tl.y, tl.z], FORWARD);
  bin.add('tail-lamp', black, new THREE.BoxGeometry(0.03, 0.03, 0.03), [tl.x, tl.y - 0.005, tl.z + 0.044]);
  bin.add('tail-lamp', brass, new THREE.TorusGeometry(tl.redLens + 0.003, 0.005, 4, 14), [tl.x, tl.y, back]);
  bin.add('tail-lamp', red, new THREE.SphereGeometry(tl.redLens, 14, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1), [tl.x, tl.y, back], [-Math.PI / 2, 0, 0]);
  const inboard = -Math.sign(tl.x);
  bin.add('tail-lamp', flame, cylinder(0.016, 0.016, 0.006, 8), [tl.x + inboard * (tl.radius + 0.001), tl.y, tl.z], [0, 0, Math.PI / 2]);
  bin.add('tail-lamp', brass, cylinder(0.024, 0.024, 0.005), [tl.x, tl.y + tl.radius + 0.001, tl.z]);
  bin.add('tail-lamp', black, cylinder(0.018, 0.022, 0.024, 8, true), [tl.x, tl.y + tl.radius + 0.014, tl.z]);
  bin.add('tail-lamp', brass, lathe([[0.017, -0.001], [0.024, 0.002], [0.001, 0.011]], 8), [tl.x, tl.y + tl.radius + 0.026, tl.z]);
  bin.add('tail-lamp', black, cylinder(0.024, 0.02, 0.024), [tl.x, tl.y - tl.radius - 0.01, tl.z]);

  // Ford script on the radiator's top tank.
  const rs = FITTINGS.radiatorScript;
  bin.add('radiator-script', stamped, scriptGeometry(rs.length, rs.relief, 3), [0, rs.y, rs.z]);

  // Running boards, with the script across a plain band, read from behind the car. Baked in the chassis frame because
  // the mud tint reads the vertex height.
  const rb = FITTINGS.runningBoard;
  const length = rb.zFront - rb.zRear;
  const midZ = (rb.zFront + rb.zRear) / 2;
  const scriptHeight = (rb.script.length * (FORD_SCRIPT_BOUNDS.maxY - FORD_SCRIPT_BOUNDS.minY)) / (FORD_SCRIPT_BOUNDS.maxX - FORD_SCRIPT_BOUNDS.minX);
  const band = { z: rb.script.z - midZ, halfX: rb.width / 2 - rb.diamond.border, halfZ: scriptHeight / 2 + rb.script.panelMargin };
  for (const x of [-rb.x, rb.x]) {
    bin.add('running-board', slab, new THREE.BoxGeometry(rb.width, rb.thickness, length), [x, rb.top - rb.thickness / 2, midZ]);
    bin.add('running-board-tread', relief, diamondTread(rb.width, length, band), [x, rb.top, midZ]);
    // Laid flat with its face up, then turned so its foot is towards the back of the car.
    const word = scriptGeometry(rb.script.length, rb.script.relief, 2).rotateX(-Math.PI / 2);
    bin.add('running-board-script', relief, word, [x, rb.top, rb.script.z], [0, Math.PI, 0]);
  }

  group.add(...bin.meshes(track));

  const setLamps = ({ lit, night }: LampState) => {
    headlights[0].intensity = headlights[1].intensity = lit ? gas.intensity : 0;
    reflector.emissiveIntensity = lit ? gas.glow : 0;
    const beam = lit && night > 0.2 ? (night - 0.2) * gas.coneOpacity : 0;
    coneMat.opacity = beam;
    headlightCones[0].visible = headlightCones[1].visible = beam > 0.03;
    flameGlass.emissiveIntensity = lit ? LAMP_LIGHT.kerosene.flameGlow : 0;
    redGlass.emissiveIntensity = lit ? LAMP_LIGHT.kerosene.redGlow : 0;
  };

  return {
    group,
    headBeams: headBeams as [THREE.Group, THREE.Group],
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
    color: LAMP_LIGHT.gas.coneColor,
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
