import './setup-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const {
  ACTIVE_GUTTER_RULE, ACTIVE_TYNE_CHANNEL_RULE, FOOTPATH_RECTS, ROAD_POTHOLES, ROAD_RIBBON_SPECS, TYNE_GUTTER_SPANS_NOW, WORLD_EDGE,
  derivedThamesGutterSpans, getRenderedGroundHeight, getTerrainHeightAndSurface, gutterDipAt, sampleGroundModel, thamesFootpathSide,
} = await import('../src/sim/terrain.ts');
const { GROUND_MESH, GROUND_MESH_STEP_M } = await import('../src/sim/countryside.ts');
const { GUTTER_SPANS, THAMES_KERB, behindKerb, gutterDip } = await import('../src/sim/thamesStreet.ts');
const { TOWN_PLACE } = await import('../src/sim/townPlan.ts');
const { groundHas, worldX, worldZ } = await import('../src/sim/streetFrame.ts');
const { harbourRailBumpAt } = await import('../src/sim/harbourRail.ts');
const { railwayBumpAt } = await import('../src/sim/railway.ts');
const { evidenceFields } = await import('../tools/lidar/evidence.mjs');

const layout = process.env.OAMARU_TOWN === '1911' ? '1911' : 'now';
const options = { meshReachM: GROUND_MESH_STEP_M, groundMesh: GROUND_MESH };
const centreOf = (rect) => {
  const x = (rect.xMin + rect.xMax) / 2;
  const z = (rect.zMin + rect.zMax) / 2;
  return { x: worldX(rect.frame, x, z), z: worldZ(rect.frame, x, z) };
};

const gutterSpan = ACTIVE_GUTTER_RULE.spans.find((span) => span.side === 'east');
assert.ok(gutterSpan, 'an active east gutter span');
const gutterSide = ACTIVE_GUTTER_RULE.sides.east;
const gutterLocal = {
  x: gutterSide.kerbX - 0.2,
  z: (gutterSpan.zMin + gutterSpan.zMax) / 2,
};
const gutterControl = {
  name: 'gutter',
  x: worldX(ACTIVE_GUTTER_RULE.frame, gutterLocal.x, gutterLocal.z),
  z: worldZ(ACTIVE_GUTTER_RULE.frame, gutterLocal.x, gutterLocal.z),
  rule: 'macadam-road',
};

const controls = [
  { name: 'corner', x: TOWN_PLACE.corner.x, z: TOWN_PLACE.corner.z, rule: 'macadam-road' },
  { name: 'wharf', x: 130, z: 0, rule: 'wharf-deck' },
  { name: 'water', x: 110, z: 20, rule: 'water' },
  { name: 'shore', x: 105, z: 20, rule: 'harbour-shore' },
  { name: 'cobbles', x: 50, z: 0, rule: 'cobbles' },
  { name: 'hardcoded-tyne', x: -24, z: 40, rule: 'macadam-road' },
  { name: 'pothole', x: ROAD_POTHOLES[0].x, z: ROAD_POTHOLES[0].z, rule: 'macadam-road' },
  gutterControl,
  { name: 'active-road-centre', ...centreOf(ROAD_RIBBON_SPECS.find((road) => road.id === 'thames') ?? ROAD_RIBBON_SPECS[0]) },
  { name: 'far-outside', x: GROUND_MESH.minX - 2, z: GROUND_MESH.minZ - 2, coverage: 'far-ground' },
];

let footpathControl = null;
for (const rect of FOOTPATH_RECTS) {
  const point = centreOf(rect);
  if (sampleGroundModel(point.x, point.z, options).rule === 'footpath') {
    footpathControl = { name: 'active-footpath-centre', ...point, rule: 'footpath' };
    break;
  }
}
assert.ok(footpathControl, 'an active footpath centre in the footpath rule');
controls.push(footpathControl);

console.log(`terrainGroundModel layout ${layout}; controls ${controls.length}`);

const surfaceByRule = {
  'wharf-deck': 'wharf',
  water: 'water',
  'harbour-shore': 'gravel',
  cobbles: 'cobbles',
  'gravel-road': 'gravel',
  'macadam-road': 'macadam',
  footpath: 'macadam',
  'urban-lot': 'grass',
  verge: 'grass',
};

test('legacy heights, surfaces, bump/rut and the detailed-mesh formula match every control', () => {
  const mismatches = [];
  for (const control of controls) {
    const sample = sampleGroundModel(control.x, control.z, options);
    const full = getTerrainHeightAndSurface(control.x, control.z);
    const base = getTerrainHeightAndSurface(control.x, control.z, true, true);
    const rendered = getRenderedGroundHeight(control.x, control.z);
    const dip = gutterDipAt(control.x, control.z, GROUND_MESH_STEP_M);
    const mesh = control.x > 107 ? -1.8 : dip > 0 ? base.height - dip - 0.1 : base.height;
    const pairs = [
      ['fullHeight', sample.fullHeight, full.height],
      ['baseSampleHeight', sample.baseSampleHeight, base.height],
      ['renderedHeight', sample.renderedHeight, rendered],
      ['meshHeight', sample.meshHeight, mesh],
      ['baseSampleBumpAmplitude', sample.baseSampleBumpAmplitude, base.bumpAmplitude],
      ['baseSampleRutPull', sample.baseSampleRutPull, base.rutPull],
      ['bumpAmplitude', sample.bumpAmplitude, full.bumpAmplitude],
      ['rutPull', sample.rutPull, full.rutPull],
    ];
    for (const [field, actual, expected] of pairs) {
      if (actual !== expected) mismatches.push(`${control.name} ${field}: ${actual} != ${expected}`);
    }
    if (sample.surface !== full.surface) mismatches.push(`${control.name} surface: ${sample.surface} != ${full.surface}`);
    if (sample.baseSampleSurface !== base.surface) mismatches.push(`${control.name} baseSampleSurface: ${sample.baseSampleSurface} != ${base.surface}`);
    for (const field of ['baseHeight', 'baseSampleHeight', 'fullHeight', 'renderedHeight', 'meshHeight']) {
      if (!Number.isFinite(sample[field])) mismatches.push(`${control.name} ${field} is not finite`);
    }
  }
  console.log(`legacy-versus-diagnostic height/surface mismatches ${mismatches.length}`);
  assert.deepEqual(mismatches, []);
});

test('rule owners agree with surfaces and rendered road/footpath decomposition', () => {
  for (const control of controls) {
    const sample = sampleGroundModel(control.x, control.z, options);
    // Line 9 measured 1911 result: no active row contains this old now-world Tyne control.
    // The now expectation is unchanged; the 1911 difference is reported for separate acceptance.
    const expectedRule = layout === '1911' && control.name === 'hardcoded-tyne' ? 'verge' : control.rule;
    if (control.rule) assert.equal(sample.rule, expectedRule, control.name);
    if (control.coverage) assert.equal(sample.coverage, control.coverage, control.name);
    assert.equal(sample.surface, surfaceByRule[sample.rule], `${control.name} full rule/surface`);
    assert.equal(sample.baseSampleSurface, surfaceByRule[sample.baseSampleRule], `${control.name} base rule/surface`);
    if (sample.renderedRule === 'road-lift') {
      assert.equal(sample.renderedHeight, sample.baseSampleHeight + sample.roadLift - sample.gutterDip, control.name);
    } else if (sample.renderedRule === 'footpath-lift') {
      assert.equal(sample.renderedHeight, sample.baseSampleHeight + 0.144, control.name);
      assert.equal(sample.footpathLift, 0.144, control.name);
    } else if (sample.renderedRule === 'harbour-shore' || sample.renderedRule === 'wharf-deck') {
      assert.equal(sample.roadLift, 0, control.name);
      assert.equal(sample.footpathLift, 0, control.name);
    } else {
      assert.equal(sample.renderedRule, 'full-sample', control.name);
      assert.equal(sample.renderedHeight, sample.fullHeight, control.name);
    }
    console.log(JSON.stringify({
      name: control.name, rule: sample.rule, ruleId: sample.ruleId,
      baseSampleRule: sample.baseSampleRule, renderedRule: sample.renderedRule,
      roadId: sample.roadId, footpathId: sample.footpathId, coverage: sample.coverage,
    }));
  }
  const tyne = sampleGroundModel(-24, 40, options);
  if (layout === '1911') {
    assert.equal(ROAD_RIBBON_SPECS.some((road) => groundHas(road, -24, 40, 1e-4)), false, '1911 Tyne control has no active road row');
    assert.equal(tyne.rule, 'verge', '1911 Tyne control uses the measured active-table result');
    assert.equal(tyne.ruleId, 'urbanVergeBlend', '1911 Tyne control owner');
  } else {
    assert.equal(tyne.ruleId, 'hardcoded:onTyneSt');
  }
});

test('the datum corner keeps pure, skip-sample and rendered quantities separate', () => {
  const sample = sampleGroundModel(TOWN_PLACE.corner.x, TOWN_PLACE.corner.z, options);
  assert.equal(sample.baseHeight, 1.0);
  assert.equal(sample.baseSampleHeight, 1.05);
  assert.equal(sample.renderedHeight, 1.078);
  console.log(`corner pure ${sample.baseHeight}; baseSample ${sample.baseSampleHeight}; rendered ${sample.renderedHeight}; mesh ${sample.meshHeight}`);
});

test('coverage labels partition drivable, detailed and far-ground at the boundaries', () => {
  const cases = [
    { x: WORLD_EDGE.minX, z: WORLD_EDGE.minZ, expected: 'drivable' },
    { x: WORLD_EDGE.maxX + 0.001, z: 0, expected: 'detailed' },
    { x: GROUND_MESH.minX, z: GROUND_MESH.minZ, expected: 'detailed' },
    { x: GROUND_MESH.minX - 0.001, z: 0, expected: 'far-ground' },
    { x: GROUND_MESH.maxX + 0.001, z: 0, expected: 'far-ground' },
  ];
  for (const item of cases) {
    const sample = sampleGroundModel(item.x, item.z, options);
    assert.equal(sample.coverage, item.expected, JSON.stringify(item));
    assert.equal([sample.drivable, sample.detailed, sample.farGround].filter(Boolean).length, 1);
    console.log(`coverage ${item.expected} at ${item.x},${item.z}`);
  }
  assert.throws(() => sampleGroundModel(0, 0, { ...options, meshReachM: -1 }), RangeError);
  assert.throws(() => sampleGroundModel(0, 0, { ...options, groundMesh: { ...GROUND_MESH, minX: Number.NaN } }), TypeError);
});

test('pothole, gutter and rail owners match their direct rules', () => {
  const pothole = sampleGroundModel(ROAD_POTHOLES[0].x, ROAD_POTHOLES[0].z, options);
  assert.equal(pothole.potholeId, ROAD_POTHOLES[0].id);
  assert.equal(pothole.potholeDip, ROAD_POTHOLES[0].depth);

  const { x, z } = gutterControl;
  const gutter = sampleGroundModel(x, z, options);
  assert.equal(gutter.gutterDipAtReach0, gutterDipAt(x, z, 0));
  assert.equal(gutter.meshGutterDip, gutterDipAt(x, z, GROUND_MESH_STEP_M));
  assert.equal(gutter.gutterSide, 'east');
  assert.equal(gutter.gutterSpanIndex, 0);
  assert.equal(gutter.gutterRuleId, 'thames-gutter:east:0');
  assert.equal(gutter.gutterTableOwnerId, ACTIVE_GUTTER_RULE.id);
  assert.equal(gutter.meshGutterTableOwnerId, ACTIVE_GUTTER_RULE.id);

  for (const control of controls) {
    const sample = sampleGroundModel(control.x, control.z, options);
    const harbour = harbourRailBumpAt(control.x, control.z);
    const railway = railwayBumpAt(control.x, control.z);
    assert.equal(sample.harbourRailBump, harbour, control.name);
    assert.equal(sample.railwayBump, railway, control.name);
    const usesHarbour = ['wharf-deck', 'cobbles', 'macadam-road'].includes(sample.rule);
    const usesRailway = sample.rule === 'macadam-road';
    assert.equal(sample.railBump, (usesHarbour ? harbour : 0) + (usesRailway ? railway : 0), control.name);
    assert.equal(sample.railRuleIds.includes('harbourRailBumpAt'), usesHarbour && harbour !== 0, control.name);
    assert.equal(sample.railRuleIds.includes('railwayBumpAt'), usesRailway && railway !== 0, control.name);
  }
});

test('active gutter derivation preserves the now baseline and marks the 1911 guesses', () => {
  const derived = derivedThamesGutterSpans();
  if (layout === 'now') {
    assert.deepEqual(ACTIVE_GUTTER_RULE.spans.map((span) => [span.zMin, span.zMax]), GUTTER_SPANS);
    for (const side of ['west', 'east']) {
      const actual = derived.filter((span) => span.side === side).map((span) => [span.zMin, span.zMax]);
      assert.equal(actual.length, GUTTER_SPANS.length, `${side} derived span count`);
      actual.forEach(([a, b], index) => {
        assert.ok(Math.abs(a - GUTTER_SPANS[index][0]) < 1e-9, `${side} span ${index} start ${a}`);
        assert.ok(Math.abs(b - GUTTER_SPANS[index][1]) < 1e-9, `${side} span ${index} end ${b}`);
      });
    }
    const points = [...controls];
    for (const [a, b] of GUTTER_SPANS) {
      for (const z of [a, (a + b) / 2, b]) points.push({ x: behindKerb('east', -0.2), z });
    }
    let comparisons = 0;
    for (const point of points) {
      for (const reach of [0, GROUND_MESH_STEP_M]) {
        assert.equal(gutterDipAt(point.x, point.z, reach), gutterDip(point.x, point.z, reach), `${point.x},${point.z} reach ${reach}`);
        comparisons++;
      }
    }
    assert.equal(ACTIVE_GUTTER_RULE.sides.east.guessRecord, null);
    console.log(`now active/legacy gutter comparisons ${comparisons}; derived spans match ${GUTTER_SPANS.length}`);
  } else {
    const expected = {
      west: [[-566, -324], [-306, -120], [-102, -80]],
      east: [[-586, -485], [-462, -138], [-102, -80]],
    };
    assert.equal(ACTIVE_GUTTER_RULE.layout, '1911');
    assert.ok(ACTIVE_GUTTER_RULE.frame, 'active 1911 Thames frame');
    for (const side of ['west', 'east']) {
      assert.deepEqual(ACTIVE_GUTTER_RULE.spans.filter((span) => span.side === side).map((span) => [span.zMin, span.zMax]), expected[side]);
      assert.equal(ACTIVE_GUTTER_RULE.sides[side].basis, 'guess');
      assert.equal(ACTIVE_GUTTER_RULE.sides[side].guessRecord, 'harden/thames-gutter-1911.json');
    }
    const dip = gutterDipAt(gutterControl.x, gutterControl.z, 0); // rounded, C-270: between the floor and the road, 0.2 m from the kerb
    assert.ok(dip > 0.03 && dip < 0.07, `${dip}`);
    assert.equal(gutterDipAt(gutterControl.x, gutterControl.z, GROUND_MESH_STEP_M), 0.07);
    console.log(`1911 active gutter spans ${JSON.stringify(expected)}; frame and guess records present`);
  }
});

test('active drawing rules preserve now literals and register every 1911 drawing guess', () => {
  for (const side of ['west', 'east']) {
    const spans = ACTIVE_GUTTER_RULE.spans.filter((span) => span.side === side);
    for (let index = 0; index < spans.length; index++) {
      assert.ok(spans[index].zMin < spans[index].zMax, `${side} span ${index} is non-empty`);
      if (index > 0) assert.ok(spans[index - 1].zMax < spans[index].zMin, `${side} spans are sorted and non-overlapping`);
    }
  }
  if (layout === 'now') {
    const legacySide = (fp) => {
      const side = fp.xMax === THAMES_KERB.west ? 'west' : 'east';
      const along = fp.kerbEdge === (side === 'west' ? 'east' : 'west') &&
        (side === 'west' ? fp.xMax : fp.xMin) === THAMES_KERB[side];
      return along ? side : null;
    };
    let comparisons = 0;
    for (const fp of FOOTPATH_RECTS) {
      assert.equal(thamesFootpathSide(fp), legacySide(fp), `now footpath ${comparisons}`);
      comparisons++;
    }
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.layout, 'now');
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.guessRecord, null);
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.roads.length, 1);
    const road = ACTIVE_TYNE_CHANNEL_RULE.roads[0];
    assert.deepEqual(road.spans, TYNE_GUTTER_SPANS_NOW);
    assert.deepEqual(road.strips, [
      { xMin: -30.8, xMax: -30.26, mirrorU: false },
      { xMin: -17.74, xMax: -17.2, mirrorU: true },
    ]);
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.channelWidthM, 0.54);
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.yLift, 0.034);
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.junctionTrimM, 0.4);
    console.log(`now footpath side comparisons ${comparisons}; mismatches 0; Tyne spans/strips held`);
  } else {
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.layout, '1911');
    assert.equal(ACTIVE_TYNE_CHANNEL_RULE.guessRecord, 'harden/thames-tyne-drawing-1911.json');
    assert.ok(ACTIVE_TYNE_CHANNEL_RULE.roads.length > 0);
    for (const road of ACTIVE_TYNE_CHANNEL_RULE.roads) {
      assert.equal(road.derivation, 'active-road-piece-guess');
      assert.equal(road.ownerId, `active-table:ROAD_RIBBON_SPECS:${road.id}`);
      assert.deepEqual(road.strips, [
        { xMin: road.xMin, xMax: road.xMin + 0.54, mirrorU: false },
        { xMin: road.xMax - 0.54, xMax: road.xMax, mirrorU: true },
      ]);
      const expected = road.zMax - road.zMin > 0.8 ? [[road.zMin + 0.4, road.zMax - 0.4]] : [];
      assert.deepEqual(road.spans, expected, road.id);
    }
    const classified = FOOTPATH_RECTS.filter((fp) => thamesFootpathSide(fp) !== null).length;
    assert.ok(classified > 0, 'active 1911 Thames footpaths are classified through their frame');
    console.log(`1911 Tyne road pieces ${ACTIVE_TYNE_CHANNEL_RULE.roads.length}; classified Thames footpaths ${classified}; guess record present`);
  }
});

test('DEM and accepted-1914 evidence stays outside the game-relative sample', () => {
  const fields = evidenceFields(8.427712949573618);
  assert.equal(fields.dem2021Nzvd2016, 8.427712949573618);
  assert.equal(fields.accepted1914RelativeToCorner, null);
  assert.throws(() => evidenceFields(Number.NaN), TypeError);
  const sample = sampleGroundModel(TOWN_PLACE.corner.x, TOWN_PLACE.corner.z, options);
  assert.ok(!('dem2021Nzvd2016' in sample));
  assert.ok(!('accepted1914RelativeToCorner' in sample));
});
