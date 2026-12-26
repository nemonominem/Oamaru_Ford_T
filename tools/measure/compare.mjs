// Every size of register.json, and of the buildings' records in townBuildings.ts, beside the game's own (C-203).
// Right: within twice its margin, and never held closer than 1 %.
import { readFileSync } from 'node:fs';
import { GAME } from './game.mjs';

export const REGISTER = JSON.parse(readFileSync(new URL('./register.json', import.meta.url), 'utf8'));
/** How much an error counts by how near the player gets to the thing. */
const NEAR = { always: 3, often: 2 };

function judge(thing, size, game, wholeM) {
  const gap = Math.abs(game - size.real);
  const off = gap / wholeM;
  const wrong = gap > Math.max(size.margin * 2, size.place ? 0 : size.real * 0.01) + 1e-9;
  // What is meant to differ comes last.
  const rank = wrong ? off * (thing.licence ? 0.01 : 1) * (NEAR[thing.near] ?? 1) : 0;
  return { id: thing.id, name: thing.name, licence: thing.licence, owner: thing.owner, ...size, game, off, wrong, rank };
}

/** The things of the register. */
export async function compare() {
  const rows = [];
  for (const thing of REGISTER) {
    if (!thing.sizes) continue;
    const read = await GAME[thing.id]();
    for (const size of thing.sizes) {
      if (!Number.isFinite(read[size.game])) throw new Error(`${thing.name}: the game gives no "${size.game}"`);
      // A place counted from the middle of a car has no size of its own: its error is a share of the wheelbase.
      rows.push(judge(thing, size, read[size.game], size.place ? read.wheelbase : size.real));
    }
  }
  return rows;
}

/** The buildings with a `record`. The street fronts have their own thread and their own test. */
export async function compareBuildings() {
  const { TOWN_BUILDINGS, FLOOR_H } = await import('../../src/sim/townBuildings.ts');
  const rows = [];
  for (const b of TOWN_BUILDINGS) {
    const r = b.record;
    const thing = { id: 'buildings', name: b.title, near: 'always', owner: 'street fronts' };
    const add = (what, real, game, margin) => real !== undefined && rows.push(judge(thing, { what, real, margin }, game, real));
    if (!r) continue;
    add('front, width', r.frontM, b.w, 0.5);
    add('depth', r.depthM, b.d, 0.5);
    add('storeys', r.storeys, b.floors, 0);
    add('walls, height', r.wallM, b.floors * FLOOR_H, 0.3);
  }
  return rows;
}

/** The whole register with the game's values, one object a thing, for readers outside the repository (the project's dashboard). */
export async function registerAsRead() {
  const sizes = [...(await compare()), ...(await compareBuildings())];
  const read = (of) => sizes.filter(of).map((r) => ({ what: r.what, real: r.real, game: +r.game.toFixed(3), off_percent: Math.round(r.off * 100), sure: r.margin, unit: r.unit ?? (r.what === 'storeys' ? '' : 'm'), right: !r.wrong }));
  const things = REGISTER.map((t) => {
    const own = read((r) => r.id === t.id);
    const off = own.some((r) => !r.right);
    const state = t.basis === 'none' ? 'no reference' : off && t.licence ? 'meant to differ' : off ? 'off' : t.accepted ? 'accepted' : 'right';
    return { id: t.id, name: t.name, kind: t.kind, basis: t.basis, refs: [...new Set(t.source.match(/\b(?:REF|H)-\d+/g) ?? [])], state, source: t.source, note: t.note ?? t.licence, accepted: t.accepted, sizes: own };
  });
  const buildings = [...new Set(sizes.filter((r) => r.id === 'buildings').map((r) => r.name))].map((name) => {
    const own = read((r) => r.id === 'buildings' && r.name === name);
    return { id: `building: ${name}`, name, kind: 'building', basis: 'written', refs: ['H-126'], state: own.every((r) => r.right) ? 'right' : 'off', source: 'src/sim/townBuildings.ts, record', sizes: own };
  });
  return { objects: [...things, ...buildings] };
}
