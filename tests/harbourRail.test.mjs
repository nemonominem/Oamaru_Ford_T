// U-059: the harbour line runs from the old siding along the quay and onto Sumpter Wharf (HISTORY.md H-008, H-073).
// Pure checks under Node: harbourRail.ts + terrain.ts.
import './setup-node.mjs';
// The main line and its crossings run with this file, so package.json's test list stays as it is (C-026).
import './railway.test.mjs';
import './crossingTraffic.test.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  HARBOUR_RAIL_LENGTH,
  HARBOUR_SIDING_Z,
  SIDING_START_X,
  NZR_HALF_GAUGE,
  SHUNTER_BOXES,
  SHUNTER_LOCO_BOX,
  SHUNTER_OFFSETS,
  WHARF_BUFFER_X,
  WHARF_TRACK_Z,
  harbourRailAt,
  harbourRailBumpAt,
  harbourRailPoints,
  shunterArcLength,
  shunterRange,
} = await import('../src/sim/harbourRail.ts');
const { WHARF_DECK_SPEC, WHARF_HEAD_OPENING, ROAD_RIBBON_SPECS, getTerrainHeightAndSurface } = await import(
  '../src/sim/terrain.ts'
);

test('U-059: the line is continuous and smooth from the siding to the wharf buffer', () => {
  const pts = harbourRailPoints(0.25);
  assert.ok(Math.abs(pts[0].x - SIDING_START_X) < 1e-6 && Math.abs(pts[0].z - HARBOUR_SIDING_Z) < 1e-6);
  const end = pts[pts.length - 1];
  assert.ok(Math.abs(end.z - WHARF_TRACK_Z) < 1e-6 && end.x > WHARF_BUFFER_X - 1 && end.x < WHARF_BUFFER_X);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 0.26, `gap at ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
    assert.ok(a.tx * b.tx + a.tz * b.tz > 0.98, `kink at ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
  }
  assert.ok(HARBOUR_RAIL_LENGTH > 155 && HARBOUR_RAIL_LENGTH < 175);
});

test('U-059: street running stays in the quay road, the curve goes through the wharf mouth, the track stays on the deck', () => {
  const quay = ROAD_RIBBON_SPECS.find((r) => r.id === 'quay-main');
  for (const p of harbourRailPoints(0.25)) {
    if (p.x > 88.2 && p.x < 102.5) {
      // Outer rail inside the quay road or the wharf mouth cobbles.
      assert.ok(p.x + NZR_HALF_GAUGE < quay.xMax + 0.01 || Math.abs(p.z) < 7.2, `outside the road at ${p.x}, ${p.z}`);
    }
    if (p.x >= 102.5 && p.x <= 111) {
      assert.ok(
        p.z - NZR_HALF_GAUGE > WHARF_HEAD_OPENING.zMin && p.z + NZR_HALF_GAUGE < WHARF_HEAD_OPENING.zMax,
        `rail through the seawall at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`
      );
    }
    if (p.x >= WHARF_DECK_SPEC.xMin + 0.5) {
      assert.equal(getTerrainHeightAndSurface(p.x, p.z, true).surface, 'wharf');
    }
  }
});

test('U-059: the shunter reaches the wharf outside a Race, keeps to the yard in a Race, at walking pace', () => {
  const pre = shunterRange(false);
  const race = shunterRange(true);
  assert.ok(harbourRailAt(pre.sMax).x > 150, 'the shunter never reaches the wharf');
  const raceFront = harbourRailAt(race.sMax + SHUNTER_LOCO_BOX.front);
  assert.ok(raceFront.x <= 84.01, `in a Race the loco front reaches x ${raceFront.x.toFixed(2)} (quay road from 88.2)`);
  for (const r of [pre, race]) {
    const last = SHUNTER_OFFSETS.length - 1;
    const rearS = r.sMin - SHUNTER_OFFSETS[last] - SHUNTER_BOXES[last].rear;
    assert.ok(rearS >= -0.01, `last wagon's rear before the west buffer (s ${rearS.toFixed(2)})`);
    const frontS = r.sMax + SHUNTER_LOCO_BOX.front;
    assert.ok(frontS <= HARBOUR_RAIL_LENGTH + 0.01, `engine front past the wharf buffer (s ${frontS.toFixed(2)})`);
  }
  let maxV = 0;
  for (const raceMode of [false, true]) {
    let prev = shunterArcLength(0, raceMode);
    for (let t = 0.1; t < 900; t += 0.1) {
      const s = shunterArcLength(t, raceMode);
      maxV = Math.max(maxV, Math.abs(s - prev) / 0.1);
      prev = s;
    }
  }
  assert.ok(maxV < 1.6, `shunter at ${maxV.toFixed(2)} m/s`);
});

test('U-059: wheels feel the rails only on the rails, in the setts and planks', () => {
  const onWharf = harbourRailBumpAt(130, WHARF_TRACK_Z + NZR_HALF_GAUGE);
  assert.ok(onWharf > 0);
  assert.equal(harbourRailBumpAt(130, WHARF_TRACK_Z), 0, 'between the rails');
  assert.equal(harbourRailBumpAt(130, 2), 0, 'the car lane at z 1.2..2');
  assert.equal(harbourRailBumpAt(60, HARBOUR_SIDING_Z + NZR_HALF_GAUGE), 0, 'the old siding is not driven on');
  const plank = getTerrainHeightAndSurface(130, WHARF_TRACK_Z + NZR_HALF_GAUGE, true);
  assert.ok(plank.bumpAmplitude > WHARF_DECK_SPEC.bumpAmplitude);
});

test('C-158: a rail reads on pale and on dark ground: bright running surface, dark sides, dark bedding where it lies flush', async () => {
  const { RAIL_LOOK, railProud } = await import('../src/sim/harbourRail.ts');
  const light = (hex) => 0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);
  assert.ok(light(RAIL_LOOK.headHex) > 3 * light(RAIL_LOOK.darkHex), 'running surface well lighter than the sides and the bedding');
  assert.ok(RAIL_LOOK.bedWidth >= 2.5 * RAIL_LOOK.width && RAIL_LOOK.bedWidth < NZR_HALF_GAUGE, 'bedding wider than the rail, the two strips apart');
  // Against the ground it lies in (oamaruWorld.ts cCobble and cMacadam): the running surface must stand out from the
  // dark setts, where the old dark rail (0x3f3a34) could not be seen, and the bedding from the pale macadam.
  const SETTS = 0x524f4b;
  const MACADAM = 0xb2a389;
  assert.ok(light(RAIL_LOOK.headHex) > 2 * light(SETTS), 'running surface against the setts');
  assert.ok(light(0x3f3a34) < light(SETTS) && light(SETTS) < 1.5 * light(0x3f3a34), 'the old rail was within a shade of the setts');
  assert.ok(light(MACADAM) > 3 * light(RAIL_LOOK.darkHex), 'bedding against the macadam');
  // The running surface stands above the bedding, and the bedding above the road, without a kerb for a tyre.
  assert.ok(railProud() > RAIL_LOOK.bedLift + 0.008, `running surface ${railProud()} m above the road`);
  assert.ok(railProud() <= 0.02 && RAIL_LOOK.bedLift >= 0.006 && RAIL_LOOK.bedLift <= 0.01);
  assert.ok(RAIL_LOOK.metalness <= 0.5, 'a mirror-like rail is dark wherever there is no sky to mirror');
});
