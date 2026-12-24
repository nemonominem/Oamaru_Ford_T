import { HILL_STREET, HILL_VILLAS, HillVilla, VILLA_DEPTHS } from './hillStreet';
import { FLOOR_ABOVE_FRONT_M } from './hillVillas';
import { P3, box, extrude, solid, taper } from './houseSolids';

// U-071: fences and gardens of the hill street as plain numbers. No three.js. Everything stands on the ground it is given.
//   gardenFences()  the picket fence and gates on the road, the paling sides, the wire fence below the gardens
//   buildGardenPlan()  all of it: fences, and what grows where. A clump is a cloud of leaf cards; the rest are strap leaves with heads
// The gardens are closed by hillStreetColliders(), so nothing here is solid by itself.

export type GroundFn = (x: number, z: number) => number;
export interface GardenPart {
  colour: number;
  /** Where one colour will not do: the colour at a place. */
  colourAt?: (x: number, z: number) => number;
  tris: P3[];
  /** 'bloom': flower heads, only there in the warm months. 'lawn': grass, gone under snow. */
  layer: 'fence' | 'green' | 'bloom' | 'lawn';
}
/** A cloud of leaf cards about a middle point. */
export interface LeafClump {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  cards: number;
  cardM: number;
  colour: number;
}

const FENCE_WHITE = 0xece8dc;
const PALING = 0x8d8069;
const WIRE_POST = 0x7c6d58;
const LAWN = { short: 0x5c6b3a, long: 0x4c6032, dry: 0x857c4e, clover: 0x43582f, earth: 0x75674c, blade: 0x7f8f4e } as const;

/** The same scatter every time: no Math.random in src/sim. */
export function scatter(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function picketFence(ground: GroundFn, x0: number, x1: number, z: number, gates: readonly number[]): P3[] {
  const out: P3[] = [];
  const push = (t: P3[]) => {
    for (const p of t) out.push(p);
  };
  const GATE = 1.1;
  // A gate post has a rounded top; it is stouter than the others.
  const gatePost = (x: number) => {
    const y = ground(x, z);
    const r = 0.11;
    const outline: [number, number][] = [[x - r, y - 0.3], [x + r, y - 0.3], [x + r, y + 1.25]];
    for (let k = 1; k < 4; k++) outline.push([x + Math.cos((k / 4) * Math.PI) * r, y + 1.25 + Math.sin((k / 4) * Math.PI) * r]);
    outline.push([x - r, y + 1.25]);
    push(extrude(outline, 'z', z - 0.09, z + 0.09));
  };
  const picket = (x: number, h: number) => {
    const y = ground(x, z);
    const w = 0.036;
    push(extrude([[x - w, y + 0.06], [x + w, y + 0.06], [x + w, y + h - 0.09], [x, y + h], [x - w, y + h - 0.09]], 'z', z + 0.02, z + 0.042));
  };
  const rails = (a: number, b: number, heights: number[]) => {
    const n = Math.max(1, Math.round((b - a) / 2.4));
    for (let i = 0; i < n; i++) {
      const [xa, xb] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
      const [ya, yb] = [ground(xa, z), ground(xb, z)];
      for (const h of heights) {
        push(solid([[xa, ya + h, z - 0.02], [xb, yb + h, z - 0.02], [xb, yb + h + 0.07, z - 0.02], [xa, ya + h + 0.07, z - 0.02], [xa, ya + h, z + 0.02], [xb, yb + h, z + 0.02], [xb, yb + h + 0.07, z + 0.02], [xa, ya + h + 0.07, z + 0.02]],
          [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]));
      }
      if (i > 0) push(box(xa, ya + 0.35, z - 0.05, 0.1, 1.4, 0.1));
    }
  };
  let from = x0;
  const run = (a: number, b: number) => {
    rails(a, b, [0.25, 0.75]);
    const n = Math.max(1, Math.round((b - a) / 0.15));
    for (let i = 0; i < n; i++) picket(a + ((i + 0.5) / n) * (b - a), 1.0);
  };
  for (const g of gates) {
    run(from, g - GATE / 2 - 0.11);
    gatePost(g - GATE / 2 - 0.11);
    gatePost(g + GATE / 2 + 0.11);
    // The gate's pickets dip towards its middle.
    rails(g - GATE / 2, g + GATE / 2, [0.2, 0.68]);
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8;
      picket(g - GATE / 2 + t * GATE, 1.02 - 0.16 * Math.sin(t * Math.PI));
    }
    from = g + GATE / 2 + 0.11;
  }
  run(from, x1);
  return out;
}

/** Where a villa's front steps come down, so its gate stands before them. */
export function villaGateX(v: HillVilla): number {
  if (v.wingW === 0) return v.x;
  const door = v.w / 2 - v.wingW - 0.88;
  return v.x + (v.wing === 'left' ? -door : door);
}

function gardenFences(ground: GroundFn): GardenPart[] {
  const H = HILL_STREET;
  const parts: GardenPart[] = [];
  parts.push({ colour: FENCE_WHITE, layer: 'fence', tris: picketFence(ground, H.minX, H.maxX, H.fenceZ, HILL_VILLAS.map(villaGateX)) });
  // Paling fences between and beside the gardens: boards on rails, drawn as one stepped board a bay.
  const palings: P3[] = [];
  for (let i = 0; i <= HILL_VILLAS.length; i++) {
    const x = H.minX + i * H.plotW;
    const bays = 13;
    for (let b = 0; b < bays; b++) {
      const za = H.backFenceZ + ((H.fenceZ - 0.2 - H.backFenceZ) * b) / bays;
      const zb = H.backFenceZ + ((H.fenceZ - 0.2 - H.backFenceZ) * (b + 1)) / bays;
      const [ya, yb] = [ground(x, za), ground(x, zb)];
      const h = b >= bays - 3 ? 1.0 : 1.35;
      palings.push(...solid(
        [[x - 0.02, ya - 0.05, za], [x + 0.02, ya - 0.05, za], [x + 0.02, ya + h, za], [x - 0.02, ya + h, za], [x - 0.02, yb - 0.05, zb], [x + 0.02, yb - 0.05, zb], [x + 0.02, yb + h, zb], [x - 0.02, yb + h, zb]],
        [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]
      ));
      palings.push(...box(x, ya + h / 2 - 0.1, za, 0.1, h + 0.3, 0.1));
    }
  }
  parts.push({ colour: PALING, layer: 'fence', tris: palings });
  // Post and wire at the foot of the gardens, towards the paddock (MOOD.md section 3).
  const wire: P3[] = [];
  const n = Math.round((H.maxX - H.minX) / 3.5);
  for (let i = 0; i <= n; i++) {
    const x = H.minX + ((H.maxX - H.minX) * i) / n;
    const y = ground(x, H.backFenceZ);
    wire.push(...box(x, y + 0.45, H.backFenceZ, 0.12, 1.5, 0.12));
    if (i === n) break;
    const xb = H.minX + ((H.maxX - H.minX) * (i + 1)) / n;
    const yb = ground(xb, H.backFenceZ);
    for (const h of [0.3, 0.55, 0.8, 1.05]) {
      const s = 0.012;
      wire.push(...solid([[x, y + h - s, H.backFenceZ - s], [x, y + h - s, H.backFenceZ + s], [x, y + h + s, H.backFenceZ], [xb, yb + h - s, H.backFenceZ - s], [xb, yb + h - s, H.backFenceZ + s], [xb, yb + h + s, H.backFenceZ]],
        [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]]));
    }
  }
  parts.push({ colour: WIRE_POST, layer: 'fence', tris: wire });
  return parts;
}

/** A plant with strap leaves and round heads on stalks (agapanthus, and smaller ones in the beds). Leaves have two faces; heads face outward. */
function strapPlant(ground: GroundFn, x: number, z: number, size: number, rand: () => number, head: number | null): GardenPart[] {
  const y = ground(x, z) - 0.03;
  const leaves: P3[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = ((i + rand() * 0.7) / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const len = size * (0.42 + rand() * 0.2);
    const w = 0.028 * size;
    const up = size * (0.42 + rand() * 0.16);
    const p0: P3[] = [[x - s * w, y, z + c * w], [x + s * w, y, z - c * w]];
    const p1: P3[] = [[x + c * len * 0.5 - s * w, y + up, z + s * len * 0.5 + c * w], [x + c * len * 0.5 + s * w, y + up, z + s * len * 0.5 - c * w]];
    const tip: P3 = [x + c * len, y + up * 0.62, z + s * len];
    for (const t of [[p0[0], p0[1], p1[1]], [p0[0], p1[1], p1[0]], [p1[0], p1[1], tip]] as P3[][]) leaves.push(t[0], t[1], t[2], t[0], t[2], t[1]);
  }
  const parts: GardenPart[] = [{ colour: rand() > 0.5 ? 0x4c6b33 : 0x5b7a3a, layer: 'green', tris: leaves }];
  if (head === null) return parts;
  const h = size * (0.95 + rand() * 0.35);
  const [tx, tz] = [x + (rand() - 0.5) * 0.25, z + (rand() - 0.5) * 0.25];
  parts.push({ colour: 0x6d8a4a, layer: 'bloom', tris: solid([[x - 0.01, y, z], [x + 0.01, y, z], [x, y, z + 0.014], [tx - 0.01, y + h, tz], [tx + 0.01, y + h, tz], [tx, y + h, tz + 0.014]], [[0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]]) });
  // The head: a ball of small flowers, each a kite standing out from the middle, with gaps between them.
  const florets: P3[] = [];
  const r = 0.12 * size;
  const m = 30;
  for (let i = 0; i < m; i++) {
    const v = 1 - ((i + 0.5) / m) * 1.75;
    const a = i * 2.39996;
    const q = Math.sqrt(Math.max(0, 1 - v * v));
    const d: P3 = [q * Math.cos(a), v, q * Math.sin(a)];
    // Two directions across the way out.
    const e: P3 = [-Math.sin(a), 0, Math.cos(a)];
    const f: P3 = [-v * Math.cos(a), q, -v * Math.sin(a)];
    const put = (out: number, ew: number, fw: number): P3 => [tx + d[0] * out + e[0] * ew + f[0] * fw, y + h + d[1] * out + e[1] * ew + f[1] * fw, tz + d[2] * out + e[2] * ew + f[2] * fw];
    const w = 0.026 * size;
    const inner = put(r * 0.55, 0, 0);
    const rim = [put(r, w, 0), put(r * 1.05, 0, w), put(r, -w, 0), put(r * 1.05, 0, -w)];
    for (let k = 0; k < 4; k++) florets.push(inner, rim[(k + 1) % 4], rim[k]);
  }
  parts.push({ colour: head, layer: 'bloom', tris: florets });
  return parts;
}

/** A small five-petalled flower facing (nx, nz), slightly up. */
function blossom(at: P3, nx: number, nz: number, r: number): P3[] {
  const out: P3[] = [];
  const pts: P3[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    pts.push([at[0] - nz * Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2] + nx * Math.cos(a) * r]);
  }
  for (let k = 0; k < 5; k++) out.push([at[0] + nx * 0.02, at[1], at[2] + nz * 0.02], pts[(k + 1) % 5], pts[k]);
  return out;
}

/** Smooth noise from 0 to 1 with patches about `sizeM` wide: a fixed value at each corner of a grid, eased between them. */
function patches(x: number, z: number, sizeM: number, seed: number): number {
  const [u, v] = [x / sizeM, z / sizeM];
  const [i, k] = [Math.floor(u), Math.floor(v)];
  const at = (a: number, b: number): number => {
    const n = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const soft = (t: number): number => t * t * (3 - 2 * t);
  const [s, t] = [soft(u - i), soft(v - k)];
  return (at(i, k) * (1 - s) + at(i + 1, k) * s) * (1 - t) + (at(i, k + 1) * (1 - s) + at(i + 1, k + 1) * s) * t;
}

const mix = (a: number, b: number, t: number): number =>
  [16, 8, 0].reduce((c, bit) => c | (Math.round(((a >> bit) & 255) * (1 - t) + ((b >> bit) & 255) * t) << bit), 0);

/**
 * Rough grass, cut by scythe or a hand mower now and then: no stripes and no even green (Gilles, 25 Dec 2026). Patches of it are dry,
 * others are clover, and it is worn to earth where people walk, about the `worn` places.
 */
function grassColour(x: number, z: number, worn: readonly [number, number][]): number {
  const L = LAWN;
  const step = (from: number, to: number, v: number): number => Math.max(0, Math.min(1, (v - from) / (to - from)));
  let c = mix(L.short, L.long, patches(x, z, 0.9, 1));
  c = mix(c, L.dry, 0.75 * step(0.5, 0.85, 0.65 * patches(x, z, 3.1, 2) + 0.35 * patches(x, z, 1.1, 3)));
  c = mix(c, L.clover, 0.7 * step(0.62, 0.8, patches(x, z, 1.9, 4)));
  const near = Math.min(...worn.map(([wx, wz]) => Math.hypot(x - wx, z - wz)));
  return mix(c, L.earth, 0.8 * step(2.1, 0.5, near + 1.1 * patches(x, z, 0.8, 5)));
}

/** A rectangle of that grass, laid on the ground in bays about 0.95 m square, with tufts: a few in the open, many along its edges. */
function lawn(ground: GroundFn, x0: number, x1: number, z0: number, z1: number, worn: readonly [number, number][], rand: () => number): GardenPart[] {
  const [nx, nz] = [Math.round((x1 - x0) / 0.95), Math.round((z1 - z0) / 0.95)];
  const tris: P3[] = [];
  const at = (i: number, k: number): P3 => {
    // Inner corners stand a little off the grid, so that no line runs through the grass.
    const free = i > 0 && i < nx && k > 0 && k < nz ? 0.36 : 0;
    const x = x0 + ((x1 - x0) * i) / nx + (patches(i, k, 0.37, 6) - 0.5) * free;
    const z = z0 + ((z1 - z0) * k) / nz + (patches(i, k, 0.41, 7) - 0.5) * free;
    return [x, ground(x, z) + 0.04, z];
  };
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const [a, b, c, d] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
    if ((i + k) % 2) tris.push(a, d, c, a, c, b);
    else tris.push(a, d, b, d, c, b);
  }
  const blades: P3[] = [];
  const tuft = (x: number, z: number, h: number) => {
    const y = ground(x, z) + 0.02;
    for (let b = 0; b < 3; b++) {
      const a = rand() * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const tall = h * (0.7 + rand() * 0.6);
      const w = 0.014 + h * 0.05;
      const [l, r]: P3[] = [[x - s * w, y, z + c * w], [x + s * w, y, z - c * w]];
      const tip: P3 = [x + c * tall * 0.5, y + tall, z + s * tall * 0.5];
      blades.push(l, r, tip, l, tip, r);
    }
  };
  const area = (x1 - x0) * (z1 - z0);
  for (let n = 0; n < area * 2.6; n++) {
    const [x, z] = [x0 + rand() * (x1 - x0), z0 + rand() * (z1 - z0)];
    // Fewer where it is dry or worn.
    if (patches(x, z, 3.1, 2) < 0.62 && worn.every(([wx, wz]) => Math.hypot(x - wx, z - wz) > 1.4)) tuft(x, z, 0.07 + 0.13 * patches(x, z, 1.4, 8));
  }
  // Long grass where no blade reaches: along the fences and the beds.
  for (let n = 0; n < (x1 - x0 + z1 - z0) * 2 * 2.6; n++) {
    const t = rand();
    const off = rand() * 0.35;
    const [x, z] = [[x0 + off, z0 + t * (z1 - z0)], [x1 - off, z0 + t * (z1 - z0)], [x0 + t * (x1 - x0), z0 + off], [x0 + t * (x1 - x0), z1 - off]][Math.floor(rand() * 4)];
    if (worn.every(([wx, wz]) => Math.hypot(x - wx, z - wz) > 1)) tuft(x, z, 0.14 + 0.2 * rand());
  }
  return [
    { colour: LAWN.short, colourAt: (x, z) => grassColour(x, z, worn), layer: 'lawn', tris },
    // A tuft has the colour of the grass it stands in, a little lighter.
    { colour: LAWN.long, colourAt: (x, z) => mix(grassColour(x, z, worn), LAWN.blade, 0.45), layer: 'green', tris: blades },
  ];
}

/** The solid middle of a clump: two tapers of six sides, well inside its leaves. */
export function clumpHeart(k: LeafClump): P3[] {
  const at = (r: number): [number, number][] =>
    Array.from({ length: 6 }, (_, i) => [k.x + Math.cos((i / 6) * Math.PI * 2) * k.rx * r, k.z + Math.sin((i / 6) * Math.PI * 2) * k.rz * r]);
  const y = (f: number) => k.y + k.ry * f;
  return [...taper(at(0.4), y(-0.72), at(0.58), y(-0.05)), ...taper(at(0.58), y(-0.05), at(0.24), y(0.58))];
}

export interface GardenPlan {
  parts: GardenPart[];
  clumps: LeafClump[];
}

export function buildGardenPlan(ground: GroundFn): GardenPlan {
  const H = HILL_STREET;
  const D = VILLA_DEPTHS;
  const parts = gardenFences(ground);
  const clumps: LeafClump[] = [];
  const rand = scatter(19141225);
  /** The grass has a scatter of its own, so that its thickness never moves a shrub. */
  const grass = scatter(3307);
  const clump = (x: number, z: number, rx: number, ry: number, rz: number, colour: number, lift = 0.75, cardM = 0.36) => {
    const cards = Math.round(16 + 34 * (rx * ry + ry * rz + rx * rz));
    clumps.push({ x, y: ground(x, z) + ry * lift, z, rx, ry, rz, cards: Math.min(240, cards), cardM, colour });
  };
  const frontZ = H.frontWallZ + D.verandah;
  const gardenZ = H.frontWallZ - D.body - D.backVerandah;
  for (const [i, v] of HILL_VILLAS.entries()) {
    const x0 = H.minX + i * H.plotW;
    const gate = villaGateX(v);
    // The path from the gate to the steps.
    for (let k = 0; k < 2; k++) {
      const z = frontZ + 1.65 + k * 0.7;
      parts.push({ colour: 0x9b917d, layer: 'fence', tris: box(gate, ground(gate, z) - 0.02, z, 1.2, 0.1, 0.72) });
    }
    if (v.flowers) {
      // The climber on the verandah: up the end post and along the beam, with pink flowers.
      const vx = v.x - v.w / 2;
      const floor = ground(v.x, frontZ) + FLOOR_ABOVE_FRONT_M;
      const vine: [number, number, number, number, number, number][] = [
        [vx + 0.25, 0.1, frontZ + 0.3, 0.75, 1.0, 0.42],
        [vx + 0.45, 1.35, frontZ + 0.22, 0.7, 0.95, 0.36],
        [vx + 0.7, 2.3, frontZ + 0.22, 0.85, 0.42, 0.34],
        [vx + 1.8, 2.36, frontZ + 0.2, 0.7, 0.2, 0.24],
        [vx + 2.9, 2.32, frontZ + 0.2, 0.75, 0.24, 0.26],
        [vx + 4.4, 2.35, frontZ + 0.2, 0.6, 0.22, 0.24],
      ];
      for (const [cx, cy, cz, rx, ry, rz] of vine) {
        clumps.push({ x: cx, y: floor + cy, z: cz, rx, ry, rz, cards: Math.round(40 + 170 * rx * ry), cardM: 0.28, colour: 0x3f6128 });
        const pink: P3[] = [];
        const pale: P3[] = [];
        for (let k = 0; k < Math.round(4 + 9 * rx * ry); k++) {
          const a = rand() * Math.PI;
          const e = rand() * 1.8 - 0.9;
          const q = Math.sqrt(1 - e * e);
          const n: [number, number] = [Math.cos(a), Math.max(0.25, Math.sin(a))];
          for (let j = 0; j < 4; j++) {
            const at: P3 = [cx + Math.cos(a) * q * rx * 0.98 + (rand() - 0.5) * 0.14, floor + cy + e * ry * 0.92 + (rand() - 0.5) * 0.14, cz + Math.sin(a) * q * rz * 1.02 + 0.04];
            (j % 3 ? pale : pink).push(...blossom(at, n[0], n[1], 0.05));
          }
        }
        parts.push({ colour: 0xd98bab, layer: 'bloom', tris: pink }, { colour: 0xf0cbd8, layer: 'bloom', tris: pale });
      }
      // Agapanthus on the verge outside the fence, blue and white, clear of the gate.
      for (let x = x0 + 0.5; x < x0 + H.plotW - 0.4; x += 0.5) {
        if (Math.abs(x - gate) < 1.05) continue;
        const roll = rand();
        parts.push(...strapPlant(ground, x + (rand() - 0.5) * 0.2, H.fenceZ + 0.5 + rand() * 0.4, 0.95 + rand() * 0.2, rand, roll < 0.36 ? 0x6f74c4 : roll < 0.72 ? 0xeef0ea : null));
      }
      clump(gate - 1.7, frontZ + 1.4, 0.75, 0.7, 0.6, 0x5a7433);
    } else {
      for (let x = x0 + 1.2; x < x0 + H.plotW - 1; x += 1.6 + rand() * 1.2) {
        if (Math.abs(x - gate) < 1.4) continue;
        clump(x, H.fenceZ - 0.9 - rand() * 0.5, 0.5 + rand() * 0.25, 0.4 + rand() * 0.25, 0.45, [0x4d6a30, 0x5f7440, 0x46602f][Math.floor(rand() * 3)]);
      }
    }
    // A tall evergreen hedge between neighbours, beside the houses' fronts, where the photographs have one.
    if (i > 0) for (let k = 0; k < 3; k++) clump(x0 + 0.1 + (rand() - 0.5) * 0.3, H.fenceZ - 1.4 - k * 1.7, 0.72, 1.75 + rand() * 0.3, 1.05, 0x36532a, 0.85, 0.4);
    // Where the garden steps come down.
    const steps = v.x + (v.wing === 'left' && v.wingW > 0 ? 1 : -1) * (v.w / 6);
    // The garden behind: a long bed under the verandah, shrubs down both sides, lawn between.
    for (let x = x0 + 1.4; x < x0 + H.plotW - 1.2; x += 1.15) {
      if (Math.abs(x - steps) < 1.5) continue;
      const z = gardenZ - 1.1 - rand() * 1.4;
      if (rand() < 0.45) clump(x, z, 0.55 + rand() * 0.3, 0.45 + rand() * 0.3, 0.5, [0x55732f, 0x476a33, 0x6d8038][Math.floor(rand() * 3)]);
      else for (let k = 0; k < 2; k++) parts.push(...strapPlant(ground, x + (rand() - 0.5) * 0.7, z - rand() * 0.8, 0.7 + rand() * 0.3, rand, [0xe59a78, 0x8a4f9e, 0xe8d9a0, 0xd77a86][Math.floor(rand() * 4)]));
    }
    // Trodden bare at the foot of the garden steps and inside the gate.
    parts.push(
      ...lawn(ground, x0 + 0.1, x0 + H.plotW - 0.1, H.backFenceZ + 0.1, gardenZ - 0.5, [[steps, gardenZ - 1.4], [steps, gardenZ - 2.4]], grass),
      ...lawn(ground, x0 + 0.1, x0 + H.plotW - 0.1, H.frontWallZ + 0.1, H.fenceZ - 0.1, [[gate, frontZ + 2], [gate, H.fenceZ - 0.4]], grass)
    );
    // Flowering bushes in front of the bed, thickest at the two sides: apricot, pink and mauve, one colour a bush.
    for (const across of [0.1, 0.2, 0.31, 0.7, 0.81, 0.91]) {
      const [x, z] = [x0 + H.plotW * across + (rand() - 0.5) * 0.4, gardenZ - 3.2 - Math.abs(across - 0.5) * 3 - rand() * 0.6];
      const [rx, ry] = [0.6 + rand() * 0.25, 0.5 + rand() * 0.2];
      clump(x, z, rx, ry, 0.55, 0x55713a);
      const flowers: P3[] = [];
      for (let k = 0; k < 34; k++) {
        const a = rand() * Math.PI * 2;
        const up = rand();
        const q = Math.sqrt(1 - up * up);
        flowers.push(...blossom([x + Math.cos(a) * q * rx, ground(x, z) + ry * (0.75 + up), z + Math.sin(a) * q * 0.55], Math.cos(a), Math.sin(a), 0.075));
      }
      parts.push({ colour: [0xe39a72, 0xd98bab, 0x9a6fb0, 0xefe6cf][Math.floor(rand() * 4)], layer: 'bloom', tris: flowers });
    }
    for (const side of [0, 1]) {
      for (let k = 0; k < 4; k++) {
        const x = side ? x0 + H.plotW - 1.3 : x0 + 1.3;
        clump(x + (rand() - 0.5) * 0.5, gardenZ - 3 - k * 2.6 - rand(), 0.9 + rand() * 0.5, 0.8 + rand() * 0.8, 0.9 + rand() * 0.4, [0x3f5e2b, 0x4f6d34, 0x5d6b3a, 0x6a3b34][Math.floor(rand() * 4)], 0.8, 0.4);
      }
    }
  }
  return { parts, clumps };
}
