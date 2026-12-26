import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { setShadowShape } from './render/shadowShape';

/**
 * C-208: the gas lamps and telegraph poles of the streets. Every size stands in the two tables here, read off one photograph: Thames Street,
 * Burton Brothers 2854, about 1881 (HISTORY.md H-137, H-139). tools/measure/register.json holds the measured values and their margins,
 * tests/measures.test.mjs compares them with these tables. That the lamps of 1881 still stood in 1914 is assumed.
 */

/** Height above the ground and radius, both as shares of the lamp's height, from the ground up. `fine`: seen only from near. */
type Ring = readonly [height: number, radius: number, fine?: 'fine'];

export const STREET_LAMP = {
  /** To the tip of the spike, m: scale from the high wheel beside the lamp, taken as 54 in; 7 % either way. */
  high: 4.35,
  /** Round cast-iron post: plinth, step, waist, collar, tapered shaft with three rings, flare under the lantern. */
  post: [
    [0, 0.0445], [0.037, 0.0445], [0.04, 0.0375, 'fine'], [0.053, 0.0375], [0.074, 0.0198, 'fine'], [0.086, 0.0268, 'fine'], [0.096, 0.0159],
    [0.602, 0.0108], [0.6055, 0.0145, 'fine'], [0.609, 0.0105, 'fine'],
    [0.658, 0.01], [0.6613, 0.0137, 'fine'], [0.6647, 0.0098, 'fine'],
    [0.688, 0.0098, 'fine'], [0.6913, 0.0125, 'fine'], [0.695, 0.0082, 'fine'], [0.716, 0.0082], [0.75, 0.0155], [0.7605, 0.0325],
  ] as readonly Ring[],
  /** Six-sided lantern: glass widening upward, eaves, glazed roof, then the vented cap with its balls and spike. */
  lantern: {
    sides: 6,
    glass: [[0.7635, 0.0318], [0.8574, 0.0513]] as readonly Ring[],
    eaves: [[0.8574, 0.0513], [0.8746, 0.0692], [0.881, 0.0635]] as readonly Ring[],
    roof: [[0.881, 0.0635], [0.9223, 0.0213]] as readonly Ring[],
    cap: [
      [0.9223, 0.0213], [0.9367, 0.0284], [0.941, 0.0161], [0.956, 0.0107], [0.967, 0.007, 'fine'], [0.9715, 0.0098, 'fine'], [0.978, 0.005, 'fine'],
      [0.986, 0.0075, 'fine'], [1, 0],
    ] as readonly Ring[],
    /** Width of an iron glazing bar. */
    bar: 0.0045,
  },
  /** Where the mantle burns. */
  flame: 0.81,
} as const;

/**
 * What the register compares: the lantern from its foot to the tip, and its width over the eaves as the photograph shows it. The bars between
 * the panes say that one edge of the photographed lantern stood 46 degrees off the line of sight, the widest one therefore 106.
 */
export const lampShares = {
  lantern: 1 - STREET_LAMP.lantern.glass[0][0],
  wideAsPhotographed: Math.max(...STREET_LAMP.lantern.eaves.map(([, r]) => r)) * 2 * Math.sin((106 * Math.PI) / 180),
};

/**
 * The pole behind the second lamp of the photograph, on the scale of that lamp: about 10 % either way, because pole and lamp may not be equally
 * far off. Two insulators on each side of every arm: a guess from blurred spots.
 */
export const TELEGRAPH_POLE = {
  high: 8.5,
  /** Pale old paint: on the photograph nearly as light as the sky, on the postcard white. The exact tint is a guess. */
  color: 0xb9ae9c,
  radiusFoot: 0.16,
  radiusTop: 0.09,
  /** The pole goes on into the ground, for uneven ground. */
  buried: 0.4,
  arms: { count: 4, topBelowTip: 0.12, apart: 0.35, long: 1.42, thick: 0.09 },
  insulators: { at: [-0.62, -0.3, 0.3, 0.62], high: 0.095, radiusFoot: 0.044, radiusTop: 0.032 },
} as const;

/** Heights of the cross arms above the ground, top one first. */
export const poleArmHeights = Array.from({ length: TELEGRAPH_POLE.arms.count }, (_, i) => TELEGRAPH_POLE.high - TELEGRAPH_POLE.arms.topBelowTip - i * TELEGRAPH_POLE.arms.apart);
/** The wire lies on top of the insulator. */
export const WIRE_ABOVE_ARM = TELEGRAPH_POLE.arms.thick / 2 + TELEGRAPH_POLE.insulators.high;

/** A shape turned round the upright axis from its rings, each ring to the next one face. `flat`: panes with edges, not a round body. */
function turned(rings: readonly Ring[], sides: number, scale: number, flat = false, fine = true): THREE.BufferGeometry {
  const used = rings.filter((r) => fine || !r[2]);
  const position: number[] = [];
  const normal: number[] = [];
  const n = new THREE.Vector3();
  for (let i = 0; i + 1 < used.length; i++) {
    const [h0, r0] = used[i];
    const [h1, r1] = used[i + 1];
    for (let s = 0; s < sides; s++) {
      const corner = (h: number, r: number, k: number) => {
        const a = (k / sides) * Math.PI * 2;
        const facing = flat ? ((s + 0.5) / sides) * Math.PI * 2 : a;
        position.push(Math.sin(a) * r * scale, h * scale, Math.cos(a) * r * scale);
        // A pane stands back from its corners, so its slope is a little less than the ring's.
        const slope = (r0 - r1) * (flat ? Math.cos(Math.PI / sides) : 1);
        n.set(Math.sin(facing) * (h1 - h0), slope, Math.cos(facing) * (h1 - h0)).normalize();
        normal.push(n.x, n.y, n.z);
      };
      corner(h0, r0, s); corner(h0, r0, s + 1); corner(h1, r1, s + 1);
      if (r1 > 0) { corner(h0, r0, s); corner(h1, r1, s + 1); corner(h1, r1, s); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return geo;
}

/** The iron bars on the edges between the panes, from ring to ring: one face each, a hair in front of the glass. */
function glazingBars(rings: readonly Ring[], sides: number, scale: number): THREE.BufferGeometry {
  const { bar } = STREET_LAMP.lantern;
  const position: number[] = [];
  const normal: number[] = [];
  const [[h0, r0], [h1, r1]] = rings;
  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2;
    const out = [Math.sin(a), Math.cos(a)];
    const across = [Math.cos(a), -Math.sin(a)];
    const p = (h: number, r: number, side: number) => {
      const d = r + bar * 0.15;
      return [(out[0] * d + (across[0] * side * bar) / 2) * scale, h * scale, (out[1] * d + (across[1] * side * bar) / 2) * scale];
    };
    for (const q of [p(h0, r0, -1), p(h0, r0, 1), p(h1, r1, 1), p(h0, r0, -1), p(h1, r1, 1), p(h1, r1, -1)]) {
      position.push(...q);
      normal.push(out[0], 0, out[1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return geo;
}

function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }));
  parts.forEach((p) => p.dispose());
  return geo;
}

/** `seen` with `shadow`, a simpler closed shape, behind it: drawn into the shadow map only. */
function withShadow(seen: THREE.BufferGeometry, shadow: THREE.BufferGeometry): THREE.BufferGeometry {
  const first = seen.attributes.position.count;
  const both = joined([seen, shadow]);
  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
  const shadowIndex = range(first, both.attributes.position.count);
  both.setIndex(range(0, first));
  both.boundingBox = new THREE.Box3().setFromBufferAttribute(both.attributes.position as THREE.BufferAttribute);
  setShadowShape(both, shadowIndex);
  return both;
}

/** Shapes for repeatByDistance(): near, then one for each distance of DRAW_RULES.tiers. */
export function lampShapes(): { iron: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[] } {
  const { high, post, lantern } = STREET_LAMP;
  const { sides, glass, roof, eaves, cap } = lantern;
  const shadow = [post[0], post[6], post[post.length - 3], glass[0], eaves[1], cap[1], cap[cap.length - 1]];
  const iron = (finePost: boolean) =>
    withShadow(
      joined([
        turned(post, 6, high, false, finePost), turned(eaves, sides, high, true), turned(cap, sides, high),
        glazingBars(glass, sides, high), glazingBars(roof, sides, high),
      ]),
      turned(shadow, 4, high)
    );
  const panes = joined([turned(glass, sides, high, true), turned(roof, sides, high, true)]);
  // Dark rings against a light street still show at 60 m; from 100 m on nobody sees them.
  const near = iron(true);
  const far = iron(false);
  return { iron: [near, near, far, far], glass: [panes, panes, panes, panes] };
}

export function poleShapes(): { pole: THREE.BufferGeometry[]; arms: THREE.BufferGeometry[]; insulators: (THREE.BufferGeometry | null)[] } {
  const { high, buried, radiusFoot, radiusTop, arms, insulators } = TELEGRAPH_POLE;
  const rings: Ring[] = [[-buried, radiusFoot], [high, radiusTop], [high + 0.03, 0]];
  const pole = (sides: number) => withShadow(turned(rings, sides, 1), turned(rings, 4, 1));
  const crossArms = joined(poleArmHeights.map((y) => new THREE.BoxGeometry(arms.long, arms.thick, arms.thick).translate(0, y, radiusTop + arms.thick / 2)));
  const glass = (sides: number) =>
    joined(poleArmHeights.flatMap((y) => insulators.at.map((x) => {
      const foot = y + arms.thick / 2;
      return turned([[0, insulators.radiusFoot], [insulators.high, insulators.radiusTop]], sides, 1).translate(x, foot, radiusTop + arms.thick / 2);
    })));
  const far = pole(5);
  return { pole: [pole(8), far, far, far], arms: [crossArms, crossArms, crossArms, crossArms], insulators: [glass(5), glass(4), null, null] };
}
