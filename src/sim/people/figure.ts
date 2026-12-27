/**
 * Street people (C-141): body + clothes = one mesh. Each garment is one function of the build's joints and the dress row; none
 * knows who wears it. Torso garments share one set of rings (`trunk`), and lapels, aprons, belts and buttons are patches on
 * those rings. Pure numbers: see shape.ts.
 */
import { BONE, BUILDS, jointsOf, type Build, type Joints } from './builds';
import { CLOTH, type ClothId, type Dress } from './outfits';
import { ShapeBuilder, lerp, mix, rgb, ringAt, smooth, type FigureMesh, type Rgb, type Ring, type Weights } from './shape';

interface Ctx {
  s: ShapeBuilder;
  b: Build;
  j: Joints;
  d: Dress;
  /** Metres per unit of a 1.73 m man. */
  k: number;
  skin: Rgb;
  hair: Rgb;
  col: (id: ClothId, shade?: number) => Rgb;
  cloth: Rgb;
  lower: Rgb;
  /** Made to sit down: what hangs before the legs lies on them. */
  sits: boolean;
}

const SIDES = [0, 1] as const;
const sideOf = (s: 0 | 1) => (s === 0 ? -1 : 1);

/** Cloth below the hips: held by the pelvis at the waist, drawn along by the thighs further down. */
function hung(j: Joints, atHem: number, hemY: number) {
  return (y: number): ((x: number) => Weights) => {
    const pull = atHem * smooth(j.waistY, Math.max(hemY, j.kneeY * 0.7), y);
    const low = atHem * 0.9 * smooth(j.kneeY * 1.1, j.ankleY, y);
    return (x) => {
      const right = smooth(-j.hipX * 1.5, j.hipX * 1.5, x);
      const legs = Math.max(0, pull - low);
      return [
        [BONE.pelvis, 1 - legs - low],
        [right > 0.5 ? BONE.leg[1] : BONE.leg[0], legs * Math.max(right, 1 - right) + 0],
        [right > 0.5 ? BONE.leg[0] : BONE.leg[1], legs * Math.min(right, 1 - right) + low * Math.min(right, 1 - right)],
        [right > 0.5 ? BONE.knee[1] : BONE.knee[0], low * Math.max(right, 1 - right)],
      ];
    };
  };
}

/** The trunk under a garment `ease` thick, from the shoulders down to the hips. */
function trunk(c: Ctx, color: Rgb, ease: number, o: { corset?: boolean; boxy?: number } = {}): Ring[] {
  const { b, j, k } = c;
  const box = o.boxy ?? 0.88;
  const neck = 0.058 * k * b.head;
  const chestY = lerp(j.waistY, j.shoulderY, 0.6);
  const bustY = lerp(j.waistY, j.shoulderY, 0.5);
  const waistW = b.waist * (o.corset ? 0.95 : 1) + ease;
  const up = (t: number): Weights => mix(BONE.pelvis, BONE.chest, t);
  return [
    { at: j.hipY - 0.03 * k, rx: b.hip + ease, rf: b.depth * 0.9 + b.belly * 0.5 + ease, rb: b.depth * 1.02 + ease, square: box, color, weights: up(0), keep: true },
    { at: j.hipY + 0.05 * k, rx: b.hip * 0.99 + ease, rf: b.depth * 0.92 + b.belly * 0.85 + ease, rb: b.depth + ease, square: box, color, weights: up(0.1) },
    { at: j.waistY, rx: waistW, rf: b.depth * 0.86 + b.belly + ease, rb: b.depth * 0.8 + ease, square: box, color, weights: up(0.5), keep: true },
    { at: lerp(j.waistY, bustY, 0.5), rx: lerp(waistW, b.chest + ease, 0.55), rf: b.depth * 0.92 + b.belly * 0.6 + b.bust * 0.45 + ease, rb: b.depth * 0.88 + ease, square: box, color, weights: up(0.85) },
    { at: bustY, rx: b.chest * 0.98 + ease, rf: b.depth * 0.97 + b.bust + ease, rb: b.depth * 0.95 + ease, square: box, color, weights: up(1), keep: b.bust > 0 },
    { at: chestY, rx: b.chest * 1.03 + ease, rf: b.depth * 0.94 + b.bust * 0.7 + ease, rb: b.depth * 0.99 + ease, square: box, color, weights: up(1) },
    { at: j.shoulderY - 0.018 * k, rx: b.shoulder * 0.99 + ease * 0.7, rf: b.depth * 0.72 + b.bust * 0.12 + ease, rb: b.depth * 0.86 + ease, square: 0.92, color, weights: up(1), keep: true },
    { at: j.shoulderY + 0.02 * k, rx: b.shoulder * 0.86 + ease * 0.5, rf: b.depth * 0.54 + ease * 0.8, rb: b.depth * 0.72 + ease * 0.8, color, weights: up(1), keep: true },
    { at: j.shoulderY + 0.046 * k, rx: neck * 1.45 + ease * 0.4, rf: neck * 1.02 + ease * 0.4, rb: neck * 1.3 + ease * 0.4, o: -0.004 * k, color, weights: up(1), keep: true },
    { at: j.shoulderY + 0.062 * k, rx: neck * 1.12 + ease * 0.25, rf: neck * 0.98 + ease * 0.25, rb: neck * 1.12 + ease * 0.25, o: -0.004 * k, color, weights: up(1), keep: true },
  ];
}

/** Only the part of a trunk above the waist: a shirt or bodice tucked into trousers or a skirt. */
const tucked = (rings: Ring[]): Ring[] => [{ ...rings[1], rx: rings[1].rx * 0.88, rf: rings[1].rf * 0.86, rb: rings[1].rb * 0.86 }, ...rings.slice(2)];

function sleeves(c: Ctx, color: Rgb, o: { ease: number; to?: number; full?: number; cuff?: Rgb; bare?: Rgb }): void {
  const { b, j, k, s } = c;
  const r = b.limb * k;
  const end = lerp(j.shoulderY, j.wristY, o.to ?? 0.985);
  for (const side of SIDES) {
    const x = sideOf(side) * j.shoulderX;
    const inward = -sideOf(side);
    const arm = BONE.arm[side];
    const el = BONE.elbow[side];
    const w = (y: number): Weights => {
      if (y > j.shoulderY - 0.05 * k) return mix(arm, BONE.chest, 0.35 * smooth(j.shoulderY - 0.05 * k, j.shoulderY + 0.05 * k, y));
      return mix(arm, el, smooth(j.elbowY + 0.055 * k, j.elbowY - 0.055 * k, y));
    };
    const ring = (y: number, rad: number, colr: Rgb, keep = false, dx = 0): Ring => ({
      at: y, x: x + dx, o: 0, rx: rad * 0.92, rf: rad, rb: rad * 1.05, color: colr, weights: w(y), keep,
    });
    const e = o.ease;
    const all: Ring[] = [
      ring(j.shoulderY + 0.03 * k, 0.016 * r + e * 0.3, color, true, inward * 0.03 * k),
      ring(j.shoulderY + 0.018 * k, 0.036 * r + e * 0.6, color, true, inward * 0.02 * k),
      ring(j.shoulderY - 0.012 * k, 0.051 * r + e * 0.9, color, true, inward * 0.007 * k),
      ring(j.shoulderY - 0.075 * k, 0.052 * r + e, color, true),
      ring(j.elbowY + 0.05 * k, 0.044 * r + e, color, true),
      ring(j.elbowY, 0.043 * r + e, color, true),
      ring(j.elbowY - 0.05 * k, (0.041 + (o.full ?? 0) * 0.4) * r + e, color, true),
      ring(lerp(j.elbowY, j.wristY, 0.68), (0.036 + (o.full ?? 0)) * r + e, color),
      ring(j.wristY + 0.012 * k, 0.03 * r + e * 1.1, color, true),
    ];
    const kept = all.filter((q) => q.at >= end - 1e-6);
    if (end > j.wristY + 0.02 * k) kept.push({ ...ringAt(all, end), at: end, color, keep: true });
    s.loft(kept, { capStart: 'round', capEnd: 'flat', minSegments: 6 });
    if (o.bare) {
      const skinArm = [end + 0.01 * k, lerp(end, j.wristY, 0.35), j.wristY].map((y, i) => ring(y, [0.036, 0.036, 0.024][i] * r, o.bare!, true));
      if (end < j.elbowY + 0.09 * k && end > j.elbowY) skinArm.splice(1, 0, ring(j.elbowY, 0.037 * r, o.bare, true));
      s.loft(skinArm, { capEnd: 'open', minSegments: 6 });
      const roll = 0.012 * k;
      s.loft([ring(end + roll * 2, 0.044 * r + e, color, true), ring(end + roll, 0.049 * r + e, color, true), ring(end - roll * 0.4, 0.044 * r + e, color, true)], { capEnd: 'flat' });
    } else if (o.cuff) {
      s.loft([ring(j.wristY + 0.02 * k, 0.029 * r + e * 0.6, o.cuff, true), ring(j.wristY - 0.008 * k, 0.028 * r + e * 0.6, o.cuff, true)], { capEnd: 'flat' });
    }
    hand(c, side);
  }
}

function hand(c: Ctx, side: 0 | 1): void {
  const { b, j, k, s, d } = c;
  if (d.prop === 'reins' || (d.prop === 'reinsInLeft' && side === 1)) return fist(c, side);
  const gloved = d.style === 'lady' && d.prop !== 'basket' && d.top !== 'blouse';
  const color = gloved ? c.col(d.cloth === 'skirtTan' ? 'glove' : 'gloveDark') : c.skin;
  const r = k * (0.55 + 0.45 * b.limb);
  const x = sideOf(side) * j.shoulderX;
  const w: Weights = [[BONE.hand[side], 1]];
  const y = j.wristY;
  // The palm faces the thigh: narrow across, wide front to back; the fingers curl forward a little.
  const ring = (dy: number, rx: number, rf: number, rb: number, o = 0): Ring => ({ at: y - dy * r, x: x - sideOf(side) * 0.002 * k, o: o * r, rx: rx * r, rf: rf * r, rb: rb * r, square: 0.85, color, weights: w });
  s.loft(
    [ring(-0.02, 0.021, 0.024, 0.024), ring(0.02, 0.019, 0.032, 0.028), ring(0.055, 0.018, 0.041, 0.034), ring(0.09, 0.017, 0.039, 0.035, 0.003),
      ring(0.13, 0.015, 0.032, 0.032, 0.011), ring(0.165, 0.011, 0.021, 0.024, 0.021)],
    { capEnd: 'round', minSegments: 6 }
  );
  const t = (dy: number, o: number, rad: number, dx: number): Ring => ({ at: y - dy * r, x: x - sideOf(side) * dx * r, o: o * r, rx: rad * r, rf: rad * r, rb: rad * r, color, weights: w });
  s.loft([t(0.03, 0.026, 0.012, 0.006), t(0.065, 0.045, 0.0125, 0.014), t(0.1, 0.052, 0.0095, 0.016)], { capStart: 'round', capEnd: 'round' });
}

/** A hand closed on a rein: the forearm's line runs on through it, the thumb lies on top. */
function fist(c: Ctx, side: 0 | 1): void {
  const { b, j, k, s } = c;
  const r = k * (0.55 + 0.45 * b.limb);
  const out = sideOf(side);
  const x = out * j.shoulderX;
  const w: Weights = [[BONE.hand[side], 1]];
  const ring = (dy: number, rx: number, rf: number, rb: number, o = 0, dx = 0): Ring => ({ at: j.wristY - dy * r, x: x - out * dx * r, o: o * r, rx: rx * r, rf: rf * r, rb: rb * r, square: 0.78, color: c.skin, weights: w, keep: true });
  s.loft([ring(-0.02, 0.021, 0.024, 0.024), ring(0.022, 0.02, 0.031, 0.029), ring(0.05, 0.026, 0.041, 0.04, 0, 0.005), ring(0.088, 0.029, 0.043, 0.044, 0, 0.009), ring(0.108, 0.023, 0.036, 0.038, 0, 0.011)], { capEnd: 'round', minSegments: 7 });
  s.loft([ring(0.028, 0.012, 0.012, 0.012, 0.03, 0.008), ring(0.066, 0.0125, 0.0125, 0.0125, 0.045, 0.014), ring(0.098, 0.01, 0.01, 0.01, 0.042, 0.012)], { capStart: 'round', capEnd: 'round' });
}

function boots(c: Ctx, color: Rgb, high = 0.12): void {
  const { b, j, k, s } = c;
  const r = k * (0.6 + 0.4 * b.limb);
  const sole = rgb(CLOTH.boot, 0.6);
  for (const side of SIDES) {
    const x = sideOf(side) * j.hipX;
    const w: Weights = [[BONE.ankle[side], 1]];
    const wk = (y: number) => mix(BONE.ankle[side], BONE.knee[side], smooth(j.ankleY, j.ankleY + 0.05 * k, y));
    // Upper: along z from heel to toe, turned out a touch at the toe.
    const top = j.ankleY;
    const ring = (z: number, half: number, h: number): Ring => ({ at: z, x: x + sideOf(side) * z * 0.1, o: h * 0.42, rx: half * r, rf: h * 0.58, rb: h * 0.36, square: 0.8, color, weights: w });
    s.loft(
      [ring(-j.heel * 1.35, 0.022, top * 0.8), ring(-j.heel, 0.034, top), ring(0.012 * k, 0.037, top * 1.05), ring(j.ball * 0.55, 0.04, top * 0.82),
        ring(j.ball, 0.045, top * 0.6), ring(j.ball * 1.3, 0.038, top * 0.5), ring(j.ball * 1.48, 0.021, top * 0.38)],
      { axis: 'z', capStart: 'round', capEnd: 'round', minSegments: 6 }
    );
    const slab = (z: number, half: number, lo: number, hi: number): Ring => ({ at: z, x: x + sideOf(side) * z * 0.1, o: (lo + hi) / 2, rx: half * r, rf: (hi - lo) / 2, rb: (hi - lo) / 2, square: 0.5, color: sole, weights: w });
    const t = 0.013 * k;
    s.loft([slab(-j.heel * 1.38, 0.028, 0, t * 1.7), slab(j.heel * 0.35, 0.034, 0, t * 1.7)], { axis: 'z', capStart: 'flat', capEnd: 'flat' });
    s.loft([slab(j.heel * 0.2, 0.034, t * 0.5, t * 1.5), slab(j.ball, 0.049, 0, t), slab(j.ball * 1.35, 0.038, 0.001, t), slab(j.ball * 1.52, 0.016, 0.003, t)], { axis: 'z', capStart: 'flat', capEnd: 'flat', minSegments: 6 });
    if (high > 0) {
      const leg = (y: number, rad: number): Ring => ({ at: y, x, o: -0.006 * k, rx: rad * r, rf: rad * r, rb: rad * r * 1.08, color, weights: wk(y), keep: true });
      s.loft([leg(top * 0.7, 0.036), leg(top + 0.035 * k, 0.037), leg(top + high * k, 0.043)], { capEnd: 'round', minSegments: 6 });
    }
  }
}

function trousers(c: Ctx, color: Rgb, o: { knickers?: boolean; stocking?: Rgb; covered?: boolean } = {}): void {
  const { b, j, k, s } = c;
  const r = k * b.limb;
  for (const side of SIDES) {
    const out = sideOf(side);
    const x = out * j.hipX;
    const leg = BONE.leg[side];
    const kn = BONE.knee[side];
    const w = (y: number): Weights =>
      y > j.hipY - 0.04 * k ? mix(leg, BONE.pelvis, 0.5 * smooth(j.hipY - 0.04 * k, j.hipY + 0.06 * k, y)) : mix(leg, kn, smooth(j.kneeY + 0.07 * k, j.kneeY - 0.07 * k, y));
    const ring = (y: number, rad: number, colr = color, keep = true, dx = 0, o2 = 0): Ring => ({ at: y, x: x + out * dx * k, o: o2 * k, rx: rad * r * 0.96, rf: rad * r, rb: rad * r * 1.06, color: colr, weights: w(y), keep });
    const top = [
      ring(j.hipY + 0.055 * k, 0.078, color, true, -0.008), ring(j.hipY - 0.025 * k, 0.097, color, true, -0.006, 0.003), ring(lerp(j.hipY, j.kneeY, 0.4), 0.083, color, false),
      ring(j.kneeY + 0.06 * k, 0.067), ring(j.kneeY, 0.064, color, true, 0, 0.004),
    ];
    if (o.knickers) {
      // Buttoned just below the knee, full above the band; ribbed stockings under.
      s.loft([...top, ring(j.kneeY - 0.035 * k, 0.071), ring(j.kneeY - 0.075 * k, 0.05)], { capStart: 'round', capEnd: 'flat', minSegments: 7 });
      const st = o.stocking!;
      s.loft([ring(j.kneeY - 0.05 * k, 0.046, st), ring(lerp(j.kneeY, j.ankleY, 0.36), 0.053, st, true, 0, -0.008), ring(lerp(j.kneeY, j.ankleY, 0.72), 0.036, st), ring(j.ankleY + 0.02 * k, 0.032, st)], { minSegments: 6 });
    } else {
      s.loft(
        [...top, ring(j.kneeY - 0.06 * k, 0.062), ring(lerp(j.kneeY, j.ankleY, 0.45), 0.062, color, false, 0, -0.006), ring(j.ankleY + 0.045 * k, 0.058), ring(j.ankleY + 0.0 * k, 0.061, color, true, 0, 0.006)],
        { capStart: 'round', capEnd: 'flat', minSegments: 7 }
      );
    }
  }
  // Seat: joins the legs and comes up to the waist over the shirt.
  const [hips, belly, waist] = trunk(c, color, 0.011 * k);
  const pelvis: Weights = [[BONE.pelvis, 1]];
  const under = (y: number, f: number): Ring => ({ ...hips, at: y, rx: hips.rx * f, rf: hips.rf * f * 0.86, rb: hips.rb * f, weights: pelvis, keep: true });
  const low = [under(j.hipY - 0.06 * k, 0.4), under(j.hipY - 0.03 * k, 0.76), under(j.hipY + 0.015 * k, 0.94)];
  // Under a coat only the seat is needed.
  s.loft(o.covered ? low : [...low, { ...belly, keep: true }, waist], { capStart: 'round', minSegments: 8 });
}

/** Shirt front, collar and tie in the opening of a coat. `open`: half angle of the V at the top; `to`: where it closes. */
function shirtFront(c: Ctx, on: Ring[], o: { closes: number; open: number; shirt: Rgb; tie?: Rgb; bow?: boolean; vest?: Rgb }): void {
  const { j, k, s } = c;
  const top = j.shoulderY + 0.052 * k;
  s.patch(on, { from: o.closes, to: top, left: (t) => -o.open * t ** 0.8 - 0.02, right: (t) => o.open * t ** 0.8 + 0.02, color: o.vest ?? o.shirt, lift: 0.003 });
  if (o.vest) s.patch(on, { from: lerp(o.closes, top, 0.42), to: top, left: (t) => -o.open * 0.72 * t - 0.02, right: (t) => o.open * 0.72 * t + 0.02, color: o.shirt, lift: 0.006 });
  // A tie, widest where it goes into the waistcoat, pinched at the knot.
  const half = (t: number) => 0.055 + 0.05 * Math.sin(Math.min(1, t * 1.25) * Math.PI) + 0.07 * smooth(0.82, 1, t);
  if (o.tie && o.bow) {
    const neck = on[on.length - 1];
    bowTie(c, [0, top - 0.026 * k, (neck.o ?? 0) + neck.rf + 0.026 * k]);
  } else if (o.tie) s.patch(on, { from: lerp(o.closes, top, o.vest ? 0.43 : 0.1), to: top, left: (t) => -half(t), right: half, color: o.tie, lift: 0.009, small: true });
}

function bowTie({ s, k, d, col }: Ctx, [x, y, z]: readonly [number, number, number]): void {
  const w: Weights = [[BONE.chest, 1]];
  for (const side of [-0.021, 0.021]) s.blob([x + side * k, y, z], [0.019 * k, 0.012 * k, 0.007 * k], col(d.trim), w, 4);
  s.blob([x, y, z], [0.007 * k, 0.009 * k, 0.01 * k], col(d.trim), w, 3);
}

/** Turned-down revers either side of the opening, a shade lighter than the coat so they catch the eye as an edge. */
function lapels(c: Ctx, on: Ring[], color: Rgb, closes: number, open: number): void {
  const top = c.j.shoulderY + 0.05 * c.k;
  for (const side of [-1, 1]) {
    const inner = (t: number) => side * (open * t ** 0.8 + 0.01);
    const outer = (t: number) => side * (open * t ** 0.8 + 0.06 + 0.42 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.8);
    c.s.patch(on, { from: closes, to: top, left: side < 0 ? outer : inner, right: side < 0 ? inner : outer, color, lift: 0.009 });
  }
}

function collar(c: Ctx, color: Rgb, o: { high?: number; wide?: number } = {}): void {
  const { b, j, k, s } = c;
  const r = 0.056 * k * b.head * (o.wide ?? 1);
  const w: Weights = mix(BONE.chest, BONE.head, 0.25);
  const ring = (y: number, f: number): Ring => ({ at: y, o: -0.003 * k, rx: r * f, rf: r * f * 1.02, rb: r * f * 1.05, color, weights: w, keep: true });
  s.loft([ring(j.shoulderY + 0.04 * k, 1.12), ring(j.shoulderY + (0.066 + (o.high ?? 0)) * k, 1.04)], { capEnd: 'flat', minSegments: 8 });
}

const buttons = (c: Ctx, on: Ring[], ys: number[], color: Rgb, at = 0, size = 0.007) => {
  for (const y of ys) c.s.patch(on, { from: y - size * c.k, to: y + size * c.k, left: () => at - size * 9, right: () => at + size * 9, color, lift: 0.0125, rows: 1, small: true });
};

function skirtOf(c: Ctx, color: Rgb, o: { hemY: number; hem: number; ease: number; top?: number; folds?: number }): Ring[] {
  const { b, j, k, s } = c;
  const w = hung(j, o.hemY < j.kneeY ? 0.78 : 0.8, o.hemY);
  const top = o.top ?? j.waistY + 0.01 * k;
  const waist = ringAt(trunk(c, color, o.ease, { corset: b.bust > 0 }), top);
  const hipR = b.hip + 0.012 * k + o.ease;
  const hem = o.hem * k;
  const ring = (y: number, rx: number, rf: number, rb: number): Ring => ({ at: y, rx, rf, rb, color, weights: w(y), keep: true });
  const hipLow = j.hipY - 0.04 * k;
  const rings: Ring[] = [
    { ...waist, at: top, color, weights: w(top), square: 1, keep: true },
    ring(j.hipY + 0.045 * k, hipR * 0.97, b.depth * 0.98 + b.belly * 0.7 + o.ease, b.depth * 1.16 + o.ease),
    ring(hipLow, hipR * 1.02, b.depth * 1.08 + b.belly * 0.5 + o.ease, b.depth * 1.26 + o.ease),
  ];
  const steps = Math.max(1, Math.round((hipLow - o.hemY) / (0.2 * k)));
  const last = rings[2];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    // Falls nearly straight to the knee and opens towards the hem, more behind than in front.
    const f = t ** 1.25;
    rings.push(ring(lerp(hipLow, o.hemY, t), lerp(last.rx, hem, f), lerp(last.rf, hem * 0.86, f), lerp(last.rb, hem * 1.04, f)));
  }
  s.loft(rings, { capEnd: 'flat', minSegments: 9, folds: { count: o.folds ?? 5, depth: 0.011 * k } });
  return rings;
}

/** Skirts of a coat below the hips: one bell round both legs, open line down the front. */
function coatSkirt(c: Ctx, color: Rgb, ease: number, hemY: number, flare: number): Ring[] {
  const { b, j, k, s } = c;
  const w = hung(j, hemY < j.hipY - 0.2 * k ? 0.72 : 0.5, hemY);
  const ring = (y: number, f: number): Ring => ({ at: y, rx: b.hip * f + ease, rf: (b.depth * 0.98 + b.belly * 0.6) * f + ease, rb: b.depth * 1.08 * f + ease, square: 0.92, color, weights: w(y), keep: true });
  const topY = j.hipY + 0.03 * k;
  const n = Math.max(1, Math.round((topY - hemY) / (0.17 * k)));
  const rings = Array.from({ length: n + 1 }, (_, i) => ring(lerp(topY, hemY, i / n), 1 + flare * (i / n)));
  s.loft(rings, { capEnd: 'flat', minSegments: 9 });
  return rings;
}

function apron(c: Ctx, on: Ring[], skirt: Ring[] | null): void {
  const { b, j, k, s, d } = c;
  const white = c.col(d.apron ?? 'apron');
  const top = j.waistY + 0.012 * k;
  if (skirt || c.sits) s.patch(on, { from: j.hipY - 0.025 * k, to: top, left: () => -1.15, right: () => 1.15, color: white, lift: 0.012 });
  if (skirt) {
    const hem = skirt[skirt.length - 1].at;
    s.patch(skirt, { from: lerp(hem, j.hipY, 0.22), to: j.hipY - 0.02 * k, left: () => -0.85, right: () => 0.85, color: white, lift: 0.014 });
  } else if (c.sits) {
    // Over a seated man's lap: it lies on both thighs, tight between them, and hangs a hand's breadth over the knees.
    const lap = (y: number): ((x: number) => Weights) => (x) => {
      const right = smooth(-j.hipX, j.hipX, x);
      const held = smooth(j.hipY + 0.05 * k, j.hipY - 0.07 * k, y);
      const over = smooth(j.kneeY + 0.03 * k, j.kneeY - 0.07 * k, y);
      return ([[BONE.pelvis, 1 - held], [BONE.leg[0], held * (1 - over) * (1 - right)], [BONE.leg[1], held * (1 - over) * right], [BONE.knee[0], held * over * (1 - right)], [BONE.knee[1], held * over * right]] as Weights).filter(([, v]) => v > 1e-3).slice(0, 4);
    };
    const r = k * b.limb;
    const fall = (y: number, rf: number): Ring => ({ at: y, rx: j.hipX + 0.09 * r, rf: rf * r, rb: 0.05 * k, square: 0.6, color: white, weights: lap(y), keep: true });
    const hem = j.kneeY - 0.17 * k;
    const cloth = [fall(j.hipY + 0.02 * k, 0.1), fall(j.hipY - 0.06 * k, 0.108), fall(lerp(j.hipY, j.kneeY, 0.5), 0.098), fall(j.kneeY + 0.06 * k, 0.094), fall(j.kneeY, 0.1), fall(j.kneeY - 0.06 * k, 0.086), fall(hem, 0.076)];
    s.patch(cloth, { from: hem, to: j.hipY + 0.02 * k, left: () => -1.25, right: () => 1.25, color: white, lift: 0.004 });
  } else {
    // Over trousers it is one cloth from the band down: round the body to the hips, then free in front of both legs.
    const w = hung(j, 0.86, j.kneeY);
    const waist = ringAt(on, top);
    const hips = ringAt(on, j.hipY);
    const lift = 0.012;
    const fall = (y: number, wide: number, out: number): Ring => ({ at: y, rx: hips.rx + lift + wide * k, rf: hips.rf + lift + out * k, rb: hips.rb, square: 0.75, color: white, weights: w(y), keep: true });
    const cloth = [{ ...waist, rx: waist.rx + lift, rf: waist.rf + lift }, fall(j.hipY, 0, 0), fall(lerp(j.hipY, j.kneeY, 0.5), 0, 0.018), fall(j.kneeY + 0.03 * k, 0, 0.026)];
    s.patch(cloth, { from: j.kneeY + 0.03 * k, to: top, left: () => -1.1, right: () => 1.1, color: white, lift: 0.004 });
  }
}

/** Dresses the trunk and legs. Returns nothing: everything goes to the builder. */
function dress(c: Ctx): void {
  const { b, j, k, s, d } = c;
  const bootCol = c.col(d.legs === 'knickers' || d.cloth === 'moleskin' ? 'bootBrown' : 'boot');
  const skirted = d.legs === 'skirt' || d.legs === 'shortSkirt';
  const trimCol = c.col(d.trim);
  const white = c.col('shirtCream');
  const chestAt = (t: number) => lerp(j.waistY, j.shoulderY, t);
  let skirt: Ring[] | null = null;

  const covered = d.top === 'sackCoat' || d.top === 'longCoat' || d.top === 'tunic' || d.top === 'jersey';
  if (d.legs === 'trousers') {
    trousers(c, c.lower, { covered });
    boots(c, bootCol, 0.06);
  } else if (d.legs === 'knickers') {
    const stocking = c.col('soot');
    trousers(c, c.lower, { knickers: true, stocking, covered });
    boots(c, bootCol, 0.075);
  } else {
    const long = d.legs === 'skirt';
    const stocking = c.col('soot');
    if (!long) {
      for (const side of SIDES) {
        const x = sideOf(side) * j.hipX;
        const ring = (y: number, rad: number): Ring => ({ at: y, x, rx: rad * k, rf: rad * k, rb: rad * k * 1.1, color: stocking, weights: mix(BONE.leg[side], BONE.knee[side], smooth(j.kneeY + 0.05 * k, j.kneeY - 0.05 * k, y)), keep: true });
        s.loft([ring(j.kneeY + 0.12 * k, 0.05), ring(j.kneeY, 0.04), ring(lerp(j.kneeY, j.ankleY, 0.36), 0.042), ring(j.ankleY + 0.02 * k, 0.028)]);
      }
    }
    boots(c, bootCol, long ? 0.09 : 0.1);
    skirt = skirtOf(c, c.cloth, { hemY: long ? j.ankleY * 0.9 : j.kneeY - 0.05 * k, hem: long ? 0.208 + b.hip * 0.16 : 0.23, ease: 0.006 * k, folds: long ? 5 : 8 });
  }

  switch (d.top) {
    case 'sackCoat':
    case 'longCoat': {
      const long = d.top === 'longCoat';
      const ease = (long ? 0.02 : 0.014) * k;
      const body = trunk(c, c.cloth, ease, { boxy: skirted ? 0.95 : 0.86, corset: skirted });
      s.loft(body, { capEnd: 'flat', minSegments: 10 });
      const hem = coatSkirt(c, c.cloth, ease + 0.002, long ? lerp(j.hipY, j.kneeY, skirted ? 1.25 : 0.95) : j.hipY - 0.1 * k, long ? 0.26 : 0.07);
      const closes = chestAt(long ? 0.45 : 0.32);
      const edge = c.col(d.cloth, 1.5);
      const dark = c.col(d.cloth, 0.6);
      if (skirted) shirtFront(c, body, { closes, open: 0.55, shirt: c.col('blouseWhite') });
      else shirtFront(c, body, { closes, open: 0.62, shirt: white, tie: trimCol, bow: d.bow, vest: long ? undefined : d.lower === d.cloth ? c.cloth : c.lower });
      lapels(c, body, edge, closes, skirted ? 0.55 : 0.62);
      s.patch(body, { from: j.hipY - 0.02 * k, to: closes, left: () => 0.01, right: () => 0.055, color: dark, lift: 0.005, small: true });
      s.patch(hem, { from: hem[hem.length - 1].at, to: j.hipY + 0.0 * k, left: (t) => 0.02 - (1 - t) * 0.1, right: (t) => 0.07 + (1 - t) * 0.1, color: dark, lift: 0.005 });
      buttons(c, body, [closes - 0.02 * k, closes - 0.11 * k, closes - 0.2 * k], dark, -0.06, 0.009);
      collar(c, white, { high: 0.006 });
      sleeves(c, c.cloth, { ease: (long ? 0.014 : 0.009) * k, cuff: white });
      break;
    }
    case 'waistcoat': {
      const shirt = trimCol;
      const body = trunk(c, shirt, 0.008 * k);
      const inside = tucked(body);
      s.loft(inside, { capEnd: 'flat', minSegments: 10 });
      const front = c.cloth;
      const closes = chestAt(0.42);
      const top = j.shoulderY + 0.018 * k;
      // Fronts, back and points of the waistcoat, laid over the shirt.
      for (const side of [-1, 1]) {
        const inner = (t: number) => side * (0.0 + 0.62 * smooth(0.45, 1, t));
        const outer = (t: number) => side * (1.72 - 0.75 * smooth(0.5, 1, t));
        s.patch(body, { from: j.hipY + 0.03 * k, to: top, left: side < 0 ? outer : inner, right: side < 0 ? inner : outer, color: front, lift: 0.009 });
      }
      s.patch(body, { from: j.hipY + 0.04 * k, to: top, left: (t) => 1.7 + 0.5 * smooth(0.5, 1, t), right: (t) => Math.PI * 2 - 1.7 - 0.5 * smooth(0.5, 1, t), color: c.col(d.cloth, 0.6), lift: 0.009 });
      buttons(c, body, (d.apron ? [0, 1] : [0, 1, 2, 3]).map((i) => closes - i * 0.052 * k), c.col('boot'), 0.03, 0.0072);
      s.patch(body, { from: j.waistY + 0.012 * k, to: j.waistY + 0.019 * k, left: () => -0.62, right: () => -0.04, color: c.col('brass'), lift: 0.011, rows: 1, small: true });
      collar(c, shirt);
      sleeves(c, shirt, { ease: 0.01 * k, to: 0.62, bare: c.skin });
      if (d.apron) apron(c, body, null);
      break;
    }
    case 'shirt':
    case 'jersey': {
      const jersey = d.top === 'jersey';
      const color = jersey ? c.cloth : trimCol;
      const body = trunk(c, color, (jersey ? 0.016 : 0.009) * k);
      s.loft(jersey ? body : tucked(body), { capEnd: 'flat', minSegments: 10 });
      if (!jersey) {
        // Braces and an open collar.
        for (const side of [-1, 1]) {
          s.patch(body, { from: j.waistY - 0.004 * k, to: j.shoulderY + 0.02 * k, left: () => side * 0.62 - 0.075, right: () => side * 0.62 + 0.075, color: c.col('leather'), lift: 0.005 });
          s.patch(body, { from: j.waistY - 0.004 * k, to: j.shoulderY + 0.02 * k, left: (t) => Math.PI + side * (0.62 * t) - 0.075, right: (t) => Math.PI + side * (0.62 * t) + 0.075, color: c.col('leather'), lift: 0.005 });
        }
        shirtFront(c, body, { closes: chestAt(0.85), open: 0.34, shirt: c.skin });
        s.patch(body, { from: j.waistY - 0.034 * k, to: j.waistY - 0.004 * k, left: () => -Math.PI, right: () => Math.PI, color: c.col('leather'), lift: 0.009, rows: 1 });
      }
      collar(c, jersey ? c.col(d.cloth, 0.8) : color, { high: jersey ? 0.004 : -0.004 });
      sleeves(c, color, { ease: 0.011 * k, to: jersey ? undefined : 0.6, bare: jersey ? undefined : c.skin });
      if (d.apron) apron(c, body, null);
      break;
    }
    case 'overalls': {
      const shirt = trimCol;
      const body = trunk(c, shirt, 0.009 * k);
      s.loft(tucked(body), { capEnd: 'flat', minSegments: 10 });
      s.patch(body, { from: j.hipY - 0.025 * k, to: j.waistY + 0.03 * k, left: () => -Math.PI, right: () => Math.PI, color: c.cloth, lift: 0.007 });
      s.patch(body, { from: j.waistY + 0.03 * k, to: chestAt(0.72), left: () => -0.8, right: () => 0.8, color: c.cloth, lift: 0.007 });
      for (const side of [-1, 1]) {
        s.patch(body, { from: chestAt(0.7), to: j.shoulderY + 0.022 * k, left: () => side * 0.68 - 0.1, right: () => side * 0.68 + 0.1, color: c.cloth, lift: 0.008 });
        s.patch(body, { from: j.waistY + 0.02 * k, to: j.shoulderY + 0.022 * k, left: (t) => Math.PI + side * 0.6 * t - 0.09, right: (t) => Math.PI + side * 0.6 * t + 0.09, color: c.cloth, lift: 0.008 });
      }
      s.patch(body, { from: chestAt(0.36), to: chestAt(0.56), left: () => -0.3, right: () => 0.3, color: c.col(d.cloth, 0.72), lift: 0.011, rows: 1 });
      collar(c, shirt);
      sleeves(c, shirt, { ease: 0.011 * k, to: 0.62, bare: c.skin });
      break;
    }
    case 'tunic': {
      const body = trunk(c, c.cloth, 0.013 * k, { boxy: 0.85 });
      s.loft(body, { capEnd: 'flat', minSegments: 10 });
      coatSkirt(c, c.cloth, 0.015 * k, j.hipY - 0.12 * k, 0.09);
      const metal = trimCol;
      const rows = [0.12, 0.34, 0.56, 0.78].map(chestAt);
      if (d.style === 'captain') for (const at of [-0.42, 0.42]) buttons(c, body, rows, metal, at, 0.01);
      else buttons(c, body, rows, metal, 0, 0.01);
      if (d.style === 'constable') {
        s.patch(body, { from: j.waistY - 0.035 * k, to: j.waistY + 0.008 * k, left: () => -Math.PI, right: () => Math.PI, color: c.col('boot'), lift: 0.007, rows: 1 });
        s.patch(body, { from: j.waistY - 0.034 * k, to: j.waistY + 0.007 * k, left: () => -0.16, right: () => 0.16, color: metal, lift: 0.011, rows: 1, small: true });
      }
      collar(c, c.cloth, { high: 0.004, wide: 1.06 });
      sleeves(c, c.cloth, { ease: 0.009 * k });
      break;
    }
    case 'blouse':
    case 'pinafore': {
      const pin = d.top === 'pinafore';
      const color = pin ? c.cloth : trimCol;
      const body = tucked(trunk(c, color, 0.009 * k, { corset: !pin, boxy: 0.96 }));
      s.loft(body, { capEnd: 'flat', minSegments: 10 });
      if (pin) {
        const white2 = c.col('pinafore');
        s.patch(body, { from: j.waistY - 0.01 * k, to: chestAt(0.84), left: () => -1.1, right: () => 1.1, color: white2, lift: 0.007 });
        s.patch(body, { from: j.waistY - 0.02 * k, to: j.waistY + 0.02 * k, left: () => -Math.PI, right: () => Math.PI, color: white2, lift: 0.01, rows: 1 });
        const hem = skirt![skirt!.length - 1].at;
        s.patch(skirt!, { from: lerp(hem, j.hipY, 0.14), to: j.waistY - 0.005 * k, left: () => -1.9, right: () => 1.9, color: white2, lift: 0.014 });
        for (const side of [-1, 1]) s.patch(body, { from: chestAt(0.8), to: j.shoulderY + 0.02 * k, left: () => side * 0.75 - 0.24, right: () => side * 0.75 + 0.24, color: white2, lift: 0.01 });
        collar(c, white2);
      } else {
        // Pouched front over a wide belt, high collar, a dark tie or a brooch.
        s.patch(body, { from: j.waistY - 0.02 * k, to: j.waistY + 0.028 * k, left: () => -Math.PI, right: () => Math.PI, color: c.col(d.cloth, 0.6), lift: 0.008, rows: 1 });
        if (d.hat === 'boater') s.patch(body, { from: chestAt(0.3), to: j.shoulderY + 0.05 * k, left: () => -0.11, right: () => 0.11, color: c.cloth, lift: 0.008, small: true });
        else buttons(c, body, [0.2, 0.36, 0.52, 0.68, 0.84].map(chestAt), c.col(d.trim, 0.55), 0, 0.005);
        collar(c, c.col(d.trim, 1.06), { high: 0.014, wide: 0.94 });
        if (d.apron) apron(c, body, skirt);
      }
      sleeves(c, color, { ease: 0.012 * k, full: pin ? 0.004 : 0.01, cuff: c.col(pin ? 'pinafore' : d.trim, 0.9) });
      break;
    }
    case 'costume': {
      const body = trunk(c, c.cloth, 0.013 * k, { corset: true, boxy: 0.95 });
      s.loft(body, { capEnd: 'flat', minSegments: 10 });
      const hem = coatSkirt(c, c.cloth, 0.016 * k, j.hipY - 0.13 * k, 0.16);
      const closes = chestAt(0.42);
      shirtFront(c, body, { closes, open: 0.52, shirt: trimCol });
      lapels(c, body, c.col(d.cloth, 1.55), closes, 0.52);
      s.patch(body, { from: j.hipY - 0.02 * k, to: closes, left: () => 0.01, right: () => 0.06, color: c.col(d.cloth, 0.45), lift: 0.005, small: true });
      s.patch(hem, { from: hem[hem.length - 1].at, to: j.hipY, left: () => 0.0, right: () => 0.06, color: c.col(d.cloth, 0.45), lift: 0.005, small: true });
      buttons(c, body, [0.3, 0.12, -0.1].map(chestAt), c.col('boot'), -0.05, 0.009);
      collar(c, trimCol, { high: 0.01, wide: 0.96 });
      sleeves(c, c.cloth, { ease: 0.008 * k, cuff: trimCol });
      break;
    }
  }
}

/** Head, face and hair. The skull is one loft from the throat to the crown, `z` towards the face. */
function head(c: Ctx): void {
  const { b, j, k, s, d } = c;
  const u = b.head * (0.5 + 0.5 * k);
  const child = d.face === 'child';
  const y = (v: number) => j.chinY + v * u;
  const w: Weights = [[BONE.head, 1]];
  const skin = c.skin;
  const female = d.face === 'woman';
  const jaw = female ? 0.9 : child ? 0.92 : 1;
  const ring = (v: number, rx: number, rf: number, rb: number, o = 0, wt: Weights = w): Ring => ({ at: y(v), o: o * u, rx: rx * u, rf: rf * u, rb: rb * u, color: skin, weights: wt, keep: true });
  const n = 0.05 * (female ? 0.9 : 1);
  s.loft([
    { ...ring(0, n * 1.06, n, n * 1.1, -0.006, mix(BONE.chest, BONE.head, 0.2)), at: j.shoulderY + 0.03 * k },
    ring(-0.012, n, n * 0.95, n * 1.05, -0.006, mix(BONE.chest, BONE.head, 0.8)),
    ring(0.004, 0.041 * jaw, 0.074, 0.052, 0.004),
    ring(0.022, 0.052 * jaw, 0.083, 0.062, 0.004),
    ring(0.05, 0.063 * (jaw * 0.6 + 0.4), 0.084, 0.076, 0.002),
    ring(0.086, 0.069, 0.083, 0.088, 0),
    ring(0.112, 0.071, 0.079, 0.094, 0),
    ring(0.13, 0.073, 0.084, 0.096, 0),
    ring(0.165, 0.072, 0.079, 0.095, -0.002),
    ring(0.2, 0.058, 0.058, 0.078, -0.006),
    ring(0.222, 0.032, 0.03, 0.045, -0.01),
  ], { capEnd: 'round', minSegments: 9 });
  const at = (x: number, v: number, z: number): [number, number, number] => [x * u, y(v), z * u];
  // Nose: a small ridge from the brow to the tip.
  const nz = child ? 0.8 : female ? 0.9 : 1.08;
  s.loft([
    { at: y(0.064), o: 0.079 * u, rx: 0.0125 * u * nz, rf: 0.02 * u * nz, rb: 0.012 * u, color: skin, weights: w, keep: true },
    { at: y(0.076), o: 0.079 * u, rx: 0.0125 * u * nz, rf: 0.026 * u * nz, rb: 0.012 * u, color: skin, weights: w, keep: true },
    { at: y(0.116), o: 0.076 * u, rx: 0.006 * u, rf: 0.009 * u, rb: 0.008 * u, color: skin, weights: w, keep: true },
  ], { capStart: 'round', capEnd: 'round', minSegments: 6 });
  const shadow: Rgb = [skin[0] * 0.55, skin[1] * 0.42, skin[2] * 0.38];
  const lip: Rgb = female ? [skin[0] * 0.75, skin[1] * 0.4, skin[2] * 0.4] : [skin[0] * 0.66, skin[1] * 0.43, skin[2] * 0.4];
  for (const x of [-0.029, 0.029]) {
    s.blob(at(x, 0.1105, 0.0705), [0.0135 * u, 0.0075 * u, 0.0065 * u], shadow, w, 3);
    s.blob(at(x, 0.1095, 0.0745), [0.0062 * u, 0.0055 * u, 0.0045 * u], rgb(0x1c1613), w, 3);
    s.blob(at(x * 1.02, 0.1255, 0.0785), [0.0165 * u, 0.0038 * u, 0.006 * u], c.hair, w, 2);
    s.blob([Math.sign(x) * 0.0725 * u, y(0.092), -0.006 * u], [0.0085 * u, 0.026 * u, 0.0155 * u], skin, w, 4);
  }
  s.blob(at(0, 0.0445, 0.0835), [0.019 * u, 0.0042 * u, 0.006 * u], lip, w, 2);

  // Hair: a cap over the back and sides of the skull; women's is rolled full round the head with a knot behind.
  const hair = c.hair;
  const h = (v: number, rx: number, rf: number, rb: number, o: number): Ring => ({ at: y(v), o: o * u, rx: rx * u, rf: rf * u, rb: rb * u, color: hair, weights: w, keep: true });
  if (female || d.style === 'schoolgirl') {
    s.loft([h(0.05, 0.05, 0.004, 0.07, -0.03), h(0.075, 0.08, 0.02, 0.095, -0.012), h(0.12, 0.09, 0.05, 0.105, -0.004), h(0.158, 0.088, 0.086, 0.106, 0), h(0.2, 0.072, 0.074, 0.09, -0.004), h(0.23, 0.036, 0.034, 0.05, -0.01)], { capStart: 'round', capEnd: 'round', minSegments: 9 });
    if (female) s.blob([0, y(0.088), -0.112 * u], [0.044 * u, 0.038 * u, 0.034 * u], hair, w, 4);
    else {
      // Plait or loose hair down the back, tied with a ribbon.
      const back = (y1: number, r1: number, z: number): Ring => ({ at: y1, o: z * u, rx: r1 * u, rf: r1 * 0.5 * u, rb: r1 * 0.6 * u, color: hair, weights: mix(BONE.head, BONE.chest, smooth(y(0.05), j.shoulderY, y1)), keep: true });
      s.loft([back(y(0.09), 0.05, -0.1), back(y(0.0), 0.045, -0.098), back(j.shoulderY - 0.06 * k, 0.022, -0.115)], { capEnd: 'round' });
      s.blob([0, y(0.07), -0.128 * u], [0.05 * u, 0.02 * u, 0.012 * u], c.col(d.trim), w, 3);
    }
  } else {
    s.loft([h(0.055, 0.045, 0.0, 0.066, -0.032), h(0.09, 0.074, 0.0, 0.08, -0.018), h(0.13, 0.078, 0.02, 0.09, -0.012), h(0.165, 0.0775, 0.076, 0.1, -0.002), h(0.205, 0.061, 0.06, 0.083, -0.006), h(0.23, 0.03, 0.03, 0.042, -0.012)], { capStart: 'round', capEnd: 'round', minSegments: 9 });
  }
  if (d.face === 'moustache' || d.face === 'walrus' || d.face === 'beard') {
    const big = d.face === 'moustache' ? 1 : 1.25;
    for (const x of [-1, 1]) s.blob(at(x * 0.0135 * big, 0.0545 - 0.002 * big, 0.0845), [0.018 * u * big, 0.0072 * u * big, 0.0085 * u], hair, w, 3);
  }
  if (d.face === 'beard') {
    const g = (v: number, rx: number, rf: number, rb: number, o: number): Ring => ({ at: y(v), o: o * u, rx: rx * u, rf: rf * u, rb: rb * u, color: hair, weights: w, keep: true });
    s.loft([g(-0.052, 0.022, 0.018, 0.016, 0.07), g(-0.024, 0.043, 0.034, 0.03, 0.058), g(0.006, 0.057, 0.045, 0.02, 0.046), g(0.034, 0.066, 0.05, 0.012, 0.036), g(0.07, 0.0745, 0.012, 0.012, 0.012)], { capStart: 'round', capEnd: 'open', minSegments: 8 });
  }
  hatOf(c);
}

/** How a hat sits on a head that was not built here: larger by `size`, moved up and ahead, m. */
export interface HatFit {
  size: number;
  up: number;
  ahead: number;
  /** Pushed back: lower behind than in front, radians. */
  tilt?: number;
  /** Skin just inside the brow, where the head's own hat went and took corners of the forehead along; heights and depths as for the hair. */
  skull?: { from: number; to: number; z: number; side: number; front: number };
  /** The hair under it, where the head's own hat was taken away: rings, m from the head joint, and the half widths to the side, to the front and behind. */
  hair?: readonly { y: number; z: number; side: number; front: number; back: number }[];
}

/** The hat of the dress on a head of this build. */
function hatOf(c: Ctx, { size, up, ahead, tilt = 0, skull, hair }: HatFit = { size: 1, up: 0, ahead: 0 }): void {
  const u = c.b.head * (0.5 + 0.5 * c.k) * size;
  const put = () => hat(c, u, (v) => c.j.chinY + up + v * u, [[BONE.head, 1]], ahead / u);
  if (!tilt) put();
  else {
    // Turned about the middle of its lower edge.
    const [y0, cos, sin] = [c.j.chinY + up + 0.16 * u, Math.cos(tilt), Math.sin(tilt)];
    c.s.bent(put, ([x, y, z]) => [x, y0 + (y - y0) * cos + (z - ahead) * sin, ahead + (z - ahead) * cos - (y - y0) * sin]);
  }
  if (!hair) return;
  const [, y, z] = c.j.rest.slice(BONE.head * 3);
  if (skull) c.s.loft([skull.from, skull.to].map((at): Ring => ({ at: y + at, o: z + skull.z, rx: skull.side, rf: skull.front, rb: 0.03, color: c.skin, weights: [[BONE.head, 1]], keep: true })), { minSegments: 12 });
  c.s.loft(hair.map((r): Ring => ({ at: y + r.y, o: z + r.z, rx: r.side, rf: r.front, rb: r.back, color: c.hair, weights: [[BONE.head, 1]], keep: true })), { capEnd: 'round', minSegments: 12 });
}

function hat(c: Ctx, u: number, y: (v: number) => number, w: Weights, ahead: number): void {
  const { s, d } = c;
  if (d.hat === 'none') return;
  const color = c.col(d.hatCloth);
  const band = d.hat === 'boater' || d.hat === 'wideStraw' || d.hat === 'girlStraw' ? c.col(d.style === 'lady' ? d.cloth : d.trim, 0.9) : c.col(d.hatCloth, 0.5);
  const tilt = ahead - 0.012;
  const ring = (v: number, r: number, o = 0, deep = 1.18, colr = color): Ring => ({ at: y(v), o: (o + tilt) * u, rx: r * u, rf: r * deep * u, rb: r * deep * u, color: colr, weights: w, keep: true });
  /** Brim: a thin disc with its edge `up` or down; `base` is where it meets the crown. */
  const brim = (base: number, inner: number, outer: number, up: number, colr = color, thick = 0.006, deep = 1.12) =>
    s.loft([ring(base - thick, inner * 0.98, 0, deep, colr), ring(base + up - thick, outer, 0, deep, colr), ring(base + up, outer * 1.005, 0, deep, colr), ring(base + thick * 0.5, inner, 0, deep, colr)], { capStart: 'flat', capEnd: 'flat', minSegments: 12 });
  const crown = (rs: Ring[], end: 'round' | 'flat') => s.loft(rs, { capEnd: end, minSegments: 10 });
  const ribbon = (v: number, r: number, high = 0.026, colr = band) => s.loft([ring(v, r, 0, 1.18, colr), ring(v + high, r * 0.99, 0, 1.18, colr)], { minSegments: 10 });
  const peak = (v: number, colr: Rgb, reach = 0.055) => {
    // A half-moon visor, dipping forward: a loft along z.
    const v1 = (z: number, half: number, drop: number): Ring => ({ at: (0.07 + ahead + z) * u, o: y(v - drop), rx: half * u, rf: 0.004 * u, rb: 0.004 * u, square: 0.7, color: colr, weights: w, keep: true });
    s.loft([v1(-0.012, 0.074, 0), v1(0.012, 0.07, 0.003), v1(reach * 0.65, 0.056, 0.011), v1(reach, 0.026, 0.018)], { axis: 'z', capStart: 'flat', capEnd: 'round', minSegments: 6 });
  };
  switch (d.hat) {
    case 'bowler':
      brim(0.162, 0.083, 0.126, 0.012);
      crown([ring(0.158, 0.085), ring(0.2, 0.084), ring(0.236, 0.074), ring(0.262, 0.052), ring(0.274, 0.024)], 'round');
      ribbon(0.166, 0.0865, 0.022);
      break;
    case 'homburg':
      brim(0.162, 0.083, 0.136, 0.01);
      crown([ring(0.158, 0.085), ring(0.22, 0.08), ring(0.262, 0.07), ring(0.27, 0.058), ring(0.258, 0.03)], 'round');
      ribbon(0.166, 0.0865, 0.028);
      break;
    // Soft felt as in the photograph of Searle's bus (H-124): brim turned down in front and curled up behind, crown creased along the top and pinched at the front.
    case 'softFelt':
      s.bent(
        () => {
          brim(0.162, 0.083, 0.138, 0.004);
          crown([ring(0.158, 0.085), ring(0.215, 0.084), ring(0.268, 0.077), ring(0.292, 0.06), ring(0.296, 0.03)], 'round');
          ribbon(0.166, 0.0865, 0.026);
        },
        ([px, py, pz]) => {
          const [x, z, up] = [px / u, pz / u - tilt, (py - y(0.162)) / u];
          const out = smooth(0.09, 0.16, Math.hypot(x, z / 1.15));
          const high = smooth(0.03, 0.11, up);
          const front = smooth(0, 0.09, z);
          const crease = high * 0.026 * Math.max(0, 1 - Math.abs(x) / 0.034);
          return [px * (1 - 0.34 * high * front), py + u * (out * (z > 0 ? -0.036 * (z / 0.15) : 0.022 * (-z / 0.15)) - crease - 0.02 * high * smooth(0.02, -0.09, z)), pz];
        }
      );
      break;
    case 'slouch':
      brim(0.16, 0.083, 0.17, -0.012);
      crown([ring(0.156, 0.086), ring(0.215, 0.082), ring(0.262, 0.068), ring(0.272, 0.05), ring(0.258, 0.026)], 'round');
      ribbon(0.164, 0.088, 0.022);
      break;
    case 'boater':
      brim(0.166, 0.083, 0.144, 0);
      crown([ring(0.162, 0.085), ring(0.232, 0.084)], 'flat');
      ribbon(0.17, 0.0865, 0.034);
      break;
    case 'girlStraw':
      brim(0.166, 0.083, 0.152, 0.022);
      crown([ring(0.162, 0.086), ring(0.205, 0.083), ring(0.228, 0.066), ring(0.236, 0.03)], 'round');
      ribbon(0.17, 0.088, 0.022);
      break;
    case 'flatCap':
      s.loft([ring(0.14, 0.078, 0.004), ring(0.154, 0.083, 0.004), ring(0.176, 0.101, 0.008), ring(0.2, 0.102, 0.012), ring(0.224, 0.08, 0.008), ring(0.236, 0.034, 0)], { capStart: 'flat', capEnd: 'round', minSegments: 10 });
      peak(0.162, c.col(d.hatCloth, 0.8), 0.052);
      break;
    case 'schoolCap':
      s.loft([ring(0.146, 0.08), ring(0.176, 0.083), ring(0.21, 0.07), ring(0.232, 0.03)], { capStart: 'flat', capEnd: 'round', minSegments: 10 });
      peak(0.154, color, 0.04);
      break;
    case 'peakedCap':
      ribbon(0.144, 0.0835, 0.03, c.col('soot'));
      s.loft([ring(0.172, 0.084), ring(0.196, 0.106), ring(0.214, 0.108), ring(0.224, 0.08), ring(0.228, 0.03)], { capEnd: 'round', minSegments: 11 });
      s.loft([ring(0.15, 0.0845, 0, 1.18, c.col('brass')), ring(0.156, 0.0845, 0, 1.18, c.col('brass'))], { minSegments: 10 });
      peak(0.15, c.col('boot'), 0.05);
      break;
    case 'helmet':
      brim(0.148, 0.084, 0.108, -0.01, color, 0.006, 1.24);
      crown([ring(0.144, 0.088), ring(0.19, 0.087), ring(0.24, 0.075), ring(0.278, 0.052), ring(0.294, 0.022)], 'round');
      ribbon(0.153, 0.0895, 0.02, c.col('boot'));
      s.blob([0, y(0.298), tilt * u], [0.012 * u, 0.011 * u, 0.012 * u], c.col('brass'), w, 3);
      s.blob([0, y(0.202), (0.097 + ahead) * u], [0.02 * u, 0.025 * u, 0.006 * u], c.col('brass'), w, 3);
      break;
    case 'wideStraw':
      brim(0.186, 0.092, 0.205, -0.004);
      crown([ring(0.182, 0.096), ring(0.224, 0.09), ring(0.244, 0.074), ring(0.25, 0.03)], 'round');
      ribbon(0.19, 0.0985, 0.026);
      for (const [x, z, r] of [[0.086, 0.052, 0.03], [0.1, 0.012, 0.026], [0.064, 0.09, 0.024]]) s.blob([x * u, y(0.208), z * u], [r * u, r * 0.8 * u, r * u], c.col(x > 0.09 ? 'flowerPale' : 'flower'), w, 3);
      break;
    case 'wideFelt':
      brim(0.186, 0.092, 0.182, 0.022);
      crown([ring(0.182, 0.096), ring(0.236, 0.094), ring(0.262, 0.074), ring(0.268, 0.03)], 'round');
      ribbon(0.19, 0.0985, 0.03, c.col(d.trim, 0.85));
      // A plume laid back along the crown.
      s.loft([{ at: -0.13 * u, x: -0.075 * u, o: y(0.27), rx: 0.012 * u, rf: 0.02 * u, rb: 0.012 * u, color: c.col(d.trim), weights: w }, { at: -0.05 * u, x: -0.094 * u, o: y(0.265), rx: 0.016 * u, rf: 0.032 * u, rb: 0.022 * u, color: c.col(d.trim), weights: w }, { at: 0.05 * u, x: -0.09 * u, o: y(0.226), rx: 0.01 * u, rf: 0.016 * u, rb: 0.014 * u, color: c.col(d.trim), weights: w }], { axis: 'z', capStart: 'round', capEnd: 'round' });
      break;
    case 'toque':
      s.loft([ring(0.172, 0.094), ring(0.196, 0.112), ring(0.236, 0.112), ring(0.262, 0.088), ring(0.27, 0.036)], { capStart: 'flat', capEnd: 'round', minSegments: 11 });
      ribbon(0.18, 0.1145, 0.024, c.col(d.trim, 0.8));
      s.blob([0.09 * u, y(0.222), 0.07 * u], [0.032 * u, 0.03 * u, 0.03 * u], c.col('flower'), w, 3);
      break;
  }
}

function prop(c: Ctx): void {
  const { s, d, j, k } = c;
  if (d.prop === 'none') return;
  const right = d.prop === 'cane' || d.prop === 'spanner' || d.prop === 'spyglass' ? 1 : 0;
  const x = sideOf(right as 0 | 1) * j.shoulderX;
  const w: Weights = [[BONE.hand[right], 1]];
  const grip = j.wristY - 0.1 * k;
  const rod = (rows: [number, number][], color: Rgb, o = 0.012 * k) => s.loft(rows.map(([y, r]) => ({ at: y, x, o, rx: r * k, rf: r * k, rb: r * k, color, weights: w, keep: true })), { capStart: 'round', capEnd: 'round', minSegments: 5 });
  const box = (yTop: number, yBottom: number, hx: number, hz: number, color: Rgb, dx = 0, dz = 0, wt: Weights = w, square = 0.45) =>
    s.loft([{ at: yTop, x: x + dx, o: dz, rx: hx * 0.92 * k, rf: hz * 0.88 * k, rb: hz * 0.88 * k, square, color, weights: wt, keep: true }, { at: yBottom, x: x + dx, o: dz, rx: hx * k, rf: hz * k, rb: hz * k, square, color, weights: wt, keep: true }], { capStart: 'flat', capEnd: 'flat', minSegments: 8 });
  switch (d.prop) {
    case 'cane':
      // Held a hand's length above the ground while the arm hangs; motion.ts keeps it upright.
      rod([[grip + 0.03 * k, 0.012], [grip, 0.013], [grip - 0.05 * k, 0.0095], [0.05 * k, 0.0075]], c.col('leather'));
      break;
    case 'handbag':
      rod([[grip + 0.005 * k, 0.006], [grip - 0.045 * k, 0.006]], c.col('leather'));
      box(grip - 0.04 * k, grip - 0.17 * k, 0.03, 0.082, c.col('leather'));
      break;
    case 'basket':
      rod([[grip + 0.005 * k, 0.008], [grip - 0.06 * k, 0.008]], c.col('straw', 0.6), 0.1 * k);
      rod([[grip + 0.005 * k, 0.008], [grip - 0.06 * k, 0.008]], c.col('straw', 0.6), -0.08 * k);
      s.loft([{ at: grip + 0.008 * k, x, o: 0.01 * k, rx: 0.01 * k, rf: 0.1 * k, rb: 0.1 * k, color: c.col('straw', 0.6), weights: w, keep: true }, { at: grip - 0.008 * k, x, o: 0.01 * k, rx: 0.01 * k, rf: 0.1 * k, rb: 0.1 * k, color: c.col('straw', 0.6), weights: w, keep: true }], { capStart: 'flat', capEnd: 'flat' });
      box(grip - 0.05 * k, grip - 0.16 * k, 0.085, 0.145, c.col('straw', 0.75), sideOf(right as 0 | 1) * 0.055 * k, 0.01 * k, w, 0.75);
      box(grip - 0.035 * k, grip - 0.055 * k, 0.07, 0.125, c.col('apron'), sideOf(right as 0 | 1) * 0.055 * k, 0.01 * k, w, 0.8);
      break;
    case 'papers':
    case 'satchel': {
      // Slung at the hip on a strap across the chest.
      const hipW: Weights = [[BONE.pelvis, 1]];
      const bag = c.col(d.prop === 'papers' ? 'apron' : 'leather', d.prop === 'papers' ? 0.7 : 1);
      const dx = -x + sideOf(0) * (c.b.hip + 0.045 * k);
      box(j.hipY + 0.05 * k, j.hipY - 0.13 * k, 0.04, 0.115, bag, dx, -0.01 * k, hipW);
      if (d.prop === 'papers') box(j.hipY + 0.095 * k, j.hipY + 0.04 * k, 0.028, 0.1, c.col('paper'), dx, -0.01 * k, hipW);
      const body = trunk(c, bag, 0.024 * k);
      s.patch(body, { from: j.hipY + 0.05 * k, to: j.shoulderY + 0.03 * k, left: (t) => -1.35 + t * 1.75, right: (t) => -1.12 + t * 1.98, color: bag, lift: 0.004 });
      s.patch(body, { from: j.hipY + 0.05 * k, to: j.shoulderY + 0.03 * k, left: (t) => Math.PI + 1.12 - t * 1.98, right: (t) => Math.PI + 1.35 - t * 1.75, color: bag, lift: 0.004 });
      break;
    }
    case 'spanner':
      rod([[grip + 0.07 * k, 0.018], [grip + 0.045 * k, 0.009], [grip - 0.07 * k, 0.009], [grip - 0.1 * k, 0.018]], c.col('steel'));
      break;
    case 'reins':
    case 'reinsInLeft': {
      // The loose ends come out under the left fist (the rest runs to the horse: cartDriver.ts), shorter over a seated man's lap.
      const lx = sideOf(1) * j.shoulderX - 0.006 * k;
      const lw: Weights = [[BONE.hand[1], 1]];
      const strap = (z: number, y: number): Ring => ({ at: z * k, x: lx, o: j.wristY - y * k, rx: 0.004 * k, rf: 0.012 * k, rb: 0.012 * k, color: c.col('leather', 0.7), weights: lw, keep: true });
      const loose = c.sits ? [strap(-0.085, 0.068)] : [strap(-0.13, 0.055), strap(-0.2, 0.03)];
      s.loft([strap(0.05, 0.072), strap(-0.05, 0.072), ...loose], { axis: 'z', capStart: 'flat', capEnd: 'flat' });
      break;
    }
    case 'spyglass':
      rod([[grip + 0.09 * k, 0.014], [grip - 0.02 * k, 0.016], [grip - 0.13 * k, 0.021]], c.col('brass'));
      break;
  }
}

function contextOf(d: Dress, errorM: number, hiddenM: number, sits: boolean): Ctx {
  const b = BUILDS[d.build];
  const col = (id: ClothId, shade = 1) => {
    const key = `${id}|${shade}`;
    let v = colours.get(key);
    if (!v) colours.set(key, (v = rgb(CLOTH[id], shade)));
    return v;
  };
  return {
    s: new ShapeBuilder(errorM, hiddenM), b, j: jointsOf(b), d, k: b.height / 1.73,
    skin: rgb(d.skin), hair: rgb(d.hair), col, cloth: col(d.cloth), lower: col(d.lower), sits,
  };
}

/** The whole person at one level of detail, cut for standing and walking or, with `sits`, for a seat. */
export function buildFigure(d: Dress, errorM: number, hiddenM: number, sits = false): FigureMesh {
  const c = contextOf(d, errorM, hiddenM, sits);
  dress(c);
  head(c);
  prop(c);
  return c.s.build();
}

/** What is built on a figure that comes from models (generatedBody.ts), beside what the person carries. */
export interface BuiltOn {
  /** The hat of the dress, on a head that was made with another. */
  hat?: HatFit | null;
  /** A throat inside the collar: where the head of one model sits on the body of another, neither has the skin between them. */
  neck?: boolean;
  /** The bow tie of the dress, with its middle here. */
  throat?: readonly [number, number, number];
}
export function buildProp(d: Dress, errorM: number, hiddenM: number, on: BuiltOn = {}): FigureMesh {
  const c = contextOf(d, errorM, hiddenM, false);
  prop(c);
  if (on.hat) hatOf(c, on.hat);
  if (on.neck) neck(c);
  if (on.throat && d.bow) bowTie(c, on.throat);
  return c.s.build();
}

function neck({ s, b, j, k, skin }: Ctx): void {
  const u = b.head * (0.5 + 0.5 * k);
  const ring = (at: number, o: number, r: number, share: number): Ring => ({ at, o: o * u, rx: r * u, rf: r * u, rb: r * 1.05 * u, color: skin, weights: mix(BONE.chest, BONE.head, share), keep: true });
  s.loft([ring(j.shoulderY - 0.01 * k, 0.03, 0.04, 0.2), ring(j.chinY - 0.03 * u, 0.012, 0.05, 0.6), ring(j.chinY + 0.005 * u, -0.012, 0.062, 0.9), ring(j.chinY + 0.04 * u, -0.022, 0.062, 1)], { minSegments: 9 });
}

const colours = new Map<string, Rgb>();
