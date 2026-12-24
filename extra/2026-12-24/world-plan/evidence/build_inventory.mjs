// Builds /tmp/world-plan/inventory.json from numbers copied out of the repo at main 300474e and of
// origin/claude/project-thread-5na05k (PR 92). Plain Node, no imports from the repo (it has no node_modules).
// Every table below is a literal copy of the code; anything derived is computed here and marked "computed".
import { writeFileSync } from 'node:fs';

const W = 'src/sim/oamaruWorld.ts';
const T = 'src/sim/terrain.ts';
const r2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- terrain height (terrain.ts:461-464, 675-700)
const smoothstep = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
function baseHeight(x, z) {
  let h = 1.0;
  if (x < -128) h += smoothstep(-128, -195, x) * 2.2;
  if (z > 60) h += smoothstep(60, 125, z) * (1.8 + smoothstep(-140, 102, x) * 3.8);
  if (z > 122) h += smoothstep(122, 198, z) * 6.4 * (0.52 + 0.48 * smoothstep(-160, 102, x));
  if (z < -160) h += smoothstep(-160, -230, z) * 5.2;
  return h;
}
const GROUND = { minX: -255, maxX: 225, minZ: -256, maxZ: 304 }; // 480 x 560 about (-15, 24): oamaruWorld.ts:158-161
const WORLD_EDGE = { minX: -190, maxX: 180, minZ: -172, maxZ: 222 }; // terrain.ts:333
const FENCE = { west: -191.8, north: -173.8, south: 223.8, eastEndX: 104 }; // boundaryFence.ts:10-12, 29-40

let maxLand = { h: -Infinity };
let steepest = { g: 0 };
for (let x = GROUND.minX; x <= 107; x += 1) {
  for (let z = GROUND.minZ; z <= GROUND.maxZ; z += 1) {
    const h = baseHeight(x, z);
    if (h > maxLand.h) maxLand = { h, x, z };
  }
}
for (let z = 60; z < 198; z += 0.5) {
  const g = (baseHeight(95, z + 0.5) - baseHeight(95, z)) / 0.5;
  if (g > steepest.g) steepest = { g, z };
}
const heightSamples = [
  ['start line, Harbour St', -56, 0], ['Thames/Harbour corner', -104, 0], ['Severn St at Harbour St latitude', -152, 0],
  ['Severn West Terrace', -173, 18], ['west fence', -191.8, 0], ['west end of ground mesh', -255, 0],
  ['Quay road at z 60 (foot of climb)', 95, 60], ['Quay road at Wansbeck', 95, 118], ['Quay/Summit corner (Turn 2)', 95, 196],
  ['signal hut', 42, 174], ['Summit road middle', -28, 196], ['Severn/Summit corner (Turn 3)', -152, 196],
  ['south fence, east', 100, 223.8], ['south fence, west', -191.8, 223.8], ['south end of ground mesh, east', 100, 304],
  ['south end of ground mesh, west', -255, 304], ['north civic loop', -128, -148], ['north fence', -104, -173.8],
  ['main line at z -198', 50, -198], ['north end of ground mesh', -104, -256], ['north-west corner of ground mesh', -255, -256],
].map(([where, x, z]) => ({ where, x, z, baseDatumY: r2(baseHeight(x, z)) }));

// ---------------------------------------------------------------- streets (terrain.ts:569-583, 788-797, 14-21)
const ribbons = [
  ['harbour-west', -112, 12, -7.2, 7.2, 'macadam'], ['harbour-cobbles', 12, 103, -7.2, 7.2, 'cobbles'],
  ['tyne', -30.8, -17.2, -95, 122, 'macadam'], ['itchen', -159, 102, -74.8, -61.2, 'macadam'],
  ['thames', -111.5, -96.5, -156, 125, 'macadam'], ['severn', -159.2, -144.8, -156, 204, 'macadam'],
  ['wansbeck', -160, 102, 110.8, 125.2, 'macadam'], ['wanbrow-summit', -160, 102, 188.8, 203.2, 'macadam'],
  ['north-civic', -160, -96.5, -155.2, -140.8, 'macadam'], ['quay-main', 88.2, 101.8, -95, 204, 'macadam'],
  ['quay-cobbles', 88.2, 101.8, -22, 22, 'cobbles'], ['rail-mud-siding', 12, 86, -61.5, -45, 'mud'],
].map(([id, xMin, xMax, zMin, zMax, materialKind]) => ({ id, xMin, xMax, zMin, zMax, materialKind }));

const streets = [
  { name: 'Harbour Street', axis: 'east-west', centre: { x1: -112, z1: 0, x2: 104, z2: 0 }, rect: { xMin: -112, xMax: 104, zMin: -7.2, zMax: 7.2 }, width: 14.4,
    surface: 'macadam x -112..12; bluestone cobbles x 12..104 (ribbon ends at the wharf deck, x 103); eases level onto Sumpter Wharf from x 100.5',
    onCircuit: 'yes, x -104..95 (start/finish at x -56)', ribbons: ['harbour-west', 'harbour-cobbles'], evidence: `${T}:570-572, 788, 817` },
  { name: 'Quay road ("Quay Esplanade", then Cape Wanbrow Hill Climb)', axis: 'north-south', centre: { x1: 95, z1: -95, x2: 95, z2: 204 }, rect: { xMin: 88.2, xMax: 101.8, zMin: -95, zMax: 204 }, width: 13.6,
    surface: 'macadam z -95..-22; cobbles z -22..22; macadam z 22..78; gravel z 78..204', onCircuit: 'yes, z 0..196', ribbons: ['quay-main', 'quay-cobbles'], evidence: `${T}:580-581, 791, 817, 842` },
  { name: 'Wanbrow summit road ("Cape Wanbrow Summit Ridge")', axis: 'east-west', centre: { x1: -160, z1: 196, x2: 102, z2: 196 }, rect: { xMin: -160, xMax: 102, zMin: 188.8, zMax: 203.2 }, width: 14.4,
    surface: 'gravel (the drawn ribbon uses the macadam material)', onCircuit: 'yes, x -152..95', ribbons: ['wanbrow-summit'], evidence: `${T}:578, 795, 842` },
  { name: 'Severn Street', axis: 'north-south', centre: { x1: -152, z1: -156, x2: -152, z2: 204 }, rect: { xMin: -159.2, xMax: -144.8, zMin: -156, zMax: 204 }, width: 14.4,
    surface: 'macadam (gravel only where it crosses Wansbeck and the summit road)', onCircuit: 'yes, z -148..196 (the longest straight, 344 m)', ribbons: ['severn'], evidence: `${T}:576, 793` },
  { name: 'North Civic Loop ("Thames North Civic Loop")', axis: 'east-west', centre: { x1: -160, z1: -148, x2: -96.5, z2: -148 }, rect: { xMin: -160, xMax: -96.5, zMin: -155.2, zMax: -140.8 }, width: 14.4,
    surface: 'macadam', onCircuit: 'yes, x -152..-104', ribbons: ['north-civic'], evidence: `${T}:579, 796` },
  { name: 'Thames Street', axis: 'north-south', centre: { x1: -104, z1: -156, x2: -104, z2: 125 }, rect: { xMin: -111.5, xMax: -96.5, zMin: -156, zMax: 125 }, width: 15,
    surface: 'macadam (shingle-toned ribbon drawn z -156..110.8)', onCircuit: 'yes, z -148..0; z 0..125 is off the circuit (thames-south blockade at z 11.5)', ribbons: ['thames'],
    onIt: 'Troopers\' Memorial island at (-104, -134); level crossing at z -104; speed trap at z -117', evidence: `${T}:575, 792; ${W}:422-429` },
  { name: 'Tyne Street', axis: 'north-south', centre: { x1: -24, z1: -95, x2: -24, z2: 122 }, rect: { xMin: -30.8, xMax: -17.2, zMin: -95, zMax: 122 }, width: 13.6,
    surface: 'macadam (gravel where it meets Wansbeck)', onCircuit: 'no (blockades tyne-north z -11.5, tyne-south z 11.5, tyne-wansbeck z 107)', ribbons: ['tyne'], evidence: `${T}:573, 789` },
  { name: 'Itchen Street', axis: 'east-west', centre: { x1: -159, z1: -68, x2: 102, z2: -68 }, rect: { xMin: -159, xMax: 102, zMin: -74.8, zMax: -61.2 }, width: 13.6,
    surface: 'macadam', onCircuit: 'no (blockade itchen-east at x -91.5)', ribbons: ['itchen'], evidence: `${T}:574, 790` },
  { name: 'Wansbeck Street ("Wansbeck ridge", landmark "Wanbrow Coastal Terrace")', axis: 'east-west', centre: { x1: -160, z1: 118, x2: 102, z2: 118 }, rect: { xMin: -160, xMax: 102, zMin: 110.8, zMax: 125.2 }, width: 14.4,
    surface: 'gravel (the drawn ribbon uses the macadam material)', onCircuit: 'no (blockades thames-wansbeck, tyne-wansbeck, wansbeck-west at x -162)', ribbons: ['wansbeck'], evidence: `${T}:577, 794, 842` },
  { name: 'Harbour rail mud siding (yard strip, not a street)', axis: 'east-west', centre: { x1: 12, z1: -53.25, x2: 86, z2: -53.25 }, rect: { xMin: 12, xMax: 86, zMin: -61.5, zMax: -45 }, width: 16.5,
    surface: 'mud', onCircuit: 'no', ribbons: ['rail-mud-siding'], evidence: `${T}:582, 797-814` },
];
const loop = [[-104, 0], [95, 0], [95, 196], [-152, 196], [-152, -148], [-104, -148]]; // terrain.ts:14-21
const perimeter = loop.reduce((s, [x, z], i) => { const [x2, z2] = loop[(i + 1) % loop.length]; return s + Math.hypot(x2 - x, z2 - z); }, 0);
const circuit = {
  loopPoints: loop.map(([x, z], i) => ({ x, z, label: ['Turn 6 exit onto Harbour St', 'Turn 1 onto Quay Esplanade', 'Turn 2: Cape Wanbrow Coastal Climb Summit', 'Turn 3: Cape Wanbrow Summit Ridge West', 'Turn 4: Severn St North', 'Turn 5: Thames North Civic Loop'][i] })),
  boundingRect: { xMin: -152, xMax: 95, zMin: -148, zMax: 196, widthEW: 247, lengthNS: 344 },
  polygonPerimeterM: perimeter,
  lengthWithCornerFilletsM_computed: r2(perimeter - 6 * (2 * 8 - (Math.PI * 8) / 2)),
  cornerRadiusM: 8,
  checkpoints: [
    { label: 'Start / Finish (Harbour St)', x: -56, z: 0, radius: 11 }, { label: 'Sector 1 (Cape Wanbrow Climb)', x: 95, z: 152, radius: 14 },
    { label: 'Sector 2 (Cape Wanbrow Summit Ridge)', x: -28, z: 196, radius: 14 }, { label: 'Sector 3 (Thames North Speed Trap)', x: -128, z: -148, radius: 14 },
  ],
  evidence: `${T}:14-28; src/sim/circuitPath.ts:57 (radius 8, all six corners are right angles)`,
};

// ---------------------------------------------------------------- buildings (oamaruWorld.ts:2502-2934)
const B = (line, title, x, z, w, d, floors, facing, variant, group) => ({ line, title, x, z, w, d, floors, facing, variant, group });
const specs = [
  B(2504, 'Loan & Mercantile', -2, -24, 20, 24, 2, 'south', 'corinthian-temple', 'Harbour St North Arcade'),
  B(2516, 'Connell & Clowes', 22, -24, 24, 24, 3, 'south', 'grain-hoist', 'Harbour St North Arcade'),
  B(2529, 'A. H. Maude', 48, -24, 22, 24, 2, 'south', 'greek-revival', 'Harbour St North Arcade'),
  B(2540, 'Oamaru Harbour Board', 72, -24, 22, 24, 2, 'south', 'venetian-gothic', 'Harbour St North Arcade'),
  B(2553, 'Dalgety, Rattray & Co.', 0, 25, 22, 26, 2, 'north', 'greek-revival', 'Harbour St South Arcade'),
  B(2564, 'TIMBER & IRONMONGERY', 24, 25, 22, 26, 2, 'north', 'carriage-arch', 'Harbour St South Arcade'),
  B(2576, 'SEED & PRODUCE STORE', 49, 25, 24, 26, 3, 'north', 'grain-hoist', 'Harbour St South Arcade'),
  B(2587, 'PRIVATE HOTEL', 73, 25, 20, 26, 2, 'north', 'italianate-verandah', 'Harbour St South Arcade'),
  B(2600, 'Criterion Hotel', -48, 23, 23, 22, 3, 'north', 'italianate-verandah', 'Criterion & South-West Block'),
  B(2612, 'LIVERY & BAIT STABLES', -76, 24, 28, 24, 2, 'north', 'carriage-arch', 'Criterion & South-West Block'),
  B(2623, 'Union Bank of Australia', -49, -24, 24, 24, 2, 'south', 'greek-revival', 'North-West Whitestone Block'),
  B(2636, 'Bank of New South Wales', -82, -48, 20, 22, 2, 'west', 'portico-palazzo', 'North-West Whitestone Block'),
  B(2649, 'Chief Post Office', -126, -20, 20, 22, 2, 'east', 'clocktower-civic', 'Thames-Severn Civic Block'),
  B(2661, 'Oamaru Town Hall & Opera House', -126, 18, 22, 24, 3, 'east', 'corinthian-temple', 'Thames-Severn Civic Block'),
  B(2673, 'Oamaru Courthouse', -128, 52, 20, 24, 2, 'west', 'portico-palazzo', 'Thames-Severn Civic Block'),
  B(2685, 'Oamaru Athenaeum', -128, 84, 20, 24, 2, 'west', 'greek-revival', 'Thames-Severn Civic Block'),
  B(2697, 'COASTAL RESIDENCE', 47, 92, 22, 20, 2, 'south', 'italianate-verandah', 'Harbour St South Block (Wansbeck side)'),
  B(2709, 'WOOL & SKIN STORE', -54, 92, 22, 20, 2, 'south', 'greek-revival', 'Criterion & South-West Block (Wansbeck side)'),
  B(2721, 'FELLMONGERY & WOOL', -76, -24, 24, 22, 2, 'south', 'italianate-verandah', 'North-West Whitestone Block'),
  B(2733, 'Bank of New Zealand', -52, -48, 24, 20, 2, 'north', 'greek-revival', 'North-West Whitestone Block'),
  B(2744, 'IRON FOUNDRY & FORGE', -2, -47, 20, 20, 2, 'north', 'carriage-arch', 'Harbour St North Arcade (Itchen side)'),
  B(2756, 'National Bank', -82, 55, 24, 20, 2, 'west', 'venetian-gothic', 'Criterion & South-West Block'),
  B(2768, 'Queen\u2019s Hotel', -82, 87, 22, 20, 2, 'west', 'italianate-verandah', 'Criterion & South-West Block'),
  B(2780, 'Oamaru Mail', -47, 56, 24, 20, 2, 'east', 'grain-hoist', 'Criterion & South-West Block'),
  B(2791, 'Neill Brothers', 0, 56, 24, 20, 2, 'west', 'corinthian-temple', 'Harbour St South Block'),
  B(2803, 'CUSTOMS BOND STORE', 73, 56, 22, 20, 2, 'east', 'grain-hoist', 'Harbour St South Block'),
  B(2815, "SAILORS' READING ROOM", 73, 84, 20, 20, 2, 'east', 'greek-revival', 'Harbour St South Block'),
  B(2826, 'Star & Garter', -127, -48, 20, 20, 2, 'north', 'greek-revival', 'Thames-Severn Civic Block'),
  B(2839, 'J. G. Flett', -78, -89, 24, 20, 2, 'south', 'greek-revival', 'Itchen North-West Terrace'),
  B(2850, 'FLOUR & GRAIN DEPOT', -50, -89, 24, 20, 2, 'south', 'venetian-gothic', 'Itchen North-West Terrace'),
  B(2862, 'CHAMBERS & OFFICES', 14, -89, 24, 20, 2, 'south', 'portico-palazzo', 'Itchen North-East Terrace'),
  B(2874, 'N.Z. Elevator Company', 44, -89, 24, 20, 3, 'south', 'grain-hoist', 'Itchen North-East Terrace'),
  B(2886, 'STONE RESIDENCE', -173, -30, 22, 20, 2, 'east', 'italianate-verandah', 'Severn St West Terrace'),
  B(2898, 'STONE HALL', -173, 18, 24, 20, 2, 'east', 'corinthian-temple', 'Severn St West Terrace'),
  B(2910, 'SPORTS PAVILION', -173, 64, 24, 20, 2, 'east', 'greek-revival', 'Severn St West Terrace'),
  B(2921, 'STEAM FLOUR MILL', -77, -124, 26, 22, 3, 'west', 'grain-hoist', 'Steam Flour Mill'),
];
function fronts(b, rect) {
  const f = b.facing;
  const fx = f === 'east' ? rect.xMax : f === 'west' ? rect.xMin : b.x;
  const fz = f === 'south' ? rect.zMax : f === 'north' ? rect.zMin : b.z;
  let street = '?';
  if (f === 'south' || f === 'north') {
    if (Math.abs(fz) < 15) street = `Harbour Street (${fz < 0 ? 'north' : 'south'} side)`;
    else if (fz > 95) street = 'Wansbeck Street (north side, set back 8.8 m from the road edge at z 110.8)';
    else if (fz < -75) street = 'Itchen Street (north side)';
    else street = 'Itchen Street (south side)';
  } else {
    if (fx < -160) street = 'Severn Street (west side)';
    else if (fx < -135) street = 'Severn Street (east side)';
    else if (fx < -112) street = 'Thames Street (west side)';
    else if (fx < -85) street = b.z < -100 ? 'Thames Street north (east side)' : 'Thames Street (east side)';
    else if (fx < -31) street = 'Tyne Street (west side)';
    else if (fx < 0) street = 'Tyne Street (east side)';
    else street = 'Quay road (west side)';
  }
  return { frontFaceAt: f === 'east' || f === 'west' ? { x: fx } : { z: fz }, street };
}
const FLOOR_H = 4.15; // oamaruWorld.ts:2951
const FRIEZE = 1.76; // :2954
const facadeBuildings = specs.map((b, i) => {
  const ew = b.facing === 'east' || b.facing === 'west';
  const xExt = ew ? b.d : b.w;
  const zExt = ew ? b.w : b.d;
  const rect = { xMin: b.x - xExt / 2, xMax: b.x + xExt / 2, zMin: b.z - zExt / 2, zMax: b.z + zExt / 2 };
  const facadeTop = b.floors * FLOOR_H + FRIEZE;
  const parapetH = /Criterion|Opera House/.test(b.title) ? 1.24 : 1.02; // :3174
  const f = fronts(b, rect);
  const out = {
    index: i, name: b.title, x: b.x, z: b.z, width: b.w, depth: b.d, floors: b.floors, facing: b.facing, variant: b.variant,
    footprintRect_computed: rect,
    heightToParapetTop_computed: r2(facadeTop + 0.62 + parapetH),
    heightToRoofApex_computed: r2(facadeTop + 1.88 + 2.75 / 2),
    fronts: f.street, frontFaceAt: f.frontFaceAt, colliderBlock: b.group, file: `${W}:${b.line}`,
  };
  if (b.variant === 'clocktower-civic') out.clockTowerSpireTop_computed = r2(facadeTop + 9.5 + 3.8 / 2);
  return out;
});
const allRects = facadeBuildings.map((b) => b.footprintRect_computed);
const bbox = {
  xMin: Math.min(...allRects.map((r) => r.xMin)), xMax: Math.max(...allRects.map((r) => r.xMax)),
  zMin: Math.min(...allRects.map((r) => r.zMin)), zMax: Math.max(...allRects.map((r) => r.zMax)),
};

const shopSlots = [
  ['E1a', 'east', -36, -25, 3.6, 'N. M. Hood', 'Tailor'], ['E1b', 'east', -25, -14, 3.6, "J. M'Diarmid", 'Boot Manufacturer'],
  ['E2', 'east', 36.5, 42.5, 8, "Thorne's", 'Confectioner'], ['E3', 'east', 67.5, 75.5, 8, 'F. G. Marshall', 'Jeweller'],
  ['E4', 'east', 98.5, 105, 8, "Perks'", 'Fishmonger'], ['W1', 'west', -37.5, -30.5, 8, 'W. A. Dimick', 'Saddlery and Horse Covers'],
  ['W2', 'west', 30.8, 41.5, 8, 'Opera Hairdressing Saloon', 'Tonsorial Artist'], ['W3', 'west', 62.5, 71.2, 8, "D. Simpson's", 'Furniture, Toys, Prams'],
  ['W4', 'west', 94.5, 104.8, 8, "M'Kenzie's", 'Cycles'],
].map(([id, side, zMin, zMax, depthM, name, trade]) => {
  const frontX = side === 'east' ? -92 : -115;
  const backX = side === 'east' ? frontX + depthM : frontX - depthM;
  return {
    id, name, trade, side: `${side} side of Thames Street`, frontWallX: frontX,
    bodyRect_computed: { xMin: Math.min(frontX, backX), xMax: Math.max(frontX, backX), zMin, zMax },
    x_computed: (frontX + backX) / 2, z_computed: (zMin + zMax) / 2, width: r2(zMax - zMin), depth: depthM, parapetTopM: 5.1, roofM: 4.7,
    verandaReachesX_computed: side === 'east' ? -96.46 : -111.54, fronts: 'Thames Street', file: 'src/sim/shopfrontPlan.ts:82-92 (SHOPFRONT_SLOTS), :95-105 (SHOP_OCCUPANTS)',
  };
});

const colliderBlocks = [
  ['North-West Whitestone Block', -94, -36, -58, -11], ['Harbour St North Arcade', -12, 84, -58, -11],
  ['Criterion & South-West Block', -94, -36, 11, 106], ['Harbour St South Block', -12, 84, 11, 106],
  ['Thames\u2013Severn Civic Block', -142, -114, -58, 106], ['Itchen North-West Terrace', -94, -36, -102, -77],
  ['Itchen North-East Terrace', -12, 84, -102, -77], ['Severn St West Terrace', -186, -161, -58, 96],
  ['Steam Flour Mill', -92, -62, -136, -112], ['Cape Wanbrow Signal Station Compound', 28, 56, 162, 186],
].map(([label, minX, maxX, minZ, maxZ]) => ({ label, minX, maxX, minZ, maxZ, widthEW: maxX - minX, depthNS: maxZ - minZ }));

// ---------------------------------------------------------------- boundary fence posts (boundaryFence.ts:29-74)
const fenceLine = [[104, FENCE.north], [FENCE.west, FENCE.north], [FENCE.west, FENCE.south], [104, FENCE.south]];
let fencePosts = 0;
const fenceSegs = [];
for (let s = 0; s < 3; s++) {
  const [ax, az] = fenceLine[s];
  const [bx, bz] = fenceLine[s + 1];
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(len / 3));
  const last = s === 2 ? n : n - 1;
  fencePosts += last + 1;
  fenceSegs.push({ side: ['north', 'west', 'south'][s], from: { x: ax, z: az }, to: { x: bx, z: bz }, lengthM: r2(len), posts: last + 1 });
}

// ---------------------------------------------------------------- lamps (oamaruWorld.ts:4361-4371)
const lamps = [];
for (let lx = -90; lx <= 85; lx += 30) lamps.push([lx, -8.8], [lx, 8.8]);
for (let lz = -135; lz <= 105; lz += 32) lamps.push([-112.5, lz], [-143.5, lz], [87.5, lz]);
for (let lx = -135; lx <= 75; lx += 35) lamps.push([lx, 109.5], [lx, 187.5]);

// ---------------------------------------------------------------- breakwater (oamaruWorld.ts:1665-1691)
const bwYaw = Math.atan2(101, -70);
const bwDir = [Math.sin(bwYaw), Math.cos(bwYaw)];
const bwEnd = (l) => ({ x: r2(155.5 + bwDir[0] * l), z: r2(91 + bwDir[1] * l) });

// ---------------------------------------------------------------- PR 92 (countryside.ts on origin/claude/project-thread-5na05k)
const INNER = { minX: -247, minZ: -248, maxZ: 296 };
const REACH = 480;
const gridLines = (from, to, step) => { const n = Math.max(1, Math.round(Math.abs(to - from) / step)); const o = []; for (let i = 0; i <= n; i++) o.push(from + ((to - from) * i) / n); return o; };
const uniq = (v) => [...v].sort((a, b) => a - b).filter((x, i, all) => i === 0 || Math.abs(x - all[i - 1]) > 1e-6);
const xs = uniq([...gridLines(INNER.minX - REACH, INNER.minX, 48), ...gridLines(INNER.minX, 105, 44), -107.5, -100.5]);
const zs = uniq([...gridLines(INNER.minZ - REACH, INNER.minZ, 48), ...gridLines(INNER.minZ, INNER.maxZ, 34), ...gridLines(INNER.maxZ, INNER.maxZ + REACH, 48), 114.5, 121.5]);
const cellCount = { pasture: 0, stubble: 0, rough: 0, road: 0 };
for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
  const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
  if (cx > INNER.minX && cz > INNER.minZ && cz < INNER.maxZ) continue;
  const northRoad = Math.abs(xs[i] - -107.5) < 1e-6 && zs[j + 1] <= INNER.minZ + 1e-6;
  const inlandRoad = Math.abs(zs[j] - 114.5) < 1e-6 && xs[i + 1] <= INNER.minX + 1e-6;
  let kind = 'road';
  if (!northRoad && !inlandRoad) { const a = Math.floor(i / 2); const pick = (((a * 7 + j * 13 + (a ^ j) * 5) % 9) + 9) % 9; kind = pick < 5 ? 'pasture' : pick < 7 ? 'stubble' : 'rough'; }
  cellCount[kind]++;
}
const FW = -191.8, FN = -173.8, FS = 223.8, BW = -246, BN = -247, BS = 295, NRW = -109, NRE = -99, IRN = 113, IRS = 123, FAR_END = 170;
const prFences = [
  ['n-road-west', NRW, FN - 0.3, NRW, BN - FAR_END], ['n-road-east', NRE, FN - 0.3, NRE, BN - FAR_END],
  ['n-corner-north', FW, FN - 0.3, FW, BN], ['n-corner-west', FW - 0.3, FN, BW, FN], ['n-track', -147, FN - 0.3, -147, BN],
  ['n-a', -50, FN - 0.3, -50, BN], ['n-b', 12, FN - 0.3, 12, BN], ['n-back-west', BW, BN, NRW, BN], ['n-back-east', NRE, BN, 100, BN],
  ['w-road-north', FW - 0.3, IRN, BW - FAR_END, IRN], ['w-road-south', FW - 0.3, IRS, BW - FAR_END, IRS], ['w-a', FW - 0.3, -110, BW, -110],
  ['w-b', FW - 0.3, -2, BW, -2], ['w-c', FW - 0.3, 50, BW, 50], ['w-d', FW - 0.3, 180, BW, 180], ['w-back-north', BW, BN, BW, IRN],
  ['w-back-south', BW, IRS, BW, BS], ['s-corner-west', FW - 0.3, FS, BW, FS], ['s-corner-south', FW, FS + 0.3, FW, BS],
  ['s-a', -110, FS + 0.3, -110, BS], ['s-b', -30, FS + 0.3, -30, BS], ['s-c', 40, FS + 0.3, 40, BS], ['s-back', BW, BS, 100, BS],
];
const distDrivable = (x, z) => Math.hypot(Math.max(WORLD_EDGE.minX - x, 0, x - WORLD_EDGE.maxX), Math.max(WORLD_EDGE.minZ - z, 0, z - WORLD_EDGE.maxZ));
let prPosts = 0, prWired = 0, prFenceLen = 0;
const prFenceRows = prFences.map(([id, ax, az, bx, bz]) => {
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(len / 3));
  let wired = 0;
  for (let i = 0; i < n; i++) { const tm = (i + 0.5) / n; if (distDrivable(ax + (bx - ax) * tm, az + (bz - az) * tm) <= 45) wired++; }
  prPosts += n + 1; prWired += wired; prFenceLen += len;
  return { id, ax: r2(ax), az: r2(az), bx: r2(bx), bz: r2(bz), lengthM: r2(len), posts: n + 1, wiredSpans: wired };
});
const prHedges = [
  ['north-road-west', NRW - 1.1, -236, NRW - 1.1, -247], ['north-road-east', NRE + 1.1, -178, NRE + 1.1, -186], ['north-road-far', NRE + 1.1, -262, NRE + 1.1, -310],
  ['inland-road-north', -226, IRN - 1.1, -246, IRN - 1.1], ['inland-road-south', -196, IRS + 1.1, -206, IRS + 1.1], ['inland-road-far', -262, IRS + 1.1, -318, IRS + 1.1],
].map(([id, ax, az, bx, bz]) => { const len = Math.hypot(bx - ax, bz - az); return { id, ax: r2(ax), az: r2(az), bx: r2(bx), bz: r2(bz), lengthM: r2(len), bushes: Math.max(1, Math.round(len / 1.3)) + 1 }; });
const prHouses = [
  ['north-1', -119, -186, 1, 6.2, 8.4, 2.9, 'cream', 'redOxide', true], ['north-2', -89, -198, 1, 6, 7.8, 2.9, 'fawn', 'iron', true],
  ['north-3', -119, -210, 1, 6.4, 8.8, 3, 'paleGreen', 'redOxide', true], ['north-4', -89, -226, 1, 5.8, 7.4, 2.8, 'cream', 'iron', true],
  ['inland-1', -204, 104, 0, 8.4, 6.2, 2.9, 'fawn', 'redOxide', true], ['inland-2', -222, 132, 0, 7.8, 6, 2.9, 'cream', 'iron', true],
  ['inland-3', -240, 104, 0, 8, 5.8, 2.8, 'paleGreen', 'iron', true], ['homestead', -160, -236, 0, 10.5, 6.8, 3, 'cream', 'redOxide', true],
  ['homestead-shed', -141, -239, 1, 5, 8, 2.6, 'fawn', 'iron', false],
].map(([id, x, z, ridgeNorthSouth, w, d, wallH, wall, roof, chimney]) => ({ id, x, z, w_eastWest: w, d_northSouth: d, wallH, ridgeNorthSouth, wall, roof, chimney }));

// ---------------------------------------------------------------- assemble
const inv = {
  meta: {
    repo: '/home/user/oamaru_ford_t', mainCommit: '300474e', pr92Branch: 'origin/claude/project-thread-5na05k (head 868748c)', units: 'metres',
    howMade: 'Tables copied by hand from the code read in full (oamaruWorld.ts 1-5031, terrain.ts 1-1153, historicalBuildings.ts, shopfrontPlan.ts, boundaryFence.ts, roadIslands.ts, troopersMemorial.ts; railway.ts 1-140, harbourRail.ts 18-50, waterSurface.ts, outdoorSky.ts and OamaruViewport.tsx by grep). Fields ending _computed, and every count, are worked out by /tmp/world-plan/build_inventory.mjs from those tables; nothing was run from the repo (no node_modules).',
  },
  axes: {
    convention: 'Right-handed three.js, y up. +x = east (towards the harbour and the sea), -x = west (inland). -z = north, +z = south (Cape Wanbrow). Ground is the x-z plane.',
    origin: 'x 0, z 0 is the centre line of Harbour Street, 56 m east of the start/finish arch (x -56) and 104 m east of the Thames St corner: between Loan & Mercantile (x -2) and Dalgety (x 0). Not the centre of the ground mesh, which is (-15, 24).',
    sea: 'East. Every terrain sample with x > 107 is water (seabed y -1.35; water surface y -1.3) at every z; the seawall promenade is x 103..108.',
    yDatum: 'Street level in the lower town is y 1.0 (+0.05 road); water surface y -1.3; wharf deck top y 1.075; promenade top y 1.45.',
    evidence: [
      'src/sim/railway.ts:11 "World axes: east is +x (harbour), north is -z."',
      'src/sim/troopersMemorial.ts:14 "World axes: east is +x, north is -z."',
      `${W}:647-650 footpath skirts: "South edge (+Z)", "North edge (-Z)", "East edge (+X)", "West edge (-X)"`,
      `${T}:778-785 x > 107 returns surface 'water', height -1.35; ${T}:279 HARBOUR_WATER_SURFACE_Y = -1.3`,
      `${T}:683 "Cape Wanbrow headland climb south of z = 60"; ${T}:678 "Gentle western terrace rise across Severn Street (-140..-200)"`,
      `${W}:2938-2945 a building 'facing: south' has yaw 0 (its front is local +z)`,
      'src/components/MinimapOverlay.tsx:76 compass uses atan2(dx, -dz): N is -z',
    ],
    contradictingComments: `${T}:282 and :307 and ${W}:1741 call the steamer side of Sumpter Wharf (z -7.2, the -z side) the "south face/edge"; by the axes above it is the north side. The numbers are unaffected.`,
  },
  extent: {
    groundMesh: {
      size: { widthEW: 480, depthNS: 560 }, centre: { x: -15, z: 24 }, bounds: GROUND, segments: { x: 240, z: 280 }, cellM: 2,
      tiles: '40 m tiles (DRAW_RULES.groundTileM), i.e. 12 x 14 = 168 tiles_computed', eastOf107: 'vertices with x > 107 are set to y -1.8 (seabed under the water plane); x 102..107 is tinted sand',
      evidence: `${W}:158-165, 192-200, 299-309; src/sim/render/drawBudget.ts:12`,
    },
    drivableBounds: {
      worldEdge: WORLD_EDGE, sizeEW: 370, sizeNS: 394,
      rule: 'physics.ts clamps the car to WORLD_EDGE as a solid stop; Rapier has four fixed walls just outside it (half-thickness 5 m, half-length 300 m).',
      landPart: 'x -190..~102.5 (seawall colliders start at x 102.5), z -172..222: about 292 x 394 m of land. East of the seawall the only drivable surface is Sumpter Wharf (x 103..168, |z| <= 7.2); off it the car falls in the harbour.',
      evidence: `${T}:333; src/sim/physics.ts:688-692; src/sim/contacts/rapierWorld.ts:196-206`,
    },
    boundaryFence: {
      line: fenceLine.map(([x, z]) => ({ x, z })), offsetOutsideWorldEdge: 1.8, postSpacing: 3, wireHeights: [0.22, 0.4, 0.58, 0.76, 0.93, 1.07],
      segments_computed: fenceSegs, posts_computed: fencePosts, eastSide: 'no fence (harbour); the two ends stop at x 104 at the seawall',
      gaps: 'none: no gate or opening for the streets, and none where the main line crosses it (at about (95, -173.8) and (-191.8, -104))',
      evidence: 'src/sim/boundaryFence.ts:10-14, 29-40, 43-74',
    },
    staticColliders: {
      buildingBlocks: colliderBlocks,
      seawalls: [{ label: 'North Harbour Seawall', minX: 102.5, maxX: 111, minZ: -170, maxZ: -7.2 }, { label: 'South Harbour Seawall', minX: 102.5, maxX: 111, minZ: 7.2, maxZ: 220 }],
      steamer: { label: 'Moored coastal steamer', minX: 129, maxX: 168, minZ: -16.71, maxZ: -7.75 },
      keeperHut: { minX: -93.6, maxX: -91.6, minZ: -109.7, maxZ: -107.7 }, troopersMemorial: { minX: -106.4, maxX: -101.6, minZ: -136.4, maxZ: -131.6 },
      blockades_raceOnly: [
        ['Sumpter Wharf Barricade', 103, 111, -9, 9], ['Quay North Carts', 87, 103, -17, -9], ['Tyne North Carts', -32, -16, -16, -9], ['Tyne South Carts', -32, -16, 9, 16],
        ['Tyne Wansbeck Barrier', -32, -16, 104, 111], ['Thames Wansbeck Barrier', -112, -96, 104, 111], ['Thames South Barrier', -112, -96, 9, 16], ['Itchen East Carts', -96, -88, -76, -60],
        ['Harbour West Carts', -119, -112, -9, 9], ['Wansbeck West Barrier', -168, -159, 110, 126], ['Quay Summit End Barrier', 87, 103, 204, 213], ['Severn Summit End Barrier', -161, -143, 204, 213],
        ['Thames North End Barrier', -112, -96, -166, -156], ['Severn North End Barrier', -161, -143, -166, -156],
      ].map(([label, minX, maxX, minZ, maxZ]) => ({ label, minX, maxX, minZ, maxZ })),
      blockadeNote: 'In Race all 14 are solid and close every way off the circuit. Outside Race only each blockade\'s parked dray is solid, so the side streets and the street ends are open and the car can drive on over grass to WORLD_EDGE.',
      evidence: `${T}:335-388, 448-459`,
    },
    waterPlane: {
      size: { widthEW: 260, depthNS: 560 }, centre: { x: 226, z: 24 }, y: -1.3,
      bounds_computed: { minX: 96, maxX: 356, minZ: -256, maxZ: 304 }, note: 'Same z span as the ground mesh; reaches 131 m east of the ground mesh end (x 225). West of x 107 it lies under the land.',
      evidence: 'src/sim/waterSurface.ts:159-168',
    },
    skyAndFog: {
      skyDome: 'unit sphere scaled to radius 400, re-centred on the camera every frame (src/sim/outdoorSky.ts:106-107; OamaruViewport.tsx:1957, 5632...)',
      fog: 'THREE.FogExp2, colour 0xcfd8dc, density 0.0042 by default; density changes with weather/light (0.015 quoted for snow/fog, "85 m visibility"). Height fog thins it above y 1 and thickens it below (heightFog.ts).',
      fogAtDefault_computed: [100, 200, 300, 400, 520].map((d) => ({ distanceM: d, fogFraction: r2(1 - Math.exp(-((0.0042 * d) ** 2))) })),
      evidence: 'src/components/OamaruViewport.tsx:714-716; src/sim/heightFog.ts:28-38',
    },
    camera: {
      near: 0.12, far: 520, fovDeg: '50 (46 in orbit); recording camera 56',
      note: 'Far plane 520 m against a 480 x 560 m ground: from the start line (-56, 0) the ground ends 199 m west, 281 m east, 256 m north, 304 m south, so the mesh edge is inside the far plane in every direction.',
      evidence: `src/components/OamaruViewport.tsx:725-730, 1603; ${W}:64-65 (WORLD_CAMERA_NEAR 0.12, WORLD_CAMERA_FAR 520)`,
    },
  },
  streets: { list: streets, roadRibbonSpecs: ribbons, circuit, count: 9, note: 'Nine streets/roads plus the mud siding strip. All are axis-aligned straight rectangles; there is no curved or diagonal road. Ribbon ids as in ROAD_RIBBON_SPECS (terrain.ts:569-583).' },
  footpaths: {
    rects: [
      [-94, -31.5, -12.2, -7.25, 'north'], [-16.5, 86, -12.2, -7.25, 'north'], [-94, -31.5, 7.25, 12.2, 'south'], [-16.5, 86, 7.25, 12.2, 'south'],
      [-115.2, -111.5, 10.8, 105, 'east'], [-96.5, -93.6, 10.8, 105, 'west'], [-143, -111.5, -77.6, -74.8, 'north'], [-96.5, -31.5, -77.6, -74.8, 'north'],
      [-143, -111.5, -61.2, -57.8, 'south'], [-96.5, -31.5, -61.2, -57.8, 'south'], [-144.8, -141.6, -58, 104, 'west'], [-161.6, -159.2, -58, 96, 'east'],
      [-115.2, -111.5, -140, -105.7, 'east'], [-96.5, -93.6, -140, -105.7, 'west'], [-115.2, -111.5, -102.3, -77.6, 'east'], [-96.5, -93.6, -102.3, -77.6, 'west'],
      [-115.2, -111.5, -57.8, -10.8, 'east'], [-96.5, -93.6, -57.8, -10.8, 'west'], [-16, 84, 185.8, 188.8, 'south'],
    ].map(([xMin, xMax, zMin, zMax, kerbEdge]) => ({ xMin, xMax, zMin, zMax, kerbEdge })),
    count: 19, raisedBy: 0.144,
    note: 'Footpaths exist on Harbour St (both sides), Thames St (both sides, z -140..105), Itchen St west of Tyne (both sides), Severn St (both sides, z -58..104/96) and one strip on the north side of the summit road. None on Tyne St, the Quay road, Wansbeck, Itchen east of Tyne or the North Civic Loop.',
    evidence: `${T}:585-615`,
  },
  buildings: {
    facadeBuildings, facadeCount: facadeBuildings.length,
    facadeBoundingRect_computed: bbox,
    heightRule: 'floor 4.15 m; wall top = floors x 4.15 + 1.76 (10.06 m for 2 floors, 14.21 m for 3); cornice +0.62; parapet 1.02 (1.24 Criterion and Opera House); hipped roof cone 2.75 high centred at wall top + 1.88. Chief Post Office clock tower: 4.6 m square, spire top about 21.5 m.',
    footprintRule: 'w is the street frontage, d the depth; for facing east/west the footprint is d (east-west) by w (north-south). Verandahs add 3.3-3.35 m in front where present.',
    veranda_shopfronts: shopSlots, shopfrontCount: shopSlots.length,
    otherStructures: [
      { name: 'Cape Wanbrow Signal Hut', x: 42, z: 174, width: 4.6, depth: 4.0, height: '2.75 wall + 1.35 gable', yawRad: r2(Math.PI * 0.88), fronts: 'north side of the summit road, 14.8 m back', file: `${W}:4085-4189` },
      { name: 'Cape Wanbrow Flag Shed', x: 34.5, z: 173.5, width: 3.2, depth: 2.5, height: '2.15 wall + 0.95 gable', file: `${W}:4192-4236` },
      { name: 'Cape Wanbrow Signal Flagstaff', x: 48.5, z: 173.2, width: 1.5, depth: 1.5, height: 12.05, file: `${W}:4239-4309` },
      { name: 'Signal Station notice board', x: 42, z: 179.2, width: 2.1, depth: 0.08, height: 1.81, file: `${W}:4312-4335` },
      { name: "Crossing keeper's hut", x: -92.6, z: -108.7, width: 1.9, depth: 1.9, fronts: 'east side of Thames St, just north of the main line', file: `${W}:1346-1360; src/sim/railway.ts:82` },
      { name: "Troopers' Memorial", x: -104, z: -134, width: 4.8, depth: 4.8, height: '12 x 0.75 = 9 m as drawn', fronts: 'middle of Thames St', file: `${W}:1362-1380; src/sim/troopersMemorial.ts:16-28` },
      { name: 'Start / Finish banner arch', x: -56, z: 0, width: 0.28, depth: 15.6, height: 6.2, note: 'posts at z -7.5 and 7.5; bunting at x -58.8 and -51.2', file: `${W}:907-1039` },
      { name: "Arthur's radiator standpipe and trough", x: -41.5, z: -7.9, width: 1.34, depth: 1.28, height: 1.4, fronts: 'Harbour St north kerb', file: `${W}:3969-4036; ${T}:30-36` },
      { name: 'Siding buffer stop west', x: 13.6, z: -52, file: `${W}:1384-1429` },
      { name: 'Sumpter Wharf buffer stop', x: 164.6, z: -3, file: `${W}:1384-1429` },
    ],
    colliderBlocks,
    totals: { facadeBuildings: facadeBuildings.length, shopfronts: shopSlots.length, smallBuildings: 3, note: '36 stone buildings + 9 single-storey Thames St shopfronts + signal hut, flag shed and keeper\'s hut = 48 roofed structures in the whole world. No church, school, station, houses or sheds otherwise.' },
    generatedBy: 'One literal table (buildings: BuildingSpec[], oamaruWorld.ts:2502-2934) drawn by buildHistoricalFacade(); no loop generates buildings. Shopfronts from SHOPFRONT_SLOTS.',
    mismatches: [
      'Steam Flour Mill: drawn footprint x -88..-66, z -137..-111 (facing west, w 26, d 22); its collider is x -92..-62, z -136..-112.',
      'COASTAL RESIDENCE and WOOL & SKIN STORE face south to Wansbeck with their fronts at z 102, 8.8 m short of the road edge (z 110.8); the block collider ends at z 106.',
      'The blocks have large empty interiors: e.g. Harbour St South Block (x -12..84, z 11..106) holds 8 buildings around its rim and nothing between z 38 and 46 or behind them.',
    ],
  },
  landmarks: {
    plaques: [
      ['criterion-hotel', 'Criterion Hotel', -48, 23], ['loan-mercantile', 'NZ Loan & Mercantile Agency', -2, -24], ['connell-clowes', 'Connell & Clowes', 22, -24],
      ['harbour-board', 'Oamaru Harbour Board Offices', 72, -24], ['bank-of-nsw', 'Bank of New South Wales', -82, -48], ['chief-post-office', 'Oamaru Chief Post Office', -126, -20],
      ['oamaru-opera-house', 'Oamaru Town Hall and Opera House', -126, 18], ['oamaru-courthouse', 'Oamaru Courthouse', -128, 52], ['bank-of-nz', 'Bank of New Zealand', -52, -48],
      ['union-bank', 'Union Bank of Australia', -49, -24], ['seed-produce-store', 'Seed & Produce Store', 49, 25], ['timber-ironmongery', 'Timber & Ironmongery', 24, 25],
      ['private-hotel', 'Private Hotel', 73, 25], ['fellmongery-wool', 'Fellmongery & Wool Store', -76, -24], ['star-garter-inn', 'Star & Garter', -127, -48],
      ['chambers-offices', 'Chambers & Offices', 14, -89], ['stone-hall', 'Stone Hall', -173, 18], ['customs-bond-store', 'Customs Bond Store', 73, 56],
      ['cape-wanbrow-lookout', 'Cape Wanbrow Signal Station', 42, 174], ['steam-flour-mill', 'Steam Flour Mill', -77, -124],
      ['thames-level-crossing', 'Thames Street Level Crossing', -92.6, -108.7], ['troopers-memorial', "Troopers' Memorial", -104, -134],
    ].map(([id, name, x, z]) => ({ id, name, x, z })),
    plaqueCount: 22,
    plaqueNote: 'OAMARU_HISTORICAL_BUILDINGS has 22 entries (AGENTS.md says 20). Each also has approachX/approachZ/approachYaw on the nearest street. src/sim/historicalBuildings.ts:4-445.',
    mapLandmarks: [
      ['harbour-st', 'Harbour Street', 24, 0, 26], ['criterion', 'Criterion Hotel', -48, 14, 20], ['connell-clowes', 'Connell & Clowes', 22, -8, 18], ['harbour-board', 'Oamaru Harbour Board', 82, -4, 20],
      ['wanbrow-grade', 'Cape Wanbrow Hill Climb', 95, 150, 34], ['wanbrow-lookout', 'Cape Wanbrow Signal Station', 20, 196, 40], ['wansbeck-ridge', 'Wanbrow Coastal Terrace', -24, 118, 34],
      ['severn-courthouse', 'Severn St & Oamaru Courthouse', -152, 20, 34], ['bank-of-nsw', 'Bank of New South Wales', -104, -48, 22], ['thames-north-speed-trap', 'Thames North Speed Trap', -104, -120, 28],
      ['troopers-memorial', "Troopers' Memorial", -104, -134, 12],
    ].map(([id, name, x, z, radius]) => ({ id, name, x, z, radius })),
    mapLandmarksEvidence: `${T}:75-164 (OAMARU_LANDMARKS)`,
    points: {
      radiatorStandpipe: { x: -41.5, z: -7.9 }, speedTrap: { x: -104, z: -117, radius: 15, limitMph: 22, constable: { x: -96.2, z: -117 } },
      keeperRest: { x: -94.9, z: -107.4 }, keeperPost: { x: -96.9, z: -107.4 }, evidence: `${T}:30-46; src/sim/railway.ts:82-85`,
    },
  },
  railway: {
    mainLine: {
      segments: [
        { kind: 'line', from: { x: 30, z: -198 }, to: { x: 75, z: -198 } }, { kind: 'arc', centre: { x: 75, z: -178 }, r: 20, to: { x: 95, z: -178 } },
        { kind: 'line', from: { x: 95, z: -178 }, to: { x: 95, z: -129 }, note: 'along the reclaimed land by the seawall' }, { kind: 'arc', centre: { x: 70, z: -129 }, r: 25, to: { x: 70, z: -104 } },
        { kind: 'line', from: { x: 70, z: -104 }, to: { x: -196, z: -104 }, note: 'behind the Itchen terrace; level crossings at Thames (x -104) and Severn (x -152)' },
        { kind: 'arc', centre: { x: -196, z: -74 }, r: 30, to: { x: -226, z: -74 } }, { kind: 'line', from: { x: -226, z: -74 }, to: { x: -226, z: -20 } },
      ],
      lengthM_computed: r2(45 + (Math.PI / 2) * 20 + 49 + (Math.PI / 2) * 25 + 266 + (Math.PI / 2) * 30 + 54),
      ends: 'north-east end (30, -198) "station side", 26 m outside the north edge; west end (-226, -20), 36 m outside the west edge. Both ends are just track stopping on the grass, each screened by a macrocarpa shelter belt. No station, platform, signal, shed or yard is built.',
      evidence: 'src/sim/railway.ts:20-33',
    },
    harbourLink: { from: { x: 95, z: -140 }, sCurveTo_computed: { x: 100.5, z: r2(-140 + 2 * 40 * Math.sin(Math.acos(1 - 5.5 / 80))) }, to: { x: 100.5, z: -35.5 }, evidence: 'src/sim/railway.ts:35-42' },
    harbourLine: {
      segments: [
        { kind: 'line', from: { x: 14, z: -52 }, to: { x: 84, z: -52 }, note: 'old siding on the mud strip' }, { kind: 'arc', centre: { x: 84, z: -35.5 }, r: 16.5, to: { x: 100.5, z: -35.5 } },
        { kind: 'line', from: { x: 100.5, z: -35.5 }, to: { x: 100.5, z: -10 }, note: 'street running in the quay setts' }, { kind: 'arc', centre: { x: 107.5, z: -10 }, r: 7, to: { x: 107.5, z: -3 } },
        { kind: 'line', from: { x: 107.5, z: -3 }, to: { x: 164, z: -3 }, note: 'along Sumpter Wharf to the buffer at x 164.6' },
      ],
      evidence: 'src/sim/harbourRail.ts:25-50',
    },
    levelCrossings: [{ id: 'thames', x: -104, z: -104, carriagewayHalf: 7.5, halfWidth: 12 }, { id: 'severn', x: -152, z: -104, carriagewayHalf: 7.2, halfWidth: 9.5 }],
    gauge: 1.067, rollingStock: 'one F class 0-6-0 tank + three L wagons on the harbour line; the same consist reused on the main line',
  },
  countryside: {
    summary: 'On main there is no countryside as such: outside the streets and blocks the ground is one grass heightfield with tussock clumps, 20 lone tree cards, two shelter belts and the boundary fence. No paddocks, hedges, gorse, gates, farm buildings, creek or stream, beach, or backdrop hills.',
    terrainHeight: {
      formula: 'y = 1.0  + 2.2*smoothstep(-128,-195,x) [x < -128, western terrace]  + smoothstep(60,125,z)*(1.8 + 3.8*smoothstep(-140,102,x)) [z > 60, Wanbrow slope]  + 6.4*smoothstep(122,198,z)*(0.52 + 0.48*smoothstep(-160,102,x)) [z > 122, summit]  + 5.2*smoothstep(-160,-230,z) [z < -160, northern rise].  Roads +0.05 (gravel +0.045); open grass adds sin(0.08x)*cos(0.08z)*0.25 blended in 0.5..6.5 m from anything built. x > 107: -1.35 (sea).',
      flatBeyond: 'Every term saturates inside the mesh: beyond x -195, z 198 and z -230 the ground is a level plateau (plus the 0.25 m ripple) to the mesh edge.',
      maxLand_computed: { baseDatumY: r2(maxLand.h), firstReachedAt: { x: maxLand.x, z: maxLand.z }, note: 'the highest ground is the south-east plateau z >= 198, x 102..107 (Cape Wanbrow above the sea); 12 m above the lower town' },
      steepestOnQuayClimb_computed: { gradePercent: r2(steepest.g * 100), atZ: steepest.z, averagePercent_z60to198: r2(((baseHeight(95, 198) - baseHeight(95, 60)) / 138) * 100) },
      samples_computed: heightSamples,
      evidence: `${T}:461-464, 675-700, 895-902`,
    },
    capeWanbrow: 'Not a headland in the model: it is the southern third of the same rectangle (z 60..304), a slope rising south and east to 13 m, with Wansbeck St at z 118 and the summit road at z 196. The sea is only to the east (x > 107); there is no sea south of the cape and no cliff other than the 5 m wide seawall strip.',
    trees: {
      loneCards: [[-190, -45], [-192, -10], [-190, 30], [-192, 72], [-174, 110], [76, 134], [42, 136], [-12, 138], [-65, 136], [-125, 136], [112, 108], [115, 78], [58, -110], [18, -114], [-55, -110], [-48, -118], [78, -116], [-172, -84], [-172, 145], [108, 135]].map(([x, z], i) => ({ x, z, kind: i % 2 === 0 ? 'cabbage tree card 3.6 x 7.2' : 'macrocarpa card 10.4 x 5.2' })),
      loneCount: 20,
      shelterBelts: [
        { where: 'west, outside the fence', x: -196.5, zFrom: -98, zTo: -18, stepM: 8, trees: 11, kind: 'macrocarpa card' },
        { where: 'north, outside the fence', z: -184, xFrom: 22, xTo: 86, stepM: 8, trees: 9, kind: 'macrocarpa card' },
      ],
      streetSaplingsInGuards: { count: 34, where: 'Thames St kerbs x -112.1 and -95.9 (z -56..86, 20 trees), Harbour St kerbs z -7.9 and 7.9 (x -82..62, 14 trees)', evidence: `${T}:246-253` },
      oddities: 'Tree cards at (112, 108), (115, 78) and (108, 135) stand east of x 107, i.e. in the sea (ground y -1.8 there). Cards at x -192 are 0.2 m outside the fence line (x -191.8).',
      evidence: `${W}:4480-4492, 4512-4549`,
    },
    tussock: {
      regions: [
        { xMin: -138, xMax: 82, zMin: 130, zMax: 182, clusters: 26, where: 'Wanbrow hillside between Wansbeck and the summit road' },
        { xMin: -152, xMax: 86, zMin: 206, zMax: 232, clusters: 18, where: 'south of the summit road, across the south fence' },
        { xMin: -12, xMax: 78, zMin: 72, zMax: 106, clusters: 12, where: 'inside Harbour St South Block' },
        { xMin: -170, xMax: 82, zMin: -208, zMax: -162, clusters: 18, where: 'northern paddocks, across the north fence' },
        { xMin: -46, xMax: 80, zMin: -142, zMax: -80, clusters: 16, where: 'north of Itchen terrace, railway corridor' },
        { xMin: -216, xMax: -166, zMin: -148, zMax: 198, clusters: 22, where: 'west of Severn St, across the west fence' },
      ],
      maxClusters: 112, clumpsPerCluster: '2-5, seeded; kept >= 0.55 m off roads, footpaths, colliders and the railway', exactCount: 'not computed (needs the terrain sampler)', evidence: `${W}:4714-4764`,
    },
    fences: 'Only the boundary fence (see extent.boundaryFence). No paddock fences on main.',
    hedgesGorse: 'not present on main',
    paddocks: 'not present as objects (the word appears only in comments on the tussock regions)',
    creekOrStream: 'not present',
    beachShore: 'not present: the land ends at the vertical seawall (x 103..108, top y 1.45, 3.6 m thick) for the whole length z -172.5..222.5; ground vertices x 102..107 are tinted sand colour only',
    seawallPromenade: { xMin: 103, xMax: 108, zMin: -172.5, zMax: 222.5, topY: 1.45, opening: 'wharf mouth z -7.2..7.2', evidence: `${T}:507-544; ${W}:1641-1662` },
    sumpterWharf: { xMin: 103, xMax: 168, zMin: -7.2, zMax: 7.2, topY: 1.075, pilings: 22, bollards: [[124.5, -6.75], [139, -6.75], [152, -6.75], [167.2, -6.75]], evidence: `${T}:262-273, 308-310; ${W}:1702-1738` },
    otherWharves: 'not present (one wharf only)',
    steamer: { x: 148, z: -12.23, lengthM: 45, halfBeam: 4.48, lies: 'alongside the -z (north) face of Sumpter Wharf, bow to the east', evidence: `${T}:286-305` },
    breakwater: {
      centre: { x: 155.5, z: 91 }, lengthM: 124, widthM: 9.6, deckCentreY: 1.55, yawRad: r2(bwYaw),
      shoreEnd_computed: bwEnd(-62), seaEnd_computed: bwEnd(62), roundHeadRadius: 5.4, beaconAt_computed: bwEnd(62),
      note: 'Drawn only: no collider and not walkable. It leaves the shore at about z 126 and runs north-east to its beacon.', evidence: `${W}:1664-1692`,
    },
    streetFurniture: {
      gasLamps: { count_computed: lamps.length, rows: 'Harbour St kerbs z +-8.8 (x -90..60 step 30); x -112.5, -143.5 and 87.5 (z -135..89 step 32); z 109.5 and 187.5 (x -135..75 step 35)', extent_computed: { xMin: -143.5, xMax: 87.5, zMin: -135, zMax: 187.5 }, evidence: `${W}:4361-4371` },
      telegraphPoles: { count: 18, rows: 'x -113.5 (z -50..82), x -160.2 (z -40..102), z -76 (x -130..32), z 110.2 (x -120..68)', evidence: `${T}:255-260` },
      potholes: 18, roadObstructions: 12, blockades: 14,
    },
  },
  edges: {
    north: {
      lastRoad: 'North Civic Loop ribbon to z -155.2; Thames and Severn ribbons end at z -156 (dead ends on grass)', lastBlockade: 'thames-north-end and severn-north-end at z -158 (colliders z -166..-156)',
      lastBuilding: 'Steam Flour Mill, north wall z -137 (collider -136); east of Thames the Itchen terrace ends at z -99', railway: 'main line: z -104 across the town, then x 95 northwards from z -129 to -178 and west along z -198 to its end at x 30',
      carStops: -172, fence: -173.8, shelterBelt: 'z -184, x 22..86', groundMeshEnds: -256, gapFenceToMeshEnd_computed: r2(256 - 173.8),
      beyond: 'nothing: grass rising 5.2 m between z -160 and -230, tussock to z -208, then the mesh edge against fog and sky dome',
    },
    south: {
      lastRoad: 'summit road, south edge z 203.2; Quay and Severn ribbons end at z 204', lastBlockade: 'quay-summit-end and severn-summit-end at z 206 (colliders z 204..213)',
      lastBuilding: 'signal hut at z 174 (north of the summit road); nothing stands south of the road', carStops: 222, fence: 223.8, groundMeshEnds: 304, gapFenceToMeshEnd_computed: r2(304 - 223.8),
      beyond: 'nothing: a level grass plateau (8.3 m west to 13 m east) with tussock to z 232, then the mesh edge. No sea to the south.',
    },
    west: {
      lastRoad: 'Severn St, west edge x -159.2 (Wansbeck, summit and north loop ribbons reach x -160); footpath to x -161.6', lastBlockade: 'wansbeck-west at x -162 (collider x -168..-159)',
      lastBuilding: 'Severn St West Terrace: three buildings x -183..-163 (collider x -186..-161), z -41..76 only; north and south of them the west side of Severn St is bare',
      carStops: -190, fence: -191.8, treeCards: 'x -190/-192 (4 cards)', shelterBelt: 'x -196.5, z -98..-18', railway: 'main line leaves through the fence at z -104, curves to x -226 and ends at z -20',
      groundMeshEnds: -255, gapFenceToMeshEnd_computed: r2(255 - 191.8), beyond: 'nothing: grass 2.2 m above the town from x -195 on, tussock to x -216, then the mesh edge',
    },
    east: {
      lastRoad: 'Quay road, east edge x 101.8', lastBuilding: 'Harbour Board, Private Hotel, Customs Bond, Sailors\' Reading Room: east walls x 83 (blocks end x 84)', seawall: 'x 103..108 (collider x 102.5..111), z -172.5..222.5',
      water: 'x > 107', wharfEnd: 168, carStops: '180 (only reachable along the wharf; the car falls in at the deck edge)', fence: 'none', groundMeshEnds: '225 (seabed y -1.8)', waterPlaneEnds: 356,
      beyond: 'open sea to the water plane edge (x 356), Sumpter Wharf with the steamer, the breakwater to the south-east; no far shore, no ships under way, no horizon land',
    },
    corners: {
      northWest: { fenceCorner: { x: -191.8, z: -173.8 }, meshCorner: { x: -255, z: -256 }, what: 'grass only; Severn/North Loop corner (Turn 4) at (-152, -148) is 40 m from the fence on both sides' },
      northEast: { fenceEnd: { x: 104, z: -173.8 }, meshCorner: { x: 225, z: -256 }, what: 'Quay road stops at z -95; north of it grass with the main line curve (95, -178) to (75, -198) and the shelter belt; seawall to z -172.5' },
      southWest: { fenceCorner: { x: -191.8, z: 223.8 }, meshCorner: { x: -255, z: 304 }, what: 'grass only; Severn/summit corner (Turn 3) at (-152, 196)' },
      southEast: { fenceEnd: { x: 104, z: 223.8 }, meshCorner: { x: 225, z: 304 }, what: 'Quay/summit corner (Turn 2) at (95, 196), 13 m up; seawall to z 222.5; breakwater root 70 m north of it' },
    },
    townFootprint_computed: {
      streetGrid: { xMin: -160, xMax: 102, zMin: -156, zMax: 204, widthEW: 262, lengthNS: 360 },
      buildings: bbox, buildingsWidthEW: bbox.xMax - bbox.xMin, buildingsLengthNS: bbox.zMax - bbox.zMin,
      note: 'All buildings but the signal station lie between z -137 and z 102; the southern 94 m of the circuit (z 102..196) has two huts and a flagstaff.',
    },
  },
  pr92: {
    branch: 'origin/claude/project-thread-5na05k', head: '868748c', issue: 'C-157 (first numbered C-156)', status: 'fixed-unverified; not merged in main 300474e',
    diffStat: 'AGENTS.md +1, ISSUES.md +1, MOOD.md 1 line, package.json (test list), src/sim/countryside.ts +642 (new), src/sim/oamaruWorld.ts +14/-5, tests/countryside.test.mjs +97 (new), tools/visual/edgeshots.mjs +74 (new); 832 insertions, 6 deletions',
    changesToWorldBuilder: 'oamaruWorld.ts reads the ground limits from GROUND_MESH (same 480 x 560 about (-15, 24)); adds buildCountryside() after the fences; removes tussock clumps that fall on the new roads/houses. WORLD_EDGE, the circuit, colliders and the railway are unchanged. Everything new is drawing only (no colliders).',
    farGround: {
      bounds_computed: { minX: xs[0], maxX: 105, minZ: zs[0], maxZ: zs[zs.length - 1] },
      reachPastDetailedGround: 480, startsInsideDetailedGroundBy: 8, dropAtSeam: 0.6, gridLines_computed: { x: xs.length, z: zs.length }, cells_computed: cellCount,
      cellSize: 'about 48 m outside, 44 x 34 m along the edges', kinds: 'pasture 0x6c7748, stubble 0x9c8f5e, rough 0x7d7a52, road 0xa89a80; fixed pattern, flat colours, no texture',
      heightFormula: 'edge height of the detailed ground * (1 - 0.5t) + downs 14*t*(0.55 + 0.45*sin(0.011x + 1.3)*cos(0.009z - 0.4)) + inland 22*smooth((-255 - x)/480) - 0.6, t = smooth(distance/400); dips to -2.2 over the last 9 m before x 105. So downs up to 14 m and up to 22 m more inland to the west.',
      east: 'stops at x 105: nothing new on the sea side',
    },
    roads: [
      { id: 'north-road', from: { x: -104, z: -173.8 }, to: { x: -104, z: -248 }, width: 7, kind: 'gravel', through: 'yes: carries on as far-ground cells x -107.5..-100.5 to z -728', continues: 'Thames Street' },
      { id: 'inland-road', from: { x: -191.8, z: 118 }, to: { x: -247, z: 118 }, width: 7, kind: 'gravel', through: 'yes: far-ground cells z 114.5..121.5 to x -727', continues: 'Wansbeck Street (H-058 inland road)' },
      { id: 'homestead-track', from: { x: -152, z: -173.8 }, to: { x: -152, z: -230 }, width: 2.8, kind: 'earth', through: 'no', continues: 'Severn Street' },
    ],
    roadGap: 'Each new road starts at the fence line. The town ribbons stop at z -156 (Thames, Severn) and x -160 (Wansbeck), so 17.8 m (north) and 31.8 m (west) of grass still lie between the end of the street and the start of its country road, with the fence (no gate) across it.',
    fences: { runs: prFenceRows, runCount: prFenceRows.length, totalLengthM_computed: r2(prFenceLen), posts_computed: prPosts, wiredSpans_computed: prWired, wiresPerSpan: 6, note: 'posts every 3 m; wires drawn only within 45 m of WORLD_EDGE; back fences at x -246, z -247, z 295; test allows 600..1400 posts' },
    hedges: { runs: prHedges, runCount: prHedges.length, bushes_computed: prHedges.reduce((s, h) => s + h.bushes, 0), form: 'icosahedron gorse bushes about every 1.3 m, colour 0x47522e' },
    houses: { list: prHouses, count: prHouses.length, form: 'box walls + gable roof + chimney; no doors, windows or verandahs; unnamed' },
    budget: 'test: under 40,000 triangles and 16 meshes; ISSUES row: about 9,000 more triangles in the north-edge views',
    leavesUndone: [
      'The roads are not drivable: WORLD_EDGE stays at -190/180/-172/222 (moving it touches Rapier\'s walls, the edge scenario and the tussock scatter).',
      'No gates where the roads meet the boundary fence; the fence still runs across them.',
      'The town streets are not joined to the new roads (grass gap, see roadGap).',
      'The town itself is unchanged: no new street, block or building inside the fence.',
      'South (Cape Wanbrow) gets fences only; east/sea side gets nothing.',
      'Railway untouched: no station, yard or line beyond the two stub ends.',
      'Hedges do not flower, stubble does not follow the season; no stock, cart or chimney smoke out there.',
      'Houses are plain blocks; the north road reads pale against the ground.',
      'No fresh review (the reviewer could not start, 24 Dec 15:13); not seen on the Mac.',
      'Trial workflow and edge-picture tool: the workflow was taken out again in 868748c; tools/visual/edgeshots.mjs stays.',
    ],
    commits: ['886c88b C-156: edge picture tool and a trial workflow for before and after pictures', 'a93d511 C-156: land, roads, paddock fences, gorse and the last houses beyond the boundary fence', 'd6d195b Trial workflow: print the edge pictures in the log', '868748c C-157 (was C-156, taken by the railway branch): number, trial workflow out, what is left'],
    measuredInIssueRow: 'ISSUES.md C-157: "the detailed ground ends 63 m (west) to 82 m (north and south) past the boundary fence ... every street ends at a barricade 8 m before the fence" (the barricade colliders end at z -166 / 213, i.e. 7.8 / 10.8 m before the fence; x -168 is 23.8 m before it)',
  },
  notes: {
    hardCodedBoundsAnExtensionMustMove: [
      { what: 'WORLD_EDGE = { minX -190, maxX 180, minZ -172, maxZ 222 }', where: `${T}:333`, effect: 'the car\'s solid stop' },
      { what: 'clamp of the car to WORLD_EDGE', where: 'src/sim/physics.ts:691-692', effect: 'follows WORLD_EDGE' },
      { what: 'Rapier edge walls: half-length 300, thickness 5, centred on WORLD_EDGE', where: 'src/sim/contacts/rapierWorld.ts:196-206', effect: '300 m half-length covers today\'s 370 x 394 box; a world longer than 600 m in x or z needs it raised' },
      { what: 'ground mesh 480 x 560 about (-15, 24), 240 x 280 cells of 2 m', where: `${W}:158-163 (PR 92 moves it to GROUND_MESH in countryside.ts:19)`, effect: 'one heightfield, 134,400 triangles; growing it at 2 m cells grows triangles with area' },
      { what: 'base height: smoothstep limits -128..-195 (x), 60..125 and 122..198 (z), -160..-230 (z)', where: `${T}:675-700`, effect: 'all relief is tied to these numbers; flat plateau beyond them' },
      { what: 'x > 107 is water at every z', where: `${T}:778-785; ${W}:199, 206, 214`, effect: 'the coast is a straight north-south line; no land can exist east of it, north or south of the harbour' },
      { what: 'seawall promenade z -172.5..222.5; seawall colliders z -170..220', where: `${T}:507-518, 352-353`, effect: 'tied to today\'s north and south edges' },
      { what: 'boundary fence offset 1.8, east end x 104, derived from WORLD_EDGE', where: 'src/sim/boundaryFence.ts:10-12, 29-40', effect: 'moves with WORLD_EDGE; no gaps for roads or rails' },
      { what: 'water plane 260 x 560 centred (226, 24)', where: 'src/sim/waterSurface.ts:159, 168', effect: 'z span equals the ground mesh; must grow with it' },
      { what: 'camera far 520 (main and recording), WORLD_CAMERA_FAR 520', where: `src/components/OamaruViewport.tsx:725-730, 1603; ${W}:65`, effect: 'limit of sight; depth-step constant derived from it' },
      { what: 'sky dome radius 400; fog density 0.0042', where: 'src/sim/outdoorSky.ts:107; src/components/OamaruViewport.tsx:714', effect: 'fog is 51% at 200 m and 94% at 400 m (computed): it already hides most of what lies past the fence' },
      { what: 'isInUrbanBuildingLot / urbanVergeBlend read "the first 12" WORLD_COLLIDERS', where: `${T}:702-709, 729-733`, effect: 'only the first 10 are building blocks; entries 11 and 12 are the two seawalls. A new block must be inserted in the first 12 (and the 12 changed) or its lot is not levelled' },
      { what: '14 blockades with literal positions and colliders, 14 notice-post positions', where: `${T}:58-73, 358-371; ${W}:1104-1119`, effect: 'every street end is listed by hand; new streets need new rows' },
      { what: 'CIRCUIT_LOOP_POINTS and checkpoints', where: `${T}:14-28`, effect: 'the race loop; an extension can leave it alone' },
      { what: 'main line end points (30, -198) and (-226, -20); isNearRailway shortcut x > -190 && x < 60, z > -190', where: 'src/sim/railway.ts:23-33, 50', effect: 'a longer line or a station must move the ends and this shortcut' },
      { what: 'lamp rows, tree cards, shelter belts, tussock rectangles as literals', where: `${W}:4361-4371, 4480-4492, 4757-4764`, effect: 'tussock rectangles straddle the fence on three sides' },
      { what: 'piper clamp x -158..102, z -152..200', where: 'src/sim/oamaruTraffic.ts:6079-6080', effect: 'a walker is kept inside today\'s street grid' },
      { what: 'minimap: road rectangles and water (x 107) typed in again as literals; view radius 135', where: 'src/components/MinimapOverlay.tsx:26, 90-164', effect: 'the map does not read ROAD_RIBBON_SPECS and is already out of date: it draws Thames St z -105..125 (real -156..125), Severn St z -80..125 (real -156..204), the Quay road z -95..135 (real -95..204), and no summit road or North Civic Loop (only the circuit outline shows them). New roads will not show until added there' },
      { what: 'tests and tools that read the edge', where: 'tests/sim.test.mjs:1717-1739; tests/railway.test.mjs:56-60; tests/harbourPlunge.test.mjs:141; tools/contactTrial/scenes.mjs:278, 329; tools/tyreGrip/slides.mjs:84-85; src/qa/scenarios/index.ts:1162', effect: 'all read WORLD_EDGE rather than literals, except the scenario text and the z -165 start in scenes.mjs' },
      { what: 'OVERHAUL_POC_BLOCK x -132..-74, z -70..-10', where: 'src/sim/render/palette.ts:242', effect: 'only buildings inside it take the new material library' },
    ],
    surprises: [
      'The whole town is 36 stone buildings and 9 shopfronts in ten rectangular collider blocks; the drivable land is about 292 x 394 m and the street grid 262 x 360 m.',
      'The circuit runs round the outside of the town: its west leg (Severn St) is 38 m from the west stop line, its north leg 24 m from the north stop line, its south leg 26 m from the south one. That is why it feels boxed in on three sides.',
      'Outside Race the street ends are open and the player can drive across grass to the fence; there is nothing there to drive to.',
      'The main line passes through the boundary fence twice with no gap in the fence, and both ends of the line are bare track on grass.',
      'Wansbeck and the summit road are gravel to the physics but drawn with the macadam material.',
      'Three tree cards stand in the sea (x 108..115); the Steam Flour Mill collider does not match its drawn footprint.',
      'AGENTS.md says 20 heritage plaques; the table has 22.',
      'No creek, beach, second wharf, church, station or house exists in the code; MOOD.md gap rows G-03, G-04, G-07 say the same.',
    ],
  },
};

writeFileSync('/tmp/world-plan/inventory.json', JSON.stringify(inv, null, 2));
console.log(JSON.stringify({
  buildings: facadeBuildings.length, bbox, fencePosts, fenceSegs, lamps: lamps.length, maxLand, steepest, circuitLen: circuit.lengthWithCornerFilletsM_computed,
  bw: [bwEnd(-62), bwEnd(62)], far: { xs: [xs[0], xs[xs.length - 1], xs.length], zs: [zs[0], zs[zs.length - 1], zs.length], cellCount }, prPosts, prWired, prFenceLen: r2(prFenceLen),
  bushes: prHedges.reduce((s, h) => s + h.bushes, 0), link: inv.railway.harbourLink, mainLen: inv.railway.mainLine.lengthM_computed, fog: inv.extent.skyAndFog.fogAtDefault_computed,
  heights: heightSamples,
}, null, 1));
