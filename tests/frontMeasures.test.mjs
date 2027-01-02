// C-196: every front of Harbour Street and Tyne Street that has a picture keeps the proportions measured on it. The records are
// tools/measure/*.json; what is compared is what the game builds: the openings as laid out, and the stone as drawn.
import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';

const { MEASURED, MEASURED_BACKS } = await import('../src/sim/frontMeasures.ts');
const { frontLayout } = await import('../src/sim/frontLayout.ts');
const { TOWN_BUILDINGS } = await import('../src/sim/townBuildings.ts');
const { planOpenings } = await import('../src/sim/openings.ts');
const { Parts, drawPart } = await import('../src/sim/render/frontParts.ts');
const { storeLetters } = await import('../src/sim/render/rowStores.ts');
const { setStretch } = await import('../src/sim/render/storeLetters.ts');
const { ridgeHeight } = await import('../src/sim/townRoofs.ts');

const record = (id) => JSON.parse(readFileSync(new URL(`../tools/measure/${id}.json`, import.meta.url)));
const rows = TOWN_BUILDINGS.map((b, i) => ({ b, i })).filter(({ b }) => b.row);
const fronts = rows.filter(({ b }) => MEASURED[b.row.id]);
/** Shares of the main width. */
const ALLOWED = 0.02;
/** Feet, caps and copings reach past the body that was measured, m. */
const LIP = 0.17;
const near = (a, b, what, more = 0) => assert.ok(Math.abs(a - b) <= ALLOWED + more, `${what}: ${a.toFixed(3)} built, ${b} measured`);

test('C-196: every front that stands or is seen on a picture is measured', () => {
  assert.deepEqual(Object.keys(MEASURED).filter((id) => !fronts.some(({ b }) => b.row.id === id)), [], 'a table without a building');
  for (const { b } of rows) {
    if (b.row.front.basis === 'guess') continue;
    assert.ok(MEASURED[b.row.id], `${b.row.id} has a picture and no measure`);
  }
  for (const m of [...Object.values(MEASURED), ...Object.values(MEASURED_BACKS)]) assert.ok(existsSync(new URL(`../tools/measure/${m.record}.json`, import.meta.url)), `no record ${m.record}`);
});

test('C-196: doors and windows are where the pictures show them, and no others', () => {
  const check = (openings, marks, unit, id, bays = 1, zero = -(unit * bays) / 2) => {
    const wanted = Object.entries(marks);
    assert.equal(openings.length, wanted.length * bays, `${id}: number of openings`);
    for (let bay = 0; bay < bays; bay++) for (const [name, m] of wanted) {
      const left = zero + bay * unit;
      const at = (o) => [(o.u - o.w / 2 - left) / unit, o.y0 / unit, (o.u + o.w / 2 - left) / unit, o.y1 / unit];
      const off = (o) => Math.max(...at(o).map((v, k) => Math.abs(v - m[k])));
      const best = openings.reduce((a, o) => (off(o) < off(a) ? o : a));
      assert.ok(off(best) <= ALLOWED, `${id}: ${name} is ${(off(best) * 100).toFixed(1)} % of the front's width off`);
    }
  };
  const pick = (marks, parts) => Object.fromEntries(Object.entries(marks).filter(([n]) => parts[n]?.is === 'opening'));
  for (const { b, i } of rows) {
    const { openings } = planOpenings(b, i);
    const front = MEASURED[b.row.id];
    if (front) {
      const { parts, zero } = frontLayout(b);
      const bays = Math.max(...parts.map((p) => p.bay)) + 1;
      check(openings.filter((o) => o.wall === 'front'), pick(record(front.record).marks, front.parts), parts[0].unit, b.row.id, bays, zero);
    }
    // Walls of a building that is no rectangle, each with a record of its own.
    for (const { name, length } of (front && frontLayout(b).plan) ?? []) {
      const own = `${front.record}-${name}`;
      if (!existsSync(new URL(`../tools/measure/${own}.json`, import.meta.url))) continue;
      const { marks } = record(own);
      check(openings.filter((o) => o.wall === name).filter((o) => o.y1 / frontLayout(b).unit < 1.16), pick(marks, front.plan.find((p) => p.wall === name)?.parts ?? {}), frontLayout(b).unit, own, 1, -length / 2);
    }
    // A side wall as rich as the front, with a record of its own; its measure begins at the front's end.
    for (const name of ['left', 'right']) {
      const own = `${front?.record}-${name}`;
      if (!front?.sides?.[name] || !existsSync(new URL(`../tools/measure/${own}.json`, import.meta.url))) continue;
      const { unit, fore } = frontLayout(b);
      check(openings.filter((o) => o.wall === name), pick(record(own).marks, front.sides[name]), unit, own, 1, (name === 'right' ? -1 : 1) * ((b.d - fore) / 2));
    }
    const back = b.row.through && MEASURED_BACKS[b.row.id];
    if (back) check(openings.filter((o) => o.wall === 'back'), pick(record(back.record).marks, back.parts), b.w, `${b.row.id}, back`);
  }
});

test('C-196: the stone is drawn where the pictures show it', () => {
  for (const { b } of fronts) {
    const front = MEASURED[b.row.id];
    const { marks } = record(front.record);
    const layout = frontLayout(b);
    const { unit } = layout.parts[0];
    const top = layout.levels.at(-1);
    const left = layout.zero;
    for (const [name, m] of Object.entries(marks)) {
      const id = `${b.row.id}, ${name}`;
      if (name === 'eaves') near(top / unit, m[3], id);
      else if (name === 'ridge') near((top + ridgeHeight(b.roof, b.w, b.d)) / unit, m[3], id);
      else if (name.startsWith('end blocks') && front.bands?.ends) near(front.bands.ends, m[2] - m[0], id);
      else {
        const placed = layout.parts.find((p) => p.name === name && p.bay === 0);
        assert.ok(placed, `${id}: measured, but neither built nor named under notBuilt`);
        if (placed.part.is === 'opening') continue;
        // A thing modelled once fills its box: tests/fineFronts.test.mjs holds the shapes to that.
        if (['letters', 'carving', 'ornament', 'lantern', 'street lamp'].includes(placed.part.is)) {
          placed.box.forEach((v, k) => near((k % 2 ? v : v - left) / unit, m[k], id));
          continue;
        }
        // A moulding that goes round the corner of its wall reaches past it by as much as it stands out.
        const over = Math.max(LIP, placed.part.is === 'moulding' ? placed.part.out + Math.max(0, ...(placed.part.breaks ?? []).map((b) => b[2])) : 0);
        const drawn = (parts) => {
          const box = new THREE.Box3();
          for (const part of parts) {
            const to = { wall: new Parts(), trim: new Parts(), relief: new Parts(), joint: new Parts(), faces: new Parts() };
            const ornaments = [];
            drawPart(part, 0, top, { ...to, ornaments });
            for (const p of Object.values(to)) for (const g of p.list) box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position));
            for (const o of ornaments) box.union(new THREE.Box3(new THREE.Vector3(-0.5, 0, 0), new THREE.Vector3(0.5, 1, 1)).applyMatrix4(o.at));
          }
          return box;
        };
        // What was measured as one thing may be built of several: its own part, and those named after it ('balustrade 1 foot').
        const sides = (box) => [box.min.x - left, box.min.y, box.max.x - left, box.max.y].map((v) => v / unit);
        const fits = (box) => sides(box).every((v, k) => Math.abs(v - m[k]) <= ALLOWED + (k % 2 ? LIP : over) / unit);
        const alone = drawn([placed]);
        const box = fits(alone) ? alone : drawn([placed, ...layout.parts.filter((p) => p.bay === 0 && p.name.startsWith(`${name} `))]);
        [box.min.x - left, box.min.y, box.max.x - left, box.max.y].forEach((v, k) => near(v / unit, m[k], `${id}, side ${k}`, (k % 2 ? LIP : over) / unit));
      }
    }
  }
});

test('C-200: a side wall with a picture of its own keeps what was read on it', () => {
  for (const { b } of fronts) for (const face of frontLayout(b).faces ?? []) {
    const file = new URL(`../tools/measure/${MEASURED[b.row.id].record}-side.json`, import.meta.url);
    if (face.name !== 'left' || !existsSync(file)) continue;
    const { unit } = frontLayout(b).parts[0];
    // Place 0 is the corner towards the street, where the longest moulding ends.
    const corner = Math.max(...face.parts.filter((p) => p.part.is === 'moulding').map((p) => p.box[2]));
    for (const [name, m] of Object.entries(JSON.parse(readFileSync(file)).marks)) {
      const placed = face.parts.find((p) => p.name === name);
      assert.ok(placed, `${b.row.id}, side: ${name} is measured and not built`);
      placed.box.forEach((v, k) => near((k % 2 ? v : v - corner) / unit, m[k], `${b.row.id}, side: ${name}`));
    }
  }
});

test('C-196: every part of the table is measured, read off the pictures, or named as assumed', () => {
  for (const [id, front] of Object.entries(MEASURED)) {
    const { marks } = record(front.record);
    const loose = Object.entries({ ...front.parts, ...front.portico?.parts, ...front.portico?.over?.parts }).filter(([n, p]) => !marks[n] && p.is !== 'outline').map(([n]) => n);
    if (loose.length) assert.ok(front.assumed || front.read, `${id}: ${loose.join(', ')} without a mark, not read off a picture and nothing assumed`);
    if (front.read) assert.ok(record(front.record).views.length, `${id}: read off no picture`);
  }
});

test('C-211: the windows lie as deep in the wall as on the photographs', () => {
  // Read from the side of a jamb that a window far to one side of the camera shows (`deep` in the record); a sash lies about 0.1 m behind its stone.
  for (const { b } of fronts) {
    const { deep } = record(MEASURED[b.row.id].record);
    if (!deep) continue;
    const { reveal, parts: [{ unit }] } = frontLayout(b);
    near(reveal + 0.1, deep * unit, `${b.row.id}: depth of the windows in metres`, 0.04);
  }
});

test('C-196: no lettering runs over a pier, an opening or the edge of its front', () => {
  for (const { b } of rows) {
    const { parts } = frontLayout(b);
    for (const l of parts.filter((p) => p.part.is === 'letters' && !p.part.bow)) {
      assert.ok(l.box[0] >= -b.w / 2 && l.box[2] <= b.w / 2, `${b.row.id}: '${l.part.text}' is wider than the front`);
      for (const p of parts) {
        if (p.part.is !== 'pier' && p.part.is !== 'opening') continue;
        const over = Math.min(l.box[2], p.box[2]) - Math.max(l.box[0], p.box[0]) > 0.02 && Math.min(l.box[3], p.box[3]) - Math.max(l.box[1], p.box[1]) > 0.02;
        assert.ok(!over, `${b.row.id}: '${l.part.text}' runs over ${p.name}`);
      }
    }
  }
});

test('C-265: a name read letter by letter stands where the photograph has it, and fills its box as drawn', () => {
  const { lettering } = record('star-garter');
  const { b } = rows.find((r) => r.b.row.id === 'star-garter');
  const [l] = storeLetters(b).filter((s) => s.lettering.set);
  const { text, set, w, h } = l.lettering;
  const close = (a, want, what) => assert.ok(Math.abs(a - want) <= lettering.margin, `${what}: ${a.toFixed(3)} m built, ${want} m measured`);
  assert.equal(text, lettering.text);
  close(w, lettering.width, 'width');
  close(h, lettering.height, 'height');
  assert.equal(set.length, [...text].length);
  lettering.centres.forEach((c, i) => close(l.x + (set[i] - 0.5) * w, c, `letter ${i + 1}, ${text[i]}`));
  // Whatever face the machine has: the first letter begins and the last one ends at the edge of the box.
  for (const ink of [[0.6, 0.65], [0.9, 0.9], [1.1, 1.2]]) {
    const s = setStretch(ink, w, set);
    close(set[0] * w - (ink[0] * s) / 2, 0, 'left edge');
    close(set.at(-1) * w + (ink[1] * s) / 2, w, 'right edge');
  }
});

test('C-267: the Star and Garter\'s cornice: each bracket where it was read, one over every corner, and round both ends', () => {
  const { cornice: read } = record('star-garter');
  const { b } = rows.find((r) => r.b.row.id === 'star-garter');
  const layout = frontLayout(b);
  const [{ unit }] = layout.parts;
  const part = (name) => layout.parts.find((p) => p.name === name);
  const metres = (share) => layout.zero + share * unit;
  const close = (a, want, margin, what) => assert.ok(Math.abs(a - want) <= margin + 1e-6, `${what}: ${a.toFixed(3)} m built, ${want} m measured`);
  const ornaments = (name) => {
    const to = Object.fromEntries(['wall', 'trim', 'relief', 'joint', 'faces'].map((n) => [n, new Parts()]));
    const list = [];
    drawPart(part(name), 0, layout.levels.at(-1), { ...to, ornaments: list });
    return list.map((o) => ({ at: new THREE.Vector3(0, 0, 0).applyMatrix4(o.at), out: new THREE.Vector3(0, 0, 1).transformDirection(o.at) }));
  };
  // Brackets: number and place on the front, as drawn.
  const all = ornaments('brackets');
  const front = all.filter((o) => o.out.z > 0.9).map((o) => o.at.x).sort((p, q) => p - q);
  const { middle, inner, side, outer } = read.brackets;
  const right = [...inner, ...side, ...outer];
  const want = [...right.map((x) => -x).reverse(), ...middle, ...right];
  assert.equal(front.length, want.length, 'number of brackets');
  front.forEach((x, i) => close(x, want[i], read.bracketMargin, `bracket ${i + 1}`));
  // One over each corner of the pieces that stand forward, and on the plane of its piece.
  for (const [a, c] of read.forward) for (const x of [a, c]) assert.ok(all.some((o) => o.out.z > 0.9 && Math.abs(o.at.x - x) < 0.12), `no bracket over the corner at ${x}`);
  part('cornice').part.breaks.forEach(([a, c], i) => { close(metres(a), read.forward[i][0], 0.03, 'corner'); close(metres(c), read.forward[i][1], 0.03, 'corner'); });
  const plane = (x) => all.find((o) => o.out.z > 0.9 && Math.abs(o.at.x - x) < 0.08).at.z;
  close(plane(2.57) - plane(2.9), part('cornice').part.breaks[1][2], 0.001, 'the corner bracket stands on the forward piece');
  // Round both ends.
  for (const k of [-1, 1]) {
    const end = all.filter((o) => o.out.x * k > 0.9).map((o) => o.at.z);
    assert.ok(end.length >= 4, `${end.length} brackets round the ${k < 0 ? 'left' : 'right'} end`);
  }
  for (const name of ['architrave', 'dentils', 'bed', 'brackets', 'cornice']) close(part(name).part.returns, read.returns.seen, 0.001, `${name}: round the ends`);
  close(part('cornice').part.out, read.out.top, read.out.margin, 'how far the cornice stands out');
  const [lo, hi] = read.dentilStep;
  for (const [a, c, n] of part('dentils').part.runs) {
    const step = ((c - a) * unit) / (n - 1);
    assert.ok(step > lo - 0.005 && step < hi + 0.005, `dentils ${step.toFixed(3)} m apart`);
  }
  const slope = ornaments('pediment brackets').map((o) => o.at.x).sort((p, q) => p - q);
  assert.equal(slope.length, 14);
  read.pediment.brackets.forEach((x, i) => { close(slope[i], x, read.pediment.margin, `pediment bracket ${i + 1}`); close(slope.at(-1 - i), -x, read.pediment.margin, 'its mirror'); });
});

test('C-268: the Star and Garter\'s pilasters, capitals, open round heads, pedestals with their urns and dormers as they were read', () => {
  const read = record('star-garter');
  const { b } = rows.find((r) => r.b.row.id === 'star-garter');
  const layout = frontLayout(b);
  const [{ unit }] = layout.parts;
  const named = (prefix) => layout.parts.filter((p) => new RegExp(`^${prefix} \\d+$`).test(p.name));
  const metres = (share) => layout.zero + share * unit;
  const high = (share) => share * unit - 0.37;
  const middle = ([a, , c]) => (metres(a) + metres(c)) / 2;
  const wide = ([a, , c]) => (c - a) * unit;
  const close = (a, want, margin, what) => assert.ok(Math.abs(a - want) <= margin + 1e-6, `${what}: ${a.toFixed(3)} built, ${want} measured`);

  const { pilasters, capital } = read;
  const piers = named('upper pilaster');
  assert.equal(piers.length, 16);
  for (const { name, part } of piers) {
    const forward = pilasters.forward.some((x) => Math.abs(Math.abs(middle(part.box)) - x) < 0.05);
    close(part.out, forward ? pilasters.out.forward : pilasters.out.others, pilasters.margin, `${name}: depth`);
    close(wide(part.box), pilasters.foot, pilasters.margin, `${name}: foot`);
    close(wide(part.box) * part.taper, pilasters.top, pilasters.margin, `${name}: top`);
    close(wide(part.box) + 2 * part.spread, pilasters.block, pilasters.margin, `${name}: block`);
    close(part.wide * unit, capital.wide, capital.margin, `${name}: capital`);
    close(part.cap * unit, capital.high, capital.margin, `${name}: height of the capital`);
    close(part.stand, capital.stand, capital.margin, `${name}: capital before the shaft`);
  }

  // The round heads are open from front to back: what stands behind one another has its hole in the same place.
  const { crestOpening: head, pedestals, dormers } = read;
  const part = (name) => layout.parts.find((p) => p.name === name).part;
  for (const k of [1, 2]) {
    const back = part(`crest ${k} sunk face`);
    const at = (hole) => ({ half: (Math.max(...hole.map((p) => p[0])) - Math.min(...hole.map((p) => p[0]))) * unit / 2, top: high(Math.max(...hole.map((p) => p[1]))), foot: high(Math.min(...hole.map((p) => p[1]))) });
    const [open, front] = [at(back.holes[0]), at(part(`crest ${k} wall`).holes[0])];
    close(open.half, head.half, head.margin, 'opening: half width');
    close(open.top, head.crown, head.margin, 'opening: crown');
    close(open.foot, head.sill, head.margin, 'opening: sill');
    assert.ok(front.half >= open.half && front.top >= open.top && front.foot <= open.foot, 'the face before it leaves the opening free');
    close(part(`crest ${k} wall`).out + back.back, head.thick, head.margin, 'thickness');
    assert.ok(!layout.parts.some((p) => p.name.startsWith(`crest ${k} niche`)), 'nothing closes it');
    close(high(part(`crest ${k} inner arch`).box[3]), head.inner.crown, head.margin, 'inner arch');
  }

  const stands = named('pedestal').map((p) => p.part);
  assert.equal(stands.length, 16);
  for (const p of stands) { close(wide(p.box), pedestals.wide, pedestals.margin, 'pedestal'); close(p.out + p.back, wide(p.box), 0.001, 'the pedestal is square'); }
  for (const { part: urn, name } of named('urn')) {
    const under = stands.find((p) => Math.abs(middle(p.box) - middle(urn.box)) < 0.001);
    assert.ok(under, `${name} stands over the middle of a pedestal, seen from the front`);
    close(urn.from + urn.deep / 2, (under.out - under.back) / 2, 0.001, `${name}: over the middle, seen from the side`);
    close(high(urn.box[3]), pedestals.urn.tip, 0.05, `${name}: tip`);
  }

  const hoods = layout.parts.filter((p) => /^dormer \d+ hood$/.test(p.name)).map((p) => p.part);
  assert.equal(hoods.length, dormers.at.length);
  hoods.forEach((p, i) => {
    const [x, y] = [p.points.map((q) => metres(q[0])), p.points.map((q) => high(q[1]))];
    close((Math.min(...x) + Math.max(...x)) / 2, dormers.at[i], dormers.margin, `dormer ${i + 1}`);
    close((Math.max(...x) - Math.min(...x)) / 2, dormers.half, 0.06, `dormer ${i + 1}: half width`);
    close(Math.max(...y), dormers.apex, dormers.heightMargin, `dormer ${i + 1}: top`);
    close(p.out, dormers.front, dormers.margin, `dormer ${i + 1}: front of its hood`);
  });
});

test('C-269: the railing of the Star and Garter as it was read, every baluster standing on the foot and under the beam', () => {
  const read = record('star-garter').railing;
  const layout = frontLayout(rows.find((r) => r.b.row.id === 'star-garter').b);
  const [{ unit }] = layout.parts;
  const CORNICE = 9.42;
  const over = (share) => share * unit - 0.37 - CORNICE;
  const close = (a, want, margin, what) => assert.ok(Math.abs(a - want) <= margin + 1e-6, `${what}: ${a.toFixed(3)} built, ${want} measured`);
  const part = (name) => layout.parts.find((p) => p.name === name)?.part;
  const rails = layout.parts.filter((p) => /^balustrade \d+$/.test(p.name));
  assert.equal(rails.length, 8);
  for (const { name, part: beam } of rails) {
    const [foot, cap] = [part(`${name} foot`), part(`${name} coping`)];
    const turned = layout.parts.filter((p) => p.name.startsWith(`${name} turned `)).map((p) => p.part);
    assert.equal(turned.length, 9, name);
    close(over(foot.box[3]), read.foot, read.margin, `${name}: foot`);
    close(over(beam.box[1]), read.beam, read.margin, `${name}: underside of the beam`);
    close(over(cap.box[3]), read.top, read.margin, `${name}: top`);
    for (const t of turned) {
      assert.ok(Math.abs(t.box[1] - foot.box[3]) * unit < 0.002 && Math.abs(t.box[3] - beam.box[1]) * unit < 0.002, `${name}: a baluster touches foot and beam`);
      for (const solid of [foot, beam]) assert.ok(solid.is === 'block' && t.from >= -solid.back - 1e-6 && t.from + t.deep <= solid.out + 1e-6, `${name}: foot and beam are solid over the whole depth of a baluster`);
      close(t.from + t.deep / 2, read.axis, read.axisMargin, `${name}: how far back`);
    }
    for (let i = 1; i < turned.length; i++) close((turned[i].box[0] - turned[i - 1].box[0]) * unit, read.step, 0.01, `${name}: step`);
    // The coping is a skin without an underside: the beam has to reach up into it.
    assert.ok(beam.box[3] > cap.box[1] && beam.box[3] < cap.box[3], `${name}: the beam closes the coping`);
  }
  const caps = layout.parts.filter((p) => /^pedestal cap \d+$/.test(p.name)).map((p) => p.part);
  assert.equal(caps.length, 16);
  for (const c of caps) assert.ok(Math.abs(c.box[3] - part('balustrade 1 coping').box[3]) < 1e-9, 'one coping at one height');
  close(Math.min(...caps.map((c) => c.out)) - part('balustrade 1 coping').out, read.stepBack, 0.03, 'step back from pedestal to railing');
});
