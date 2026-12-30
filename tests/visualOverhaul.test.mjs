// C-116 (plans/visuals/OVERHAUL.md §2.2): composition rules for the visual overhaul.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MATERIAL_TOKENS,
  OVERHAUL_POC_BLOCK,
  PALETTE,
  SURFACE_PALETTE,
  SURFACE_TOKENS,
  isInOverhaulPocBlock,
  surfaceAlbedo,
} from '../src/sim/render/palette.ts';
import { FRAG as WATER_FRAG } from '../src/sim/waterSurface.ts';

// Rule 1: world builders never construct materials inline. The count in oamaruWorld.ts may only go down,
// and reaches zero at the end of C-118. Lower this number when a PR removes inline materials.
const INLINE_MATERIAL_CEILING = 114;

test('C-116: oamaruWorld.ts builds no more inline materials than before (rule 1, count only goes down)', () => {
  const src = readFileSync(new URL('../src/sim/oamaruWorld.ts', import.meta.url), 'utf8');
  const count = (src.match(/new THREE\.Mesh(Standard|Physical|Lambert|Basic)Material\(/g) ?? []).length;
  assert.ok(count <= INLINE_MATERIAL_CEILING, `${count} inline materials, ceiling ${INLINE_MATERIAL_CEILING}`);
});

test('C-116: render modules hold no inline colour outside the palette', () => {
  const lib = readFileSync(new URL('../src/sim/render/materialLibrary.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(lib, /color:\s*0x[0-9a-f]{6}/i, 'materialLibrary.ts takes colours from palette.ts only');
});

test('C-116: every palette token names a source (H- row or "design") and a sane surface', () => {
  assert.ok(MATERIAL_TOKENS.length >= 7);
  for (const token of MATERIAL_TOKENS) {
    const p = PALETTE[token];
    assert.ok(p.sources.length > 0, `${token} has no source`);
    for (const s of p.sources) assert.match(s, /^(H-\d{3}|design)$/, `${token}: bad source ${s}`);
    assert.ok(p.roughness > 0.5 && p.roughness <= 1, `${token}: stone is matte`);
    assert.ok(p.courseM >= 0.25 && p.courseM <= 0.6, `${token}: course height ${p.courseM} m`);
  }
});

test('C-116: the whitestone family stays pale and close in tone (no unrelated looks side by side)', () => {
  const luma = (hex) => {
    const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const stone = MATERIAL_TOKENS.filter((t) => t.startsWith('whitestone.')).map((t) => luma(PALETTE[t].color));
  assert.ok(Math.min(...stone) > 200, 'whitestone stays pale cream (H-031)');
  assert.ok(Math.max(...stone) - Math.min(...stone) < 20, 'whitestone tokens are one family');
});

test('C-116: the proof-of-concept block covers the Thames St north reference view (car at -105, -26)', () => {
  assert.ok(isInOverhaulPocBlock(-105, -26));
  assert.ok(isInOverhaulPocBlock(-82, -48), 'Bank of New South Wales');
  assert.ok(!isInOverhaulPocBlock(-49, -24), 'Union Bank stays outside');
  assert.ok(OVERHAUL_POC_BLOCK.xMin < OVERHAUL_POC_BLOCK.xMax && OVERHAUL_POC_BLOCK.zMin < OVERHAUL_POC_BLOCK.zMax);
});

test('C-116 part 2: the Thames/Tyne road reads light fawn, not white (albedo from the surface token)', () => {
  const shingle = surfaceAlbedo('road.shingle');
  assert.ok(shingle >= 0.24 && shingle <= 0.34, `road.shingle linear albedo ${shingle.toFixed(3)} outside 0.24-0.34`);
  // The bare canvas alone was the near-white road on 17 Dec (about 0.5): the tint must take it down.
  const bare = { ...SURFACE_PALETTE['road.shingle'] };
  assert.ok(bare.tint !== 0xffffff, 'shingle must not be untinted');
  // Walls stay paler than the road under them (horizontal ground takes the full sun).
  const lin = (c) => ((c / 255 + 0.055) / 1.055) ** 2.4;
  const stone = PALETTE['whitestone.ashlar'].color;
  const stoneLuma = 0.2126 * lin((stone >> 16) & 255) + 0.7152 * lin((stone >> 8) & 255) + 0.0722 * lin(stone & 255);
  assert.ok(shingle < stoneLuma * 0.5, 'road well below the ashlar tint');
  assert.ok(surfaceAlbedo('road.channel') < shingle, 'kerb channel darker than the carriageway');
});

test('C-116 part 2: every surface token names a source, a matte finish and the canvas it was measured on', () => {
  assert.ok(SURFACE_TOKENS.length >= 2);
  for (const t of SURFACE_TOKENS) {
    const e = SURFACE_PALETTE[t];
    assert.ok(e.sources.length > 0, `${t} has no source`);
    for (const s of e.sources) assert.match(s, /^(H-\d{3}|design)$/);
    assert.ok(e.roughness > 0.7 && e.roughness <= 1, `${t} is matte`);
    assert.ok(e.canvasFrom.length > 0, `${t} names its canvas`);
  }
  const world = readFileSync(new URL('../src/sim/oamaruWorld.ts', import.meta.url), 'utf8');
  assert.match(world, /getSurface\('road\.shingle'/, 'Thames/Tyne carriageway uses the road.shingle token');
  assert.match(world, /getSurface\('road\.channel'/, 'kerb channels use the road.channel token');
  // The weather update must not reset the token tint to white every frame (it did on the first try).
  assert.doesNotMatch(world, /thamesTyneMat\.color\.copy\(cNormalRoad\)/, 'shingle tint survives the per-frame weather update');
  assert.doesNotMatch(world, /gutterChannelMat\.color\.copy\(cNormalRoad\)/, 'channel tint survives the per-frame weather update');
});

// C-116 part 2b: celestial sun and lighting table (src/sim/render/lightingTable.ts).
import { glslFloat, HEIGHT_FOG_WEATHER, LIGHTING_ROWS, WATER_LOOK, sampleLighting, solarPosition, sunWorldDirection } from '../src/sim/render/lightingTable.ts';
import { FRAG_FOG } from '../src/sim/heightFog.ts';

const noonMax = (day) => {
  let best = { elevationDeg: -90, azimuthDeg: 0, hour: 0 };
  for (let m = 600; m <= 840; m++) {
    const p = solarPosition(day, m / 60);
    if (p.elevationDeg > best.elevationDeg) best = { ...p, hour: m / 60 };
  }
  return best;
};

test('C-116 part 2b: Oamaru midday sun stands in the north at the right height (45.1°S)', () => {
  const dec = noonMax(355);
  assert.ok(Math.abs(dec.elevationDeg - 68.3) < 0.6, `21 Dec noon ${dec.elevationDeg.toFixed(1)}°, expected about 68.3°`);
  assert.ok(dec.azimuthDeg < 3 || dec.azimuthDeg > 357, 'midday sun due north');
  assert.ok(dec.hour > 11.9 && dec.hour < 12.3, `solar noon ${dec.hour.toFixed(2)} h on NZ Mean Time (about 12:06)`);
  const jun = noonMax(172);
  assert.ok(Math.abs(jun.elevationDeg - 21.4) < 0.6, `21 Jun noon ${jun.elevationDeg.toFixed(1)}°, expected about 21.4°`);
});

test('C-116 part 2b: the sun rises in the east, sets in the west, and matches climate.ts sunrise', () => {
  const am = solarPosition(45, 9);
  const pm = solarPosition(45, 17);
  assert.ok(am.azimuthDeg > 30 && am.azimuthDeg < 120, `14 Feb 09:00 bearing ${am.azimuthDeg.toFixed(0)}° (east of north)`);
  assert.ok(pm.azimuthDeg > 240 && pm.azimuthDeg < 330, `14 Feb 17:00 bearing ${pm.azimuthDeg.toFixed(0)}° (west of north)`);
  // climate.ts: Dec sunrise about 04:24 NZMT, Jun about 07:42.
  const riseAt = (day) => {
    for (let m = 180; m < 720; m++) if (solarPosition(day, m / 60).elevationDeg > -0.83) return m / 60;
    return NaN;
  };
  assert.ok(Math.abs(riseAt(355) - 4.4) < 0.35, `Dec sunrise ${riseAt(355).toFixed(2)} h`);
  assert.ok(Math.abs(riseAt(172) - 7.7) < 0.35, `Jun sunrise ${riseAt(172).toFixed(2)} h`);
});

test('C-116 part 2b: world direction points north (-z) at noon and stays above the roofs at night', () => {
  const noon = sunWorldDirection(solarPosition(45, 12.1));
  assert.ok(noon.z < -0.3 && Math.abs(noon.x) < 0.1 && noon.y > 0.7, 'noon sun high in the north');
  const night = sunWorldDirection(solarPosition(45, 1));
  assert.ok(night.y >= Math.sin((8 * Math.PI) / 180) - 1e-9, 'night light never under the horizon');
  const len = Math.hypot(noon.x, noon.y, noon.z);
  assert.ok(Math.abs(len - 1) < 1e-9);
});

test('C-116 part 2b: lighting rows rise with elevation and golden hour is warm', () => {
  for (let i = 1; i < LIGHTING_ROWS.length; i++) {
    assert.ok(LIGHTING_ROWS[i].elevationDeg > LIGHTING_ROWS[i - 1].elevationDeg, 'rows sorted by elevation');
  }
  assert.ok(sampleLighting(-30).sunScale <= 0.25, 'night is dim');
  assert.ok(sampleLighting(45).sunScale === 1, 'full day sun');
  const gold = sampleLighting(6).sunColor;
  assert.ok(gold.r > gold.b + 0.2, 'golden hour warmer than day');
  const mid = sampleLighting(7);
  assert.ok(mid.sunScale > sampleLighting(4).sunScale && mid.sunScale < sampleLighting(10).sunScale, 'interpolated');
});

test('C-121 part 1: water caps reflection and shares output-space weather fog', () => {
  assert.equal(WATER_LOOK.deep.value, 0x264859, 'the existing PLAN.md facing colour stays in one table');
  assert.equal(WATER_LOOK.skyMixMax.source, 'guess', 'the new reflection cap is named as a guess');
  assert.match(WATER_LOOK.skyMixMax.note, /no 1914 colour source/);
  assert.ok(WATER_LOOK.skyMixMax.value > 0 && WATER_LOOK.skyMixMax.value < 1);
  assert.equal(WATER_LOOK.fogScale.value, 1, 'street-level density, not the old below-quay multiplier');
  const fogFactor = (scale, distanceM) => 1 - Math.exp(-((0.0042 * scale) ** 2) * distanceM ** 2);
  assert.ok(fogFactor(1, 200) < 0.51, `street-level fog at 200 m ${fogFactor(1, 200)}`);
  assert.ok(fogFactor(1.75, 200) > 0.87, `the old multiplier really was the wash-out ${fogFactor(1.75, 200)}`);
  const smoothstep = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const lift = (density) => 1 + (HEIGHT_FOG_WEATHER.liftMax - 1) * smoothstep(HEIGHT_FOG_WEATHER.clearMaxDensity, HEIGHT_FOG_WEATHER.thickMaxDensity, density);
  assert.equal(lift(0.0042), 1, 'clear day is unchanged');
  assert.ok(Math.abs(lift(0.011) - 1.475) < 1e-9, `rain lift ${lift(0.011)}`);
  assert.equal(lift(0.015), 1.95, 'snow lift');
  assert.equal(glslFloat(2), '2.0', 'an integer-valued constant still emits a GLSL float');
  assert.equal(glslFloat(0.007), '0.007', 'current non-integer GLSL spelling is unchanged');
  assert.equal(glslFloat(0.0001), '0.0001', 'the lower supported magnitude stays fixed notation');
  assert.throws(() => glslFloat(0.0000001), /magnitude outside/, 'no exponential small-number spelling');
  assert.throws(() => glslFloat(1000000), /magnitude outside/, 'no exponential large-number spelling');
  const src = WATER_FRAG;
  assert.match(src, /mix\(uDeep, uSky, fres \* uSkyMixMax\)/);
  assert.match(src, /smoothstep\(0\.007, 0\.015, fogDensity\)/);
  assert.match(src, /fogDensity \* uFogScale \* mix\(1\.0, 1\.95, hfThick\)/);
  assert.ok(src.indexOf('#include <tonemapping_fragment>') < src.indexOf('float hfDensity'), 'fog follows tone mapping');
  assert.ok(src.indexOf('#include <colorspace_fragment>') < src.indexOf('float hfDensity'), 'fog follows output colour space');
  assert.doesNotMatch(src, /hfScale/, 'the old below-quay scale variable is gone from water');
  assert.match(FRAG_FOG, /smoothstep\(0\.007, 0\.015, fogDensity\)/, 'land and water read the same weather constants');
  assert.match(FRAG_FOG, /mix\(1\.0, 1\.95, hfThick\)/);
});
