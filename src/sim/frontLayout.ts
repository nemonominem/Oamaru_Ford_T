// Where every part of a store's front lies, in metres (C-196): plain data, no three.js. A measured front (frontMeasures.ts) is scaled to
// the building's width as a whole, height and width alike; a front that is gone is put together from its pattern (frontPattern.ts).
// openings.ts takes the doors and windows from here, render/rowStores.ts the stone: neither has a measure of its own.
import { patternCells } from './frontPattern';
import { MEASURED, MEASURED_BACKS, type Box, type FrontPart, type MeasuredFront, type OpeningPart } from './frontMeasures';
import { KINDS, type WallName } from './openings';
import { mitreAt, planWall, type PlanWall } from './planShape';
import { FLOOR_H, type BuildingSpec } from './townBuildings';

/** Between the panes of a pierced front and the solid wall behind them, m. */
export const PANE_AIR_M = 0.08;

/** One part, its box in metres: from the middle of the front, up from the floor. */
export interface Placed<P extends FrontPart = FrontPart> {
  name: string;
  part: P;
  box: Box;
  /** Metres of one share of the measure. */
  unit: number;
  /** The metres of any place of the measure. */
  at(u: number, v: number): [x: number, y: number];
  bay: number;
  /** How far before the wall its plane lies, m: the depth of the portico, or none. */
  fore: number;
  /** At a slanted corner: how far a moulding runs past its left and right end for each metre it stands out (planShape.ts). */
  mitre?: readonly [left: number, right: number];
}
/** Another upright plane of the building with parts of its own: a wall round the corner, or a side of its tower. */
export interface FrontFace {
  name: string;
  parts: readonly Placed[];
  /** The axis it is turned round, in the building's frame without its portico, quarter turns against the clock seen from above, and how far the plane lies from the axis, m. */
  axis: readonly [x: number, z: number];
  turn: number;
  half: number;
  voids: FrontLayout['voids'];
}
export interface FrontLayout {
  measured: boolean;
  /** Height of each floor and, last, of the top of the wall, m. */
  levels: readonly number[];
  parts: readonly Placed[];
  /** Metres of one share of the measure, and where its place 0 lies. */
  unit: number;
  zero: number;
  /** Depth of the portico before the wall, m, and whether the wall's mouldings go round the building. */
  fore: number;
  /** How far the measured plane stands before the building's front line, m. */
  before: number;
  free: boolean;
  bands?: { to: number; ends: number; every?: number; plinth?: number };
  /** How deep the openings lie behind the wall's face, m, and the holes cut for them (frontMeasures.ts). */
  reveal: number;
  voids: readonly { box: Box; arch?: readonly [x0: number, x1: number, top: number] }[];
  faces: readonly FrontFace[];
  /** The walls of a building that is no rectangle, the front first; each other one that has parts is one of the `faces`. */
  plan?: readonly PlanWall[];
  /** The body of the tower, m: middle and half width, foot and top. */
  tower?: { x: number; z: number; half: number; foot: number; top: number };
  /** The gabled roof behind a pediment, m: ends and ridge line along the front, eaves and ridge, and from where to where it goes back, before the wall. */
  nave?: { x0: number; x1: number; eaves: number; ridge: number; front: number; deep: number };
}

/** Of a front that is gone: the wall over the top windows, cornice, parapet. */
const PLAIN = { frieze: 0.62, cornice: 0.2, parapet: 0.95, coping: 0.12 };

function fromPattern(b: BuildingSpec): MeasuredFront {
  const { bays, gable } = b.row!.front;
  const s = 1 / b.w;
  const top = b.floors * FLOOR_H + (gable ? 0.1 : PLAIN.frieze - 0.35);
  const parts: Record<string, FrontPart> = {};
  for (let storey = 0; storey < b.floors; storey++) {
    patternCells(bays!, b.w, storey).forEach((c, i) => {
      const k = KINDS[c.kind];
      const w = Math.min(k.w, c.span - 0.32);
      const foot = storey * FLOOR_H;
      parts[`opening ${storey}.${i}`] = { is: 'opening', kind: c.kind, storey, rise: k.round ? (w / 2) * s : undefined, box: [(c.mid - w / 2) * s + 0.5, (foot + k.y0) * s, (c.mid + w / 2) * s + 0.5, (foot + k.y1) * s] };
    });
    if (storey) parts[`string course ${storey}`] = { is: 'course', box: [0, (storey * FLOOR_H - 0.12) * s, 1, (storey * FLOOR_H + 0.12) * s], out: 0.1 };
  }
  if (!gable) {
    const [c, p] = [top + PLAIN.cornice, top + PLAIN.cornice + PLAIN.parapet];
    parts.cornice = { is: 'cornice', box: [0, top * s, 1, c * s], out: 0.16 };
    parts.parapet = { is: 'block', box: [0, c * s, 1, (p - PLAIN.coping) * s] };
    parts.coping = { is: 'block', box: [0, (p - PLAIN.coping) * s, 1, p * s], out: 0.07 };
    parts.letters = { is: 'letters', style: 'painted', text: `${b.title.toUpperCase()}`, box: [0.08, (c + 0.16) * s, 0.92, (p - PLAIN.coping - 0.14) * s] };
  } else parts.letters = { is: 'letters', style: 'painted', text: `${b.title.toUpperCase()}`, box: [0.2, (top - 0.62) * s, 0.8, (top - 0.14) * s] };
  return { record: '', levels: [...Array.from({ length: b.floors }, (_, i) => i * FLOOR_H * s), top * s], parts };
}

function place(front: Pick<MeasuredFront, 'parts' | 'bay' | 'wall' | 'portico'>, w: number): Placed[] {
  // A bay of the Loan and Mercantile's store is 16 m wide.
  const bays = front.bay ? Math.max(1, Math.round(w / 16)) : 1;
  const [from, to] = front.wall ?? [0, 1];
  const unit = w / bays / (to - from);
  const planes = [{ by: 0, parts: front.parts }, ...(front.portico ? [front.portico, ...(front.portico.over ? [front.portico.over] : [])] : [])];
  const all = planes.flatMap(({ by, parts }) => Object.entries(parts).map(([n, p]) => [n, p, by * unit] as const));
  return Array.from({ length: bays }, (_, bay) => all.filter(([, p]) => p.is !== 'letters' || p.only === undefined || p.only === bay).map(([name, part, fore]): Placed => {
    const at = (u: number, v: number): [number, number] => [(bay * (to - from) + u - from) * unit - w / 2, v * unit];
    const box: Box = part.is === 'outline'
      ? [...at(part.points[0][0], part.foot), ...at(part.points[part.points.length - 1][0], Math.max(...part.points.map((p) => p[1])))]
      : part.is === 'plate'
        ? [...at(Math.min(...part.points.map((p) => p[0])), Math.min(...part.points.map((p) => p[1]))), ...at(Math.max(...part.points.map((p) => p[0])), Math.max(...part.points.map((p) => p[1])))]
        : [...at(part.box[0], part.box[1]), ...at(part.box[2], part.box[3])];
    return { name, part, box, unit, at, bay, fore };
  })).flat();
}

/** Holes for the panes that lie in the wall; those in a part that stands forward need none. */
const holes = (parts: readonly Placed[]): FrontLayout['voids'] => parts.filter(isOpening).filter(({ part }) => part.fore === undefined).map(({ part, box: [x0, y0, x1, y1], unit }) => {
  const rise = (part.rise ?? 0) * unit;
  // Two lights with a column between share one recess below their arches.
  const shift = x0 - part.box[0] * unit;
  const [a, b] = part.recess ? part.recess.map((u) => u * unit + shift) : [x0, x1];
  return { box: [a, y0, b, y1 - rise] as Box, arch: rise ? ([x0, x1, y1] as const) : undefined };
});

/** Parts of another plane, whose place `zero` lies at 0. */
const placeFace = (parts: Readonly<Record<string, FrontPart>>, unit: number, zero: number, shift: number): Placed[] => place({ parts, wall: [zero, zero + 1] }, unit).map((p) => {
  const move = ([a, b, c, d]: Box): Box => [a + unit / 2 + shift, b, c + unit / 2 + shift, d];
  return { ...p, box: move(p.box), at: (u, v) => { const [x, y] = p.at(u, v); return [x + unit / 2 + shift, y]; } };
});
/** Further planes of a building `w` wide and `d` deep. */
function facesOf(front: MeasuredFront, unit: number, zero: number, w: number, d: number): Pick<FrontLayout, 'faces' | 'tower' | 'plan'> {
  const faces: FrontFace[] = [];
  if (front.plan) {
    const spot = ([u, back]: readonly [number, number]) => [u * unit + zero, d / 2 - back * unit] as const;
    const ends = [[0, 0], [1, 0], ...front.plan.map((p) => p.to)] as const;
    const plan = ends.slice(1).map((to, i) => planWall(i ? front.plan![i - 1].wall : 'front', spot(ends[i]), spot(to)));
    front.plan.forEach(({ wall, parts: table }, i) => {
      if (!table) return;
      const { from, to, length, yaw } = plan[i + 1];
      const parts = placeFace(table, unit, 0, -length / 2);
      faces.push({ name: wall, parts, axis: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], turn: yaw / (Math.PI / 2), half: 0, voids: holes(parts) });
    });
    return { faces, plan };
  }
  for (const [name, hand] of [['left', 1], ['right', -1]] as const) {
    const table = front.sides?.[name];
    if (!table) continue;
    // The front's wall lies as far behind its outermost plane as the side's does.
    const parts = placeFace(table, unit, 0, hand * (d / 2 + (front.before ?? 0) * unit));
    faces.push({ name, parts, axis: [0, 0], turn: -hand, half: w / 2, voids: holes(parts) });
  }
  if (!front.tower) return { faces };
  const { mid, half, front: out, foot, top, core, parts } = front.tower;
  const tower = { x: mid * unit + zero, z: d / 2 + out - half * unit, half: half * unit - core, foot: foot * unit, top: top * unit };
  for (const turn of [0, 1, 2, 3]) faces.push({ name: `tower ${turn}`, parts: placeFace(parts, unit, 0, 0), axis: [tower.x, tower.z], turn, half: half * unit, voids: [] });
  return { faces, tower };
}

/** Mouldings of the same name on two walls that meet run on round the corner between them. */
function mitreCorners(plan: readonly PlanWall[], on: readonly (readonly Placed[])[]): void {
  const reaches = (p: Placed, i: number, side: 0 | 1): number => {
    const next = (i + (side ? 1 : plan.length - 1)) % plan.length;
    // Where the front's own frame begins: the front is placed by the building's middle, every other wall by its own.
    const edge = i === 0 ? plan[0][side ? 'to' : 'from'][0] : ((side ? 1 : -1) * plan[i].length) / 2;
    return Math.abs(p.box[side ? 2 : 0] - edge) < 0.02 && on[next].some((q) => q.name === p.name) ? mitreAt(plan[i], plan[next]) : 1;
  };
  on.forEach((parts, i) => parts.forEach((p) => {
    if (p.part.is === 'moulding' && p.part.turned) p.mitre = [reaches(p, i, 0), reaches(p, i, 1)];
  }));
}

const isOpening = (p: Placed): p is Placed<OpeningPart> => p.part.is === 'opening';
const cache = new WeakMap<BuildingSpec, FrontLayout>();
export function frontLayout(b: BuildingSpec): FrontLayout {
  let out = cache.get(b);
  if (!out) {
    const measured = b.row!.front.bays ? undefined : MEASURED[b.row!.id];
    if (!measured && !b.row!.front.bays) throw new Error(`${b.row!.id}: neither measured nor a pattern`);
    const front = measured ?? fromPattern(b);
    const parts = place(front, b.w);
    const { unit } = parts[0];
    const zero = -(front.wall?.[0] ?? 0) * unit - b.w / 2;
    const x = (u: number) => u * unit + zero;
    // Holes as the table gives them, else the openings' own outlines in every bay.
    const cut = front.voids
      ? Object.values(front.voids).map(({ box: [u0, v0, u1, v1], arch }) => ({ box: [x(u0), v0 * unit, x(u1), v1 * unit] as Box, arch: arch && ([x(arch[0]), x(arch[1]), arch[2] * unit] as const) }))
      : holes(parts);
    const voids = front.reveal ? cut : [];
    const round = facesOf(front, unit, zero, b.w, b.d - (front.portico?.by ?? 0) * unit);
    if (round.plan) mitreCorners(round.plan, [parts, ...round.plan.slice(1).map((p) => round.faces.find((f) => f.name === p.name)?.parts ?? [])]);
    out = { ...round, unit, zero, fore: (front.portico?.by ?? 0) * unit, before: (front.before ?? 0) * unit, free: front.free ?? false, nave: front.nave && { ...front.nave, x0: x(front.nave.from), x1: x(front.nave.to), eaves: front.nave.eaves * unit, ridge: front.nave.ridge * unit }, reveal: (front.reveal ?? 0) * unit, voids, measured: !!measured, levels: front.levels.map((v) => v * unit), parts, bands: front.bands && { to: front.bands.to * unit, ends: (front.bands.ends ?? 0) * unit, every: front.bands.every && front.bands.every * unit, plinth: front.bands.plinth && front.bands.plinth * unit } };
    cache.set(b, out);
  }
  return out;
}

/** Doors and windows of the front, or of a back wall that is known. */
export function frontOpenings(b: BuildingSpec, wall: WallName): Placed<OpeningPart>[] | undefined {
  if (wall === 'front') return frontLayout(b).parts.filter(isOpening);
  if (wall !== 'back' || frontLayout(b).plan) return frontLayout(b).faces.find((f) => f.name === wall)?.parts.filter(isOpening);
  const back = b.row!.through ? MEASURED_BACKS[b.row!.id] : undefined;
  return back && place(back, b.w).filter(isOpening);
}

/** Foot of a floor above the ground floor's, and the height from it to the next. */
export function storeyOf(b: BuildingSpec, storey: number): { foot: number; high: number } {
  if (!b.row) return { foot: storey * FLOOR_H, high: FLOOR_H };
  const { levels } = frontLayout(b);
  return { foot: levels[storey], high: levels[storey + 1] - levels[storey] };
}
