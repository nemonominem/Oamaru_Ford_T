// Plain-number copy of diamondTread()'s loop (src/sim/modelTFittings.ts:170-204) to count ridges; no three.js.
const rb = { width: 0.24, zFront: 0.72, zRear: -0.76, diamond: { across: 0.056, along: 0.078, ridgeWidth: 0.008, border: 0.012 }, script: { z: -0.02, length: 0.18, panelMargin: 0.022 } };
const B = { minX: 0.06, maxX: 2.46, minY: -0.02, maxY: 1.02 };
const length = rb.zFront - rb.zRear, midZ = (rb.zFront + rb.zRear) / 2;
const scriptHeight = (rb.script.length * (B.maxY - B.minY)) / (B.maxX - B.minX);
const panel = { z: rb.script.z - midZ, halfX: rb.width / 2 - rb.diamond.border, halfZ: scriptHeight / 2 + rb.script.panelMargin };
const { across, along, ridgeWidth, border } = rb.diamond;
const maxX = rb.width / 2 - border, maxZ = length / 2 - border;
let ridges = 0;
const slope = along / across, reach = maxZ + slope * maxX;
for (const lean of [slope, -slope]) {
  for (let z0 = -Math.floor(reach / along) * along; z0 <= reach; z0 += along) {
    const span = (halfX, zMin, zMax) => { const xs = [(zMin - z0) / lean, (zMax - z0) / lean].sort((p, q) => p - q); return [Math.max(-halfX, xs[0]), Math.min(halfX, xs[1])]; };
    const [from, to] = span(maxX, -maxZ, maxZ);
    if (to <= from) continue;
    const [cutFrom, cutTo] = span(panel.halfX, panel.z - panel.halfZ, panel.z + panel.halfZ);
    const pieces = cutTo > cutFrom ? [[from, cutFrom], [cutTo, to]] : [[from, to]];
    for (const [p, q] of pieces) if (q > p) { const len = Math.hypot(q - p, lean * (q - p)); if (len >= ridgeWidth) ridges++; }
  }
}
const tread = ridges * 4;
// Hand count of the other parts from three.js's formulas (lathe 2*seg*(n-1), open cylinder 2r, closed 4r, torus 2ab, tube 8t, circle s, box 12, plane 2).
const headLampSide = 144 + 144 + 16 + 20 + 20 + 60 + 8 + 36 + 18 + 24 + 64 + 48;
const bowls = 2 * 144, generator = 28 + 56 + 28 + 84 + 8 + 12 + 8, hoses = 2 * 22 * 8;
const sideLampSide = 12 + 4 + 96 + 36 + 40 + 20 + 20 + 40 + 20 + 40 + 12;
const tail = 56 + 12 + 112 + 42 + 32 + 40 + 16 + 32 + 40;
const strokes = [8, 7, 3, 8, 5, 4, 7, 6].reduce((n, k) => n + (k - 1), 0);
const radScript = strokes * 3 * 4, boardScripts = 2 * strokes * 2 * 4, slabs = 24;
const total = 2 * headLampSide + bowls + generator + hoses + 2 * sideLampSide + tail + radScript + slabs + 2 * tread + boardScripts;
console.log({ ridgesPerBoard: ridges, treadPerBoard: tread, headLamps: 2 * headLampSide, bowls, generator, hoses, sideLamps: 2 * sideLampSide, tail, radScript, boardScripts, slabs, total, limitInTest: 4800 });
