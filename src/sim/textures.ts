import * as THREE from 'three';
import foliageAtlasUrl from '../assets/foliage/foliage-atlas.webp';
import { fetchFile } from './fileFetcher';
import { KERB_SHEET_PX } from './render/palette';
import { GRASS_GRAIN, drawGrassGrain } from './render/grass';

export type SignStyle = 'goldleaf' | 'ghost' | 'painted' | 'roofsign';

export interface TextureBundle {
  limestone: THREE.CanvasTexture;
  limestoneBump: THREE.CanvasTexture;
  limestoneWeathered: THREE.CanvasTexture;
  limestoneRusticated: THREE.CanvasTexture;
  limestoneRusticatedBump: THREE.CanvasTexture;
  polychromeStone: THREE.CanvasTexture;
  castIronLace: THREE.CanvasTexture;
  balustradeStone: THREE.CanvasTexture;
  stripedAwning: THREE.CanvasTexture;
  footpathStone: THREE.CanvasTexture;
  timberDoors: THREE.CanvasTexture;
  posterCollage: THREE.CanvasTexture;
  cobbles: THREE.CanvasTexture;
  cobblesBump: THREE.CanvasTexture;
  cobblesNormal: THREE.CanvasTexture;
  macadam: THREE.CanvasTexture;
  thamesTyneMacadam?: THREE.CanvasTexture;
  gutterChannel?: THREE.CanvasTexture;
  mud: THREE.CanvasTexture;
  wharfTimber: THREE.CanvasTexture;
  corrugatedIron: THREE.CanvasTexture;
  weatherboard: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  wornEarth: THREE.CanvasTexture;
  /** Every tree and shrub picture and the soft patch of shade (foliageCells.ts says where each lies). */
  foliage: THREE.Texture;
  radiatorHoneycomb: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  createSignTexture: (
    title: string,
    subtitle: string,
    bgColor?: string,
    textColor?: string,
    style?: SignStyle
  ) => THREE.CanvasTexture;
  createVintageAdTexture: (
    headline: string,
    subline: string,
    bgColor: string,
    fgColor: string,
    accentColor: string,
    kind: 'mural' | 'blade' | 'aboard'
  ) => THREE.CanvasTexture;
  createPeelingPosterTexture: (
    headline: string,
    subline: string,
    bgColor: string,
    fgColor: string,
    accentColor: string,
    seed: number
  ) => THREE.CanvasTexture;
  dispose: () => void;
}

function seededNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const sample = (x: number, y: number) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = sample(x + 1, y) - sample(x - 1, y);
      const dy = sample(x, y + 1) - sample(x, y - 1);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * The layout of 1911 (C-270): the rounded gutter's earth, from the foot of the beam to the road, and the beam itself, by the brightness measured
 * on REF-059. The dark runs out at a wandering line, with washed gravel and damp places, so that no straight edge is drawn.
 */
const GUTTER_1911 = { kerb: [86, 76, 63], floor: [104, 94, 78], rise: [124, 112, 92], road: [148, 136, 112], beam: [214, 204, 182] } as const;
function drawGutter1911(ctx: CanvasRenderingContext2D, rand: () => number): void {
  const H = 512;
  const wave = (y: number, seed: number) => [1, 2, 3, 5, 9].reduce((sum, n) => sum + Math.sin((2 * Math.PI * n * y) / H + seed * n * 1.7) / n ** 0.6, 0) / 3;
  const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const picture = ctx.getImageData(128, 0, 64, H);
  for (let y = 0; y < H; y++) {
    const edge = 0.06 * wave(y, 2);
    const damp = 1 - 0.16 * Math.max(0, wave(y, 5));
    for (let x = 0; x < 64; x++) {
      // The cell proper lies from px 2.6 to 53.4 of these 64 (KERB_SHEET.earth).
      const s = Math.min(1, Math.max(0, (x - 2.6) / 50.8));
      let c = mix(GUTTER_1911.kerb, GUTTER_1911.floor, smooth(0, 0.3, s));
      c = mix(c, GUTTER_1911.rise, smooth(0.16 + edge, 0.36 + edge, s));
      c = mix(c, GUTTER_1911.road, smooth(0.3 + edge, 0.66, s));
      const grain = 1 + (rand() - 0.5) * (0.16 - 0.08 * s);
      const wet = 1 - (1 - damp) * (1 - smooth(0.4, 0.8, s));
      for (let i = 0; i < 3; i++) picture.data[(y * 64 + x) * 4 + i] = c[i] * grain * wet;
      picture.data[(y * 64 + x) * 4 + 3] = 255;
    }
  }
  ctx.putImageData(picture, 128, 0);
  // Gravel washed down into it, in drifts.
  for (let g = 0; g < 420; g++) {
    const y = rand() * H;
    if (wave(y, 9) < -0.1) continue;
    const r = 0.5 + rand() * 0.9;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(178,167,146,0.5)' : 'rgba(40,34,27,0.35)';
    ctx.beginPath();
    ctx.ellipse(130 + 52 * rand() ** 0.7, y, r, r * (0.8 + rand()), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The beam: pale worn timber or stone with fine lines along it, and one joint.
  ctx.fillStyle = `rgb(${GUTTER_1911.beam.join(',')})`;
  ctx.fillRect(192, 0, 64, H);
  for (let g = 0; g < 260; g++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(120,108,88,0.14)' : 'rgba(244,238,222,0.2)';
    ctx.fillRect(192 + rand() * 63, rand() * H, 0.8 + rand(), 8 + rand() * 46);
  }
  ctx.fillStyle = 'rgba(70,60,46,0.7)';
  ctx.fillRect(192, 0, 64, 1);
}

export function createProceduralTextures(maxAnisotropy: number): TextureBundle {
  const createdTextures: THREE.Texture[] = [];

  // 1. Oamaru Whitestone Ashlar Limestone + Relief Bump Map
  const limeCanvas = document.createElement('canvas');
  limeCanvas.width = 512;
  limeCanvas.height = 512;
  const lCtx = limeCanvas.getContext('2d')!;
  const limeBumpCanvas = document.createElement('canvas');
  limeBumpCanvas.width = 512;
  limeBumpCanvas.height = 512;
  const lbCtx = limeBumpCanvas.getContext('2d')!;
  const randLime = seededNoise(1914);

  lCtx.fillStyle = '#ddd1b9';
  lCtx.fillRect(0, 0, 512, 512);
  lbCtx.fillStyle = '#505050';
  lbCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = Math.floor((randLime() - 0.5) * 16);
      const red = 222 + shade;
      const green = 210 + shade;
      const blue = 185 + shade;
      lCtx.fillStyle = `rgb(${red},${green},${blue})`;
      lCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

      const bumpBase = 185 + Math.floor((randLime() - 0.5) * 28);
      lbCtx.fillStyle = `rgb(${bumpBase},${bumpBase},${bumpBase})`;
      lbCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);

      // Soft fossil limestone grain & vertical saw tooling
      for (let g = 0; g < 42; g++) {
        const gx = bx + 4 + randLime() * (colW - 8);
        const gy = by + 4 + randLime() * (rowH - 8);
        lCtx.fillStyle = randLime() > 0.5 ? 'rgba(170,154,126,0.20)' : 'rgba(249,245,233,0.22)';
        lCtx.fillRect(gx, gy, 2 + randLime() * 3, 2);
        const bv = randLime() > 0.5 ? 140 : 225;
        lbCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
        lbCtx.fillRect(gx, gy, 2 + randLime() * 2, 2);
      }
      // Subtle weathering stain under horizontal joints
      const stain = lCtx.createLinearGradient(0, by, 0, by + 16);
      stain.addColorStop(0, 'rgba(116,102,80,0.22)');
      stain.addColorStop(1, 'rgba(116,102,80,0)');
      lCtx.fillStyle = stain;
      lCtx.fillRect(bx + 2, by + 2, colW - 4, 16);
    }
    lCtx.fillStyle = 'rgba(122,110,90,0.55)';
    lCtx.fillRect(0, r * rowH, 512, 2.5);
    lbCtx.fillStyle = '#383838';
    lbCtx.fillRect(0, r * rowH, 512, 3);
  }
  const limestone = configureTexture(limeCanvas, 2, 2, maxAnisotropy, true);
  const limestoneBump = configureTexture(limeBumpCanvas, 2, 2, maxAnisotropy, false);
  createdTextures.push(limestone, limestoneBump);

  // 1b. Aged Weathered Oamaru Limestone (natural warm-toned ashlar variation without blotchy streaks or repeating damp bands)
  const wLimeCanvas = document.createElement('canvas');
  wLimeCanvas.width = 512;
  wLimeCanvas.height = 512;
  const wlCtx = wLimeCanvas.getContext('2d')!;
  const randWL = seededNoise(1899);

  wlCtx.fillStyle = '#c8ba9f';
  wlCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = Math.floor((randWL() - 0.5) * 18);
      const red = 204 + shade;
      const green = 191 + shade;
      const blue = 165 + Math.floor(shade * 0.85);
      wlCtx.fillStyle = `rgb(${red},${green},${blue})`;
      wlCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

      for (let g = 0; g < 36; g++) {
        const gx = bx + 4 + randWL() * (colW - 8);
        const gy = by + 4 + randWL() * (rowH - 8);
        wlCtx.fillStyle = randWL() > 0.5 ? 'rgba(138,124,98,0.18)' : 'rgba(232,223,204,0.16)';
        wlCtx.fillRect(gx, gy, 2 + randWL() * 3, 2);
      }

      const jointPatina = wlCtx.createLinearGradient(0, by, 0, by + 12);
      jointPatina.addColorStop(0, 'rgba(98,86,68,0.20)');
      jointPatina.addColorStop(1, 'rgba(98,86,68,0)');
      wlCtx.fillStyle = jointPatina;
      wlCtx.fillRect(bx + 2, by + 2, colW - 4, 12);
    }
    wlCtx.fillStyle = 'rgba(104,92,74,0.58)';
    wlCtx.fillRect(0, r * rowH, 512, 2.5);
  }
  const limestoneWeathered = configureTexture(wLimeCanvas, 2, 2, maxAnisotropy, true);
  createdTextures.push(limestoneWeathered);

  // 2. Rusticated Limestone Base + Chamfered Relief Bump Map
  const rustCanvas = document.createElement('canvas');
  rustCanvas.width = 512;
  rustCanvas.height = 512;
  const rCtx = rustCanvas.getContext('2d')!;
  const rustBumpCanvas = document.createElement('canvas');
  rustBumpCanvas.width = 512;
  rustBumpCanvas.height = 512;
  const rbCtx = rustBumpCanvas.getContext('2d')!;

  rCtx.fillStyle = '#cfc2a7';
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#282828';
  rbCtx.fillRect(0, 0, 512, 512);

  const randRust = seededNoise(1882);
  for (let r = 0; r < 6; r++) {
    const h = 512 / 6;
    const w = 512 / 3;
    const off = (r % 2) * (w * 0.5);
    for (let c = -1; c <= 3; c++) {
      const x = c * w + off;
      const y = r * h;
      const v = Math.floor((randRust() - 0.5) * 18);
      rCtx.fillStyle = `rgb(${210 + v},${197 + v},${171 + v})`;
      rCtx.fillRect(x + 5, y + 5, w - 10, h - 10);
      rCtx.strokeStyle = 'rgba(86,75,60,0.58)';
      rCtx.lineWidth = 4;
      rCtx.strokeRect(x + 3, y + 3, w - 6, h - 6);

      // Raised pillowed block face for rusticated bump
      rbCtx.fillStyle = '#909090';
      rbCtx.fillRect(x + 4, y + 4, w - 8, h - 8);
      rbCtx.fillStyle = '#e2e2e2';
      rbCtx.fillRect(x + 9, y + 9, w - 18, h - 18);
      for (let g = 0; g < 24; g++) {
        const bv = 175 + Math.floor(randRust() * 65);
        rbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        rbCtx.fillRect(x + 10 + randRust() * (w - 20), y + 10 + randRust() * (h - 20), 3, 2);
      }
    }
  }
  const limestoneRusticated = configureTexture(rustCanvas, 2, 1, maxAnisotropy, true);
  const limestoneRusticatedBump = configureTexture(rustBumpCanvas, 2, 1, maxAnisotropy, false);
  createdTextures.push(limestoneRusticated, limestoneRusticatedBump);

  // 3. Polychrome Oamaru Stone + Otago Basalt Bands (Venetian Gothic Harbour Board)
  const polyCanvas = document.createElement('canvas');
  polyCanvas.width = 512;
  polyCanvas.height = 512;
  const pCtx = polyCanvas.getContext('2d')!;
  pCtx.drawImage(limeCanvas, 0, 0);
  // Dark bluestone banding rows
  [1, 4, 6].forEach((bandRow) => {
    const y = bandRow * rowH;
    pCtx.fillStyle = '#4e5052';
    pCtx.fillRect(0, y + 2, 512, rowH - 4);
    for (let c = 0; c < 4; c++) {
      pCtx.strokeStyle = 'rgba(215, 204, 184, 0.45)';
      pCtx.lineWidth = 2;
      pCtx.strokeRect(c * 128 + 2, y + 2, 124, rowH - 4);
    }
  });
  const polychromeStone = configureTexture(polyCanvas, 2, 2, maxAnisotropy, true);
  createdTextures.push(polychromeStone);

  // 5. Cast-Iron Lacework Verandah Balustrade Alpha Texture (neutral base tinted dark green / dark red in world)
  const laceCanvas = document.createElement('canvas');
  laceCanvas.width = 512;
  laceCanvas.height = 256;
  const laCtx = laceCanvas.getContext('2d')!;
  laCtx.clearRect(0, 0, 512, 256);
  laCtx.strokeStyle = '#dde2dd';
  laCtx.fillStyle = '#dde2dd';
  laCtx.lineWidth = 10;
  laCtx.fillRect(0, 0, 512, 18);
  laCtx.fillRect(0, 238, 512, 18);
  for (let x = 0; x < 512; x += 64) {
    laCtx.strokeRect(x + 4, 18, 56, 220);
    laCtx.beginPath();
    laCtx.arc(x + 32, 128, 22, 0, Math.PI * 2);
    laCtx.stroke();
    laCtx.beginPath();
    laCtx.moveTo(x + 32, 18);
    laCtx.lineTo(x + 32, 238);
    laCtx.stroke();
  }
  const castIronLace = configureTexture(laceCanvas, 4, 1, maxAnisotropy, true);
  createdTextures.push(castIronLace);

  // 5b. Carved Oamaru Limestone Pierced Balustrade Parapet Texture (from archival photo 3)
  const balCanvas = document.createElement('canvas');
  balCanvas.width = 512;
  balCanvas.height = 192;
  const bCtx = balCanvas.getContext('2d')!;
  bCtx.clearRect(0, 0, 512, 192);
  // Top & bottom moulded coping rails
  bCtx.fillStyle = '#e5dac3';
  bCtx.fillRect(0, 0, 512, 34);
  bCtx.fillRect(0, 154, 512, 38);
  bCtx.fillStyle = '#c4b69b';
  bCtx.fillRect(0, 30, 512, 7);
  bCtx.fillRect(0, 148, 512, 8);
  // End stone piers + turned vase balusters with open sky gaps
  bCtx.fillStyle = '#e2d7bf';
  bCtx.fillRect(0, 34, 42, 120);
  bCtx.fillRect(470, 34, 42, 120);
  for (let bx = 56; bx < 456; bx += 44) {
    // Turned classical stone baluster profile
    bCtx.fillStyle = '#dfd3ba';
    bCtx.fillRect(bx + 6, 34, 20, 14);
    bCtx.beginPath();
    bCtx.ellipse(bx + 16, 98, 12, 34, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.fillRect(bx + 8, 50, 16, 22);
    bCtx.fillRect(bx + 5, 134, 22, 20);
    bCtx.strokeStyle = 'rgba(130, 115, 92, 0.45)';
    bCtx.lineWidth = 2;
    bCtx.strokeRect(bx + 6, 35, 20, 118);
  }
  const balustradeStone = configureTexture(balCanvas, 3, 1, maxAnisotropy, true);
  createdTextures.push(balustradeStone);

  // 5c. Striped Canvas Shop Awning / Sun-Blind Texture (archival photos 1 & 3)
  const awnCanvas = document.createElement('canvas');
  awnCanvas.width = 256;
  awnCanvas.height = 256;
  const aCtx = awnCanvas.getContext('2d')!;
  aCtx.fillStyle = '#e6dcc5';
  aCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    aCtx.fillStyle = (x / 32) % 2 === 0 ? '#24402f' : '#e6dcc5';
    aCtx.fillRect(x, 0, 16, 256);
    aCtx.fillStyle = 'rgba(116, 100, 78, 0.14)';
    aCtx.fillRect(x + 15, 0, 2, 256);
  }
  // Subtle woven linen grain
  const randAwn = seededNoise(1911);
  for (let i = 0; i < 1600; i++) {
    aCtx.fillStyle = randAwn() > 0.5 ? 'rgba(255,250,240,0.12)' : 'rgba(60,50,38,0.1)';
    aCtx.fillRect(randAwn() * 256, randAwn() * 256, 3, 1.5);
  }
  const stripedAwning = configureTexture(awnCanvas, 2, 1, maxAnisotropy, true);
  createdTextures.push(stripedAwning);

  // 5d. Footpaths: rolled gravel, a little darker where people walk; no flags in any photograph of the town (H-162). 4.8 m across.
  const fpCanvas = document.createElement('canvas');
  fpCanvas.width = 512;
  fpCanvas.height = 512;
  const fpCtx = fpCanvas.getContext('2d')!;
  fpCtx.fillStyle = '#857962';
  fpCtx.fillRect(0, 0, 512, 512);
  const randFp = seededNoise(1885);
  /** Everything is drawn again over the edges, so that the picture repeats without a seam. */
  const fpAround = (x: number, y: number, r: number, draw: (px: number, py: number) => void) => {
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) if (x + dx > -r && x + dx < 512 + r && y + dy > -r && y + dy < 512 + r) draw(x + dx, y + dy);
  };
  for (let i = 0; i < 46; i++) {
    const r = 34 + randFp() * 62;
    const tone = randFp() > 0.5 ? '84,73,56' : '158,146,122';
    fpAround(randFp() * 512, randFp() * 512, r, (px, py) => {
      const g = fpCtx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${tone},0.2)`);
      g.addColorStop(1, `rgba(${tone},0)`);
      fpCtx.fillStyle = g;
      fpCtx.fillRect(px - r, py - r, 2 * r, 2 * r);
    });
  }
  // Gravel of 0.5 to 3 cm, dark gaps between pale stones.
  for (let i = 0; i < 26000; i++) {
    const big = randFp() > 0.94;
    const v = 74 + Math.floor(randFp() * 112);
    const r = big ? 1 + randFp() * 0.8 : 0.35 + randFp() * 0.65;
    fpCtx.fillStyle = `rgba(${v + 9},${v},${v - 20},${big ? 0.55 : 0.42})`;
    fpAround(randFp() * 512, randFp() * 512, r, (px, py) => {
      fpCtx.beginPath();
      fpCtx.ellipse(px, py, r, r * 0.8, 0, 0, Math.PI * 2);
      fpCtx.fill();
    });
  }
  const footpathStone = configureTexture(fpCanvas, 1, 1, maxAnisotropy, true);
  createdTextures.push(footpathStone);

  // 6. Heavy Timber Doors (neutral plank base tinted dark red or dark green per building, H-031)
  const doorCanvas = document.createElement('canvas');
  doorCanvas.width = 256;
  doorCanvas.height = 256;
  const dCtx = doorCanvas.getContext('2d')!;
  dCtx.fillStyle = '#dcd6ca';
  dCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    dCtx.fillStyle = x % 32 === 0 ? '#e4ded2' : '#d2ccc0';
    dCtx.fillRect(x, 0, 14, 256);
  }
  // Center seam & cross braces + iron strap hinges
  dCtx.fillStyle = '#2b2722';
  dCtx.fillRect(126, 0, 4, 256);
  dCtx.fillStyle = '#202224';
  dCtx.fillRect(0, 48, 86, 12);
  dCtx.fillRect(0, 194, 86, 12);
  dCtx.fillRect(170, 48, 86, 12);
  dCtx.fillRect(170, 194, 86, 12);
  const timberDoors = configureTexture(doorCanvas, 1, 1, maxAnisotropy, true);
  timberDoors.wrapS = THREE.ClampToEdgeWrapping;
  timberDoors.wrapT = THREE.ClampToEdgeWrapping;
  createdTextures.push(timberDoors);

  // 7. Bluestone Cobblestones (color + bump)
  const cobbleCanvas = document.createElement('canvas');
  cobbleCanvas.width = 512;
  cobbleCanvas.height = 512;
  const cCtx = cobbleCanvas.getContext('2d')!;
  const cobbleBumpCanvas = document.createElement('canvas');
  cobbleBumpCanvas.width = 512;
  cobbleBumpCanvas.height = 512;
  const cbCtx = cobbleBumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#221e1b';
  cCtx.fillRect(0, 0, 512, 512);
  cbCtx.fillStyle = '#141210';
  cbCtx.fillRect(0, 0, 512, 512);

  const randCob = seededNoise(409);
  const cobRows = 16;
  const cobH = 512 / cobRows;
  for (let r = 0; r < cobRows; r++) {
    const cobCols = 10;
    const cobW = 512 / cobCols;
    const off = (r % 2) * (cobW * 0.5);
    for (let c = -1; c <= cobCols; c++) {
      const x = c * cobW + off;
      const y = r * cobH;
      const tone = 74 + Math.floor(randCob() * 28);
      const warm = Math.floor(randCob() * 10);
      cCtx.fillStyle = `rgb(${tone + warm},${tone + Math.floor(warm * 0.7)},${tone + 4})`;
      cCtx.beginPath();
      cCtx.roundRect(x + 2.5, y + 2.5, cobW - 5, cobH - 5, 5);
      cCtx.fill();

      const bVal = 175 + Math.floor(randCob() * 70);
      cbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      cbCtx.beginPath();
      cbCtx.roundRect(x + 3, y + 3, cobW - 6, cobH - 6, 6);
      cbCtx.fill();
    }
  }
  const cobbles = configureTexture(cobbleCanvas, 18, 18, maxAnisotropy, true);
  const cobblesBump = configureTexture(cobbleBumpCanvas, 18, 18, maxAnisotropy, false);
  const cobblesNormal = configureTexture(heightToNormalCanvas(cobbleBumpCanvas, 4.4), 18, 18, maxAnisotropy, false);
  cobblesNormal.colorSpace = THREE.NoColorSpace;
  createdTextures.push(cobbles, cobblesBump, cobblesNormal);

  // 8. Compacted Oamaru Limestone Macadam Road
  const macCanvas = document.createElement('canvas');
  macCanvas.width = 512;
  macCanvas.height = 512;
  const mCtx = macCanvas.getContext('2d')!;
  mCtx.fillStyle = '#9b8d75';
  mCtx.fillRect(0, 0, 512, 512);
  const randMac = seededNoise(777);
  for (let i = 0; i < 9000; i++) {
    const x = randMac() * 512;
    const y = randMac() * 512;
    const sz = 1 + randMac() * 3;
    const shade = 125 + Math.floor(randMac() * 55);
    mCtx.fillStyle = `rgba(${shade + 14},${shade + 4},${shade - 10},0.55)`;
    mCtx.fillRect(x, y, sz, sz);
  }
  mCtx.fillStyle = 'rgba(72, 62, 48, 0.12)';
  mCtx.fillRect(110, 0, 48, 512);
  mCtx.fillRect(354, 0, 48, 512);
  const macadam = configureTexture(macCanvas, 20, 20, maxAnisotropy, true);
  createdTextures.push(macadam);

  // 8b. Thames & Tyne Streets: Pale Unsealed Limestone Shingle / Macadam with Faint Wheel Ruts & Horse Dung Patches (C-066 / H-039)
  const ttCanvas = document.createElement('canvas');
  ttCanvas.width = 1024;
  // Twice as fine along the street as the numbers below, which count 512 to the 14 m of the picture.
  ttCanvas.height = 1024;
  const ttCtx = ttCanvas.getContext('2d')!;
  ttCtx.scale(1, 2);
  const randTT = seededNoise(191401);

  // Pale dusty limestone shingle base (warmer & noticeably lighter than general town macadam)
  const roadGrad = ttCtx.createLinearGradient(0, 0, 1024, 0);
  roadGrad.addColorStop(0, '#b5a88e');
  roadGrad.addColorStop(0.12, '#c2b69d');
  roadGrad.addColorStop(0.5, '#cbc0a8');
  roadGrad.addColorStop(0.88, '#c2b69d');
  roadGrad.addColorStop(1, '#b5a88e');
  ttCtx.fillStyle = roadGrad;
  ttCtx.fillRect(0, 0, 1024, 512);

  /** A round stone or crumb of `cm` centimetres (the picture is 15.5 m across and 14 m along), drawn again over the edge it crosses. */
  const crumb = (x: number, y: number, cm: number, stretch = 1) => {
    const [rx, ry] = [cm / 1.51 / 2, ((cm / 2.73) * stretch) / 2];
    for (const dy of [0, -512, 512]) {
      if (y + dy < -ry || y + dy > 512 + ry) continue;
      ttCtx.beginPath();
      ttCtx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
      ttCtx.fill();
    }
  };
  // Broad soft patches where the road is dustier or barer: at a distance they are all that a gravel road shows (REF-059).
  for (let i = 0; i < 70; i++) {
    const [x, y, r] = [randTT() * 1024, randTT() * 512, 30 + randTT() * 90];
    const tone = randTT() > 0.5 ? '126,113,92' : '226,217,198';
    for (const dy of [0, -512, 512]) {
      const g = ttCtx.createRadialGradient(x, y + dy, 0, x, y + dy, r);
      g.addColorStop(0, `rgba(${tone},0.16)`);
      g.addColorStop(1, `rgba(${tone},0)`);
      ttCtx.fillStyle = g;
      ttCtx.fillRect(x - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  // Drawn-out scratches of hooves and tyres along the street.
  for (let i = 0; i < 900; i++) {
    ttCtx.fillStyle = randTT() > 0.5 ? 'rgba(122,110,90,0.05)' : 'rgba(232,224,206,0.06)';
    crumb(randTT() * 1024, randTT() * 512, 2 + randTT() * 3, 12 + randTT() * 26);
  }
  // The gravel itself, 1.5 to 4 cm: many, small and faint, never a flat fleck.
  for (let i = 0; i < 42000; i++) {
    const tone = 128 + Math.floor(randTT() * 96);
    ttCtx.fillStyle = `rgba(${tone + 10},${tone + 2},${tone - 16},0.34)`;
    crumb(randTT() * 1024, randTT() * 512, 1.5 + randTT() * randTT() * 3);
  }

  // Windblown pale limestone dust drifts along carriageway shoulders & crown
  for (let d = 0; d < 28; d++) {
    const side = d % 2 === 0 ? 45 + randTT() * 120 : 860 + randTT() * 120;
    const dy = randTT() * 512;
    const dw = 28 + randTT() * 56;
    const dh = 40 + randTT() * 90;
    const reach = Math.max(dw, dh);
    for (const shift of [0, -512, 512]) {
      const dustGrad = ttCtx.createRadialGradient(side, dy + shift, 4, side, dy + shift, reach);
      dustGrad.addColorStop(0, 'rgba(232, 224, 206, 0.22)');
      dustGrad.addColorStop(1, 'rgba(232, 224, 206, 0)');
      ttCtx.fillStyle = dustGrad;
      ttCtx.fillRect(side - reach, dy + shift - reach, reach * 2, reach * 2);
    }
  }

  // Faint wheel ruts along direction of travel (vertical Y -> world Z): left & right carriageway tracks
  const rutCenters = [228, 372, 652, 796];
  const horseCenters = [300, 724];
  for (let y = 0; y < 512; y += 2) {
    const phase = (y / 512) * Math.PI * 2;
    const wobbleA = Math.sin(phase) * 3.5 + Math.cos(phase * 2) * 1.6;
    const wobbleB = Math.cos(phase + 0.9) * 3.2 + Math.sin(phase * 2) * 1.4;
    for (let r = 0; r < rutCenters.length; r++) {
      const rx = rutCenters[r] + (r % 2 === 0 ? wobbleA : wobbleB);
      // Darker compacted wheel trough
      ttCtx.fillStyle = 'rgba(132, 118, 96, 0.14)';
      ttCtx.fillRect(rx - 14, y, 28, 2);
      ttCtx.fillStyle = 'rgba(116, 102, 82, 0.11)';
      ttCtx.fillRect(rx - 6, y, 12, 2);
      // Pale displaced dust lips flanking the wheel rut
      ttCtx.fillStyle = 'rgba(230, 222, 204, 0.11)';
      ttCtx.fillRect(rx - 22, y, 7, 2);
      ttCtx.fillRect(rx + 15, y, 7, 2);
    }
    // Subtle worn horse-trodden track between wheel ruts
    for (let h = 0; h < horseCenters.length; h++) {
      const hx = horseCenters[h] + Math.sin(phase + h) * 3;
      ttCtx.fillStyle = 'rgba(150, 136, 112, 0.08)';
      ttCtx.fillRect(hx - 16, y, 32, 2);
    }
  }

  // Sparse organic horse-dung patches & straw flecks along the horse lanes
  for (let p = 0; p < 10; p++) {
    const laneCenter = horseCenters[p % horseCenters.length];
    const px = laneCenter + (randTT() - 0.5) * 95;
    const py = randTT() * 512;
    const clusterCount = 7 + Math.floor(randTT() * 8);
    for (let c = 0; c < clusterCount; c++) {
      const [cx, cy] = [px + (randTT() + randTT() - 1) * 17, py + (randTT() + randTT() - 1) * 9];
      ttCtx.fillStyle = randTT() > 0.4 ? 'rgba(86, 68, 44, 0.5)' : 'rgba(104, 83, 52, 0.42)';
      crumb(cx, cy, 5 + randTT() * 5);
      ttCtx.fillStyle = 'rgba(164, 140, 96, 0.3)';
      crumb(cx + randTT() * 6 - 3, cy + randTT() * 3 - 1.5, 1.6, 2);
    }
  }

  const thamesTyneMacadam = configureTexture(ttCanvas, 1, 1, maxAnisotropy, true);
  createdTextures.push(thamesTyneMacadam);

  // 8c. One sheet for the edge of the road (KERB_SHEET): setts of a channel, long pale kerb stones, crossing slabs, the earth of a sunken gutter. 5.6 m along.
  const chCanvas = document.createElement('canvas');
  chCanvas.width = KERB_SHEET_PX;
  chCanvas.height = 512;
  const chCtx = chCanvas.getContext('2d')!;
  const randCh = seededNoise(191402);
  chCtx.fillStyle = '#5d574f';
  chCtx.fillRect(0, 0, 128, 512);

  const chCols = 1;
  const chRows = 14;
  const chW = 56 / chCols;
  const chH = 512 / chRows;
  for (let r = 0; r < chRows; r++) {
    for (let c = 0; c < chCols; c++) {
      const sx = c * chW;
      const sy = r * chH + (c % 2 === 1 ? chH * 0.5 : 0);
      const v = 104 + Math.floor(randCh() * 24);
      const drawSett = (yPos: number) => {
        chCtx.fillStyle = `rgb(${v + 6},${v + 2},${v - 5})`;
        chCtx.fillRect(sx + 3, yPos + 2.5, chW - 6, chH - 5);
        for (let g = 0; g < 14; g++) {
          chCtx.fillStyle = randCh() > 0.5 ? 'rgba(66,60,52,0.22)' : 'rgba(176,166,148,0.22)';
          chCtx.fillRect(sx + 5 + randCh() * (chW - 10), yPos + 4 + randCh() * (chH - 8), 2.5, 2.5);
        }
      };
      drawSett(sy);
      if (sy + chH > 512) drawSett(sy - 512);
    }
  }
  // The dish lies deepest and darkest under the kerb (u = 0), as in REF-059.
  const dishGrad = chCtx.createLinearGradient(0, 0, 56, 0);
  dishGrad.addColorStop(0, 'rgba(34, 30, 25, 0.78)');
  dishGrad.addColorStop(0.35, 'rgba(48, 43, 36, 0.5)');
  dishGrad.addColorStop(0.7, 'rgba(72, 66, 58, 0.22)');
  dishGrad.addColorStop(1, 'rgba(202, 190, 166, 0.18)');
  chCtx.fillStyle = dishGrad;
  chCtx.fillRect(0, 0, 56, 512);
  // Kerb stones of 1.2 to 1.7 m, as long as the worn ones in the Burton plate (REF-078).
  let kerbAt = 0;
  for (const long of [1.45, 1.2, 1.7, 1.25]) {
    const [y, h] = [(kerbAt / 5.6) * 512, (long / 5.6) * 512];
    const v = 176 + Math.floor(randCh() * 18);
    chCtx.fillStyle = `rgb(${v + 6},${v - 3},${v - 24})`;
    chCtx.fillRect(56, y, 48, h);
    for (let g = 0; g < 420; g++) {
      chCtx.fillStyle = randCh() > 0.5 ? 'rgba(92,82,66,0.12)' : 'rgba(232,224,204,0.14)';
      chCtx.beginPath();
      chCtx.ellipse(57 + randCh() * 46, y + 1 + randCh() * (h - 2), 0.5 + randCh() * 1.1, 0.4 + randCh() * 0.6, 0, 0, Math.PI * 2);
      chCtx.fill();
    }
    chCtx.fillStyle = 'rgba(66,57,45,0.75)';
    chCtx.fillRect(56, y, 48, 1);
    kerbAt += long;
  }
  chCtx.fillStyle = '#7d766a';
  chCtx.fillRect(104, 0, 24, 512);
  for (let g = 0; g < 500; g++) {
    chCtx.fillStyle = randCh() > 0.5 ? 'rgba(60,54,46,0.2)' : 'rgba(168,160,144,0.2)';
    chCtx.fillRect(104 + randCh() * 22, randCh() * 509, 2.5, 2.5);
  }

  // The sunken gutter (128 to 192): wet earth at the foot of the kerb, washed gravel up the cut edge of the road.
  const earthGrad = chCtx.createLinearGradient(128, 0, 192, 0);
  for (const [at, colour] of [[0, '#2f2a23'], [0.3, '#3d372e'], [0.68, '#4a4338'], [0.8, '#5a5144'], [1, '#93866e']] as const) earthGrad.addColorStop(at, colour);
  chCtx.fillStyle = earthGrad;
  chCtx.fillRect(128, 0, 64, 512);
  for (let g = 0; g < 1500; g++) {
    const [x, y, r] = [129 + randCh() * 62, randCh() * 512, 0.4 + randCh() * 1.1];
    chCtx.fillStyle = randCh() > 0.45 ? 'rgba(24,20,15,0.32)' : 'rgba(150,138,116,0.2)';
    chCtx.beginPath();
    chCtx.ellipse(x, y, r, r * (0.7 + randCh()), 0, 0, Math.PI * 2);
    chCtx.fill();
  }

  if (KERB_SHEET_PX > 192) drawGutter1911(chCtx, randCh);

  const gutterChannel = configureTexture(chCanvas, 1, 1, maxAnisotropy, true);
  gutterChannel.wrapS = THREE.ClampToEdgeWrapping;
  gutterChannel.wrapT = THREE.RepeatWrapping;
  createdTextures.push(gutterChannel);

  // 9. Muddy Rutted Track
  const mudCanvas = document.createElement('canvas');
  mudCanvas.width = 512;
  mudCanvas.height = 512;
  const muCtx = mudCanvas.getContext('2d')!;
  muCtx.fillStyle = '#534332';
  muCtx.fillRect(0, 0, 512, 512);
  const randMud = seededNoise(314);
  for (let i = 0; i < 6500; i++) {
    const x = randMud() * 512;
    const y = randMud() * 512;
    const sz = 2 + randMud() * 5;
    const dark = 55 + Math.floor(randMud() * 45);
    muCtx.fillStyle = `rgba(${dark + 22},${dark + 10},${dark - 4},0.45)`;
    muCtx.fillRect(x, y, sz, sz * 1.4);
  }
  muCtx.fillStyle = 'rgba(34, 27, 19, 0.45)';
  muCtx.fillRect(95, 0, 56, 512);
  muCtx.fillRect(360, 0, 56, 512);
  const mud = configureTexture(mudCanvas, 12, 12, maxAnisotropy, true);
  createdTextures.push(mud);

  // 10. Wharf Timber Planks
  const wharfCanvas = document.createElement('canvas');
  wharfCanvas.width = 512;
  wharfCanvas.height = 512;
  const wCtx = wharfCanvas.getContext('2d')!;
  wCtx.fillStyle = '#5d4d3c';
  wCtx.fillRect(0, 0, 512, 512);
  const randWharf = seededNoise(888);
  const planks = 12;
  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const base = 85 + Math.floor(randWharf() * 26);
    wCtx.fillStyle = `rgb(${base + 14},${base},${base - 14})`;
    wCtx.fillRect(0, y + 2, 512, plankH - 3);
    for (let s = 0; s < 16; s++) {
      wCtx.fillStyle = 'rgba(38,28,18,0.18)';
      wCtx.fillRect(0, y + 4 + randWharf() * (plankH - 8), 512, 1.5);
    }
    wCtx.fillStyle = '#2a2118';
    wCtx.fillRect(0, y, 512, 2.5);
  }
  const wharfTimber = configureTexture(wharfCanvas, 8, 12, maxAnisotropy, true);
  createdTextures.push(wharfTimber);

  // 11. Corrugated Iron Roof
  const ironCanvas = document.createElement('canvas');
  ironCanvas.width = 256;
  ironCanvas.height = 256;
  const iCtx = ironCanvas.getContext('2d')!;
  for (let x = 0; x < 256; x += 8) {
    const grad = iCtx.createLinearGradient(x, 0, x + 8, 0);
    grad.addColorStop(0, '#5a5f63');
    grad.addColorStop(0.5, '#8c9296');
    grad.addColorStop(1, '#494e52');
    iCtx.fillStyle = grad;
    iCtx.fillRect(x, 0, 8, 256);
  }
  const randIron = seededNoise(505);
  for (let i = 0; i < 40; i++) {
    iCtx.fillStyle = 'rgba(116, 68, 42, 0.12)';
    iCtx.fillRect(randIron() * 256, randIron() * 256, 6 + randIron() * 14, 18 + randIron() * 45);
  }
  const corrugatedIron = configureTexture(ironCanvas, 4, 3, maxAnisotropy, true);
  createdTextures.push(corrugatedIron);

  // 11b. Edwardian Cream / Fawn Bevelled Weatherboard Siding (H-031)
  const wbCanvas = document.createElement('canvas');
  wbCanvas.width = 256;
  wbCanvas.height = 256;
  const wbCtx = wbCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#ddd0b4';
  wbCtx.fillRect(0, 0, 256, 256);
  const randWb = seededNoise(1900);
  const boardH = 32;
  for (let by = 0; by < 256; by += boardH) {
    const grad = wbCtx.createLinearGradient(0, by, 0, by + boardH);
    const v = Math.floor((randWb() - 0.5) * 10);
    grad.addColorStop(0, `rgb(${216 + v},${203 + v},${174 + v})`);
    grad.addColorStop(0.84, `rgb(${224 + v},${211 + v},${182 + v})`);
    grad.addColorStop(1, `rgb(${164 + v},${151 + v},${126 + v})`);
    wbCtx.fillStyle = grad;
    wbCtx.fillRect(0, by, 256, boardH);
    wbCtx.fillStyle = 'rgba(84, 70, 50, 0.34)';
    wbCtx.fillRect(0, by + boardH - 2, 256, 2);
  }
  const weatherboard = configureTexture(wbCanvas, 2, 2, maxAnisotropy, true);
  createdTextures.push(weatherboard);

  // 12. Otago Coastal Tussock & Grass
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = GRASS_GRAIN.size;
  grassCanvas.height = GRASS_GRAIN.size;
  const gCtx = grassCanvas.getContext('2d')!;
  // C-174: grain only. The colour of the grass is in GRASS_PALETTE (render/palette.ts).
  drawGrassGrain(gCtx, seededNoise(999));
  const grass = configureTexture(grassCanvas, 28, 28, maxAnisotropy, true);
  createdTextures.push(grass);

  // Dry limestone verge: packed gravel, no grass blades, so road edges
  // do not wear the same tussock print as the paddocks.
  const wornCanvas = document.createElement('canvas');
  wornCanvas.width = 512;
  wornCanvas.height = 512;
  const wornCtx = wornCanvas.getContext('2d')!;
  wornCtx.fillStyle = '#b3a48c';
  wornCtx.fillRect(0, 0, 512, 512);
  const randWorn = seededNoise(1204);
  for (let i = 0; i < 7000; i++) {
    const x = randWorn() * 512;
    const y = randWorn() * 512;
    const sz = 1 + randWorn() * 4;
    const shade = 138 + Math.floor(randWorn() * 70);
    wornCtx.fillStyle = `rgba(${shade + 8},${shade - 4},${shade - 22},0.7)`;
    wornCtx.fillRect(x, y, sz, sz);
  }
  wornCtx.strokeStyle = 'rgba(92, 78, 60, 0.35)';
  wornCtx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    wornCtx.beginPath();
    wornCtx.moveTo(randWorn() * 512, 0);
    wornCtx.lineTo(randWorn() * 512, 512);
    wornCtx.stroke();
  }
  const wornEarth = configureTexture(wornCanvas, 1, 1, maxAnisotropy, true);
  createdTextures.push(wornEarth);

  const loadFoliageCard = (url: string): THREE.Texture => {
    // Fetched in its turn (arrivals.ts); without the picture the cards are not seen, only the wood.
    const tex = new THREE.Texture(new Image());
    fetchFile(url).then((bytes) => {
      const here = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
      tex.image.onload = () => {
        URL.revokeObjectURL(here);
        tex.needsUpdate = true;
      };
      tex.image.src = here;
    }, console.warn);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    createdTextures.push(tex);
    return tex;
  };
  const foliage = loadFoliageCard(foliageAtlasUrl);

  // 13. Model T Brass Honeycomb Radiator Grille Texture
  const radCanvas = document.createElement('canvas');
  radCanvas.width = 256;
  radCanvas.height = 256;
  const radCtx = radCanvas.getContext('2d')!;
  radCtx.fillStyle = '#181410';
  radCtx.fillRect(0, 0, 256, 256);
  // Fine horizontal cooling fins & vertical water tubes
  for (let y = 4; y < 256; y += 8) {
    radCtx.fillStyle = y % 16 === 4 ? '#3d3121' : '#262017';
    radCtx.fillRect(0, y, 256, 3);
  }
  for (let x = 8; x < 256; x += 14) {
    radCtx.fillStyle = '#4f3f26';
    radCtx.fillRect(x, 0, 3, 256);
  }
  // Subtle bronze-brass honeycomb sheen
  radCtx.strokeStyle = 'rgba(186, 140, 62, 0.25)';
  radCtx.lineWidth = 1;
  radCtx.strokeRect(2, 2, 252, 252);
  const radiatorHoneycomb = configureTexture(radCanvas, 1, 1, maxAnisotropy, true);
  radiatorHoneycomb.wrapS = THREE.ClampToEdgeWrapping;
  radiatorHoneycomb.wrapT = THREE.ClampToEdgeWrapping;
  createdTextures.push(radiatorHoneycomb);

  // 14. Oamaru Chief Post Office Illuminated Clock Dial
  const clkCanvas = document.createElement('canvas');
  clkCanvas.width = 256;
  clkCanvas.height = 256;
  const clkCtx = clkCanvas.getContext('2d')!;
  clkCtx.fillStyle = '#f3ebd8';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 122, 0, Math.PI * 2);
  clkCtx.fill();
  clkCtx.strokeStyle = '#2d241b';
  // Two rings with the minutes between, and Roman figures that stand on the inner one, their feet to the pin.
  for (const [r, width] of [[121, 6], [82, 5]]) {
    clkCtx.lineWidth = width;
    clkCtx.beginPath();
    clkCtx.arc(128, 128, r, 0, Math.PI * 2);
    clkCtx.stroke();
  }
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  clkCtx.fillStyle = '#1e1914';
  clkCtx.font = 'bold 42px Georgia, serif';
  clkCtx.textAlign = 'center';
  clkCtx.textBaseline = 'middle';
  for (let i = 0; i < 60; i++) {
    clkCtx.save();
    clkCtx.translate(128, 128);
    clkCtx.rotate((i / 60) * Math.PI * 2);
    clkCtx.fillRect(i % 5 ? -1 : -2.5, -120, i % 5 ? 2 : 5, i % 5 ? 6 : 8);
    if (i % 5 === 0) {
      clkCtx.translate(0, -98);
      clkCtx.scale(0.78, 1);
      clkCtx.fillText(numerals[i / 5], 0, 1);
    }
    clkCtx.restore();
  }
  const clockFace = configureTexture(clkCanvas, 1, 1, maxAnisotropy, true);
  clockFace.wrapS = THREE.ClampToEdgeWrapping;
  clockFace.wrapT = THREE.ClampToEdgeWrapping;
  createdTextures.push(clockFace);

  // 15. Period Fascia & Weathered Ghost Sign Factory
  const fitFontSize = (
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    weight: string,
    startPx: number,
    minPx: number,
    fontFamily = 'Georgia, serif'
  ): string => {
    let sizePx = startPx;
    while (sizePx > minPx) {
      ctx.font = `${weight} ${sizePx}px ${fontFamily}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      sizePx -= 2;
    }
    const font = `${weight} ${sizePx}px ${fontFamily}`;
    ctx.font = font;
    return font;
  };

  const createSignTexture = (
    title: string,
    subtitle: string,
    bgColor = '#222b24',
    textColor = '#e6c57a',
    style: SignStyle = 'goldleaf'
  ): THREE.CanvasTexture => {
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 1024;
    sCanvas.height = 256;
    const ctx = sCanvas.getContext('2d')!;
    const randSign = seededNoise(title.length * 97 + subtitle.length * 31);
    const upperTitle = title.toUpperCase();

    if (style === 'ghost') {
      // Weathered Oamaru stone / painted mercantile ghost sign
      ctx.fillStyle = '#d3c6ab';
      ctx.fillRect(0, 0, 1024, 256);
      // Stone joints beneath weathered paint
      ctx.strokeStyle = 'rgba(110, 96, 74, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 1016, 124);
      ctx.strokeRect(4, 128, 1016, 124);

      ctx.fillStyle = 'rgba(42, 34, 26, 0.78)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fitFontSize(ctx, upperTitle, 940, 'bold', 58, 26);
      ctx.fillText(upperTitle, 512, 98, 940);

      const upperSub = subtitle.toUpperCase();
      fitFontSize(ctx, upperSub, 940, '600', 28, 18);
      ctx.fillStyle = 'rgba(72, 54, 38, 0.72)';
      ctx.fillText(upperSub, 512, 174, 940);

      // Natural stone flecking / weathering streaks
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = randSign() > 0.45 ? 'rgba(218, 206, 182, 0.34)' : 'rgba(148, 134, 108, 0.22)';
        ctx.fillRect(randSign() * 1024, randSign() * 256, 3 + randSign() * 10, 2 + randSign() * 6);
      }
    } else if (style === 'roofsign') {
      // Cast-iron / timber rooftop verandah fascia sign (M. SKINNER / BROWNLEES style)
      ctx.fillStyle = bgColor || '#1e1c1a';
      ctx.fillRect(0, 0, 1024, 256);
      ctx.strokeStyle = '#e7dfd0';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, 1004, 236);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f4eee0';
      fitFontSize(ctx, upperTitle, 920, 'bold', 80, 32);
      ctx.fillText(upperTitle, 512, 104, 920);
      const upperSub = subtitle.toUpperCase();
      fitFontSize(ctx, upperSub, 920, '600', 32, 18);
      ctx.fillStyle = '#d4c3a3';
      ctx.fillText(upperSub, 512, 188, 920);
    } else {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, 1024, 256);

      // Corner ornaments & double bevel border
      ctx.strokeStyle = textColor;
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, 996, 228);
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, 976, 208);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const hasSub = subtitle.trim().length > 0;
      const titleY = hasSub ? 105 : 128;

      // Subtle embossed shadow under gold-leaf serif lettering, fitted safely inside inner border
      fitFontSize(ctx, upperTitle, 900, 'bold', hasSub ? 56 : 64, 24);
      ctx.fillStyle = 'rgba(10, 8, 6, 0.55)';
      ctx.fillText(upperTitle, 515, titleY + 4, 900);

      ctx.fillStyle = textColor;
      ctx.fillText(upperTitle, 512, titleY, 900);

      if (hasSub) {
        fitFontSize(ctx, subtitle, 910, '500', 29, 16);
        ctx.fillStyle = '#f1e5c8';
        ctx.fillText(subtitle, 512, 178, 910);
      }
    }

    const tex = new THREE.CanvasTexture(sCanvas);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    createdTextures.push(tex);
    return tex;
  };

  // 16. 1914 Poster & Handbill Collage Texture (for civic kiosks & wharf noticeboards)
  const postCanvas = document.createElement('canvas');
  postCanvas.width = 512;
  postCanvas.height = 256;
  const poCtx = postCanvas.getContext('2d')!;
  poCtx.fillStyle = '#33281e';
  poCtx.fillRect(0, 0, 512, 256);
  const handbills = [
    { x: 14, y: 14, w: 148, h: 228, bg: '#ead9b7', fg: '#1e1915', accent: '#8e2420', top: 'OPERA HOUSE', mid: 'CONCERT', bot: 'SATURDAY 8 PM' },
    { x: 176, y: 14, w: 160, h: 110, bg: '#d6e0d5', fg: '#1c2b21', accent: '#234a35', top: 'UNION STEAM', mid: 'COASTAL CARGO', bot: 'SAILS TUESDAYS' },
    { x: 176, y: 134, w: 160, h: 108, bg: '#f0dfba', fg: '#251a11', accent: '#753f16', top: 'BUSHELLS', mid: 'BLUE LABEL TEA', bot: '1/10 PER LB' },
    { x: 350, y: 14, w: 148, h: 228, bg: '#e3cbb7', fg: '#1f1814', accent: '#1d3752', top: 'OAMARU', mid: 'MOTOR TRIALS', bot: 'HARBOUR ST' },
  ];
  handbills.forEach((hb) => {
    const safeW = hb.w - 24;
    poCtx.fillStyle = hb.bg;
    poCtx.fillRect(hb.x, hb.y, hb.w, hb.h);
    poCtx.strokeStyle = hb.accent;
    poCtx.lineWidth = 4;
    poCtx.strokeRect(hb.x + 5, hb.y + 5, hb.w - 10, hb.h - 10);
    poCtx.textAlign = 'center';
    poCtx.textBaseline = 'middle';
    poCtx.fillStyle = hb.accent;
    fitFontSize(poCtx, hb.top, safeW, 'bold', 17, 10);
    poCtx.fillText(hb.top, hb.x + hb.w * 0.5, hb.y + hb.h * 0.26, safeW);
    poCtx.fillStyle = hb.fg;
    fitFontSize(poCtx, hb.mid, safeW, 'bold', 20, 11);
    poCtx.fillText(hb.mid, hb.x + hb.w * 0.5, hb.y + hb.h * 0.54, safeW);
    fitFontSize(poCtx, hb.bot, safeW, '600', 13, 9);
    poCtx.fillText(hb.bot, hb.x + hb.w * 0.5, hb.y + hb.h * 0.79, safeW);
  });
  const posterCollage = configureTexture(postCanvas, 1, 1, maxAnisotropy, true);
  posterCollage.wrapS = THREE.ClampToEdgeWrapping;
  posterCollage.wrapT = THREE.ClampToEdgeWrapping;
  createdTextures.push(posterCollage);

  // 17. Vintage 1914 Advertising Generator (Gable Murals, Projecting Blade Signs & A-Frame Boards)
  const createVintageAdTexture = (
    headline: string,
    subline: string,
    bgColor: string,
    fgColor: string,
    accentColor: string,
    kind: 'mural' | 'blade' | 'aboard'
  ): THREE.CanvasTexture => {
    const adCanvas = document.createElement('canvas');
    adCanvas.width = kind === 'aboard' ? 384 : 512;
    adCanvas.height = kind === 'aboard' ? 512 : 320;
    const ctx = adCanvas.getContext('2d')!;
    const W = adCanvas.width;
    const H = adCanvas.height;
    const randAd = seededNoise(headline.length * 73 + subline.length * 19);

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, H);

    // Ornate double-rule period border
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = kind === 'mural' ? 8 : 6;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.strokeStyle = fgColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, W - 44, H - 44);

    ctx.fillStyle = accentColor;
    ctx.fillRect(36, kind === 'aboard' ? 82 : 60, W - 72, 4);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const safeAdW = W - 72;

    if (kind === 'aboard') {
      ctx.fillStyle = accentColor;
      fitFontSize(ctx, '1914 · OAMARU', safeAdW, 'bold', 28, 18);
      ctx.fillText('1914 · OAMARU', W * 0.5, 52, safeAdW);

      const words = headline.toUpperCase().split(' ');
      ctx.fillStyle = fgColor;
      if (words.length >= 2) {
        const mid = Math.ceil(words.length / 2);
        const line1 = words.slice(0, mid).join(' ');
        const line2 = words.slice(mid).join(' ');
        fitFontSize(ctx, line1, safeAdW, 'bold', 44, 22);
        ctx.fillText(line1, W * 0.5, 192, safeAdW);
        fitFontSize(ctx, line2, safeAdW, 'bold', 44, 22);
        ctx.fillText(line2, W * 0.5, 256, safeAdW);
      } else {
        const upperHead = headline.toUpperCase();
        fitFontSize(ctx, upperHead, safeAdW, 'bold', 44, 22);
        ctx.fillText(upperHead, W * 0.5, 224, safeAdW);
      }

      ctx.fillStyle = accentColor;
      ctx.fillRect(58, 336, W - 116, 4);

      ctx.fillStyle = fgColor;
      fitFontSize(ctx, subline, safeAdW, '600', 26, 15);
      ctx.fillText(subline, W * 0.5, 398, safeAdW);
    } else if (kind === 'blade') {
      const upperHead = headline.toUpperCase();
      const upperSub = subline.toUpperCase();
      ctx.fillStyle = fgColor;
      fitFontSize(ctx, upperHead, safeAdW, 'bold', 52, 22);
      ctx.fillText(upperHead, W * 0.5, H * 0.42, safeAdW);
      ctx.fillStyle = accentColor;
      fitFontSize(ctx, upperSub, safeAdW, '600', 26, 14);
      ctx.fillText(upperSub, W * 0.5, H * 0.7, safeAdW);
    } else {
      const upperHead = headline.toUpperCase();
      const upperSub = subline.toUpperCase();
      ctx.fillStyle = accentColor;
      fitFontSize(ctx, 'ESTABLISHED & WARRANTED', safeAdW, '600', 24, 15);
      ctx.fillText('ESTABLISHED & WARRANTED', W * 0.5, 42, safeAdW);

      ctx.fillStyle = fgColor;
      fitFontSize(ctx, upperHead, safeAdW, 'bold', 50, 22);
      ctx.fillText(upperHead, W * 0.5, H * 0.45, safeAdW);

      ctx.fillStyle = accentColor;
      ctx.fillRect(52, H * 0.63, W - 104, 4);

      ctx.fillStyle = fgColor;
      fitFontSize(ctx, upperSub, safeAdW, '600', 28, 15);
      ctx.fillText(upperSub, W * 0.5, H * 0.77, safeAdW);

      for (let i = 0; i < 360; i++) {
        ctx.fillStyle = randAd() > 0.5 ? 'rgba(218, 206, 182, 0.16)' : 'rgba(56, 46, 36, 0.14)';
        ctx.fillRect(randAd() * W, randAd() * H, 3 + randAd() * 9, 2 + randAd() * 5);
      }
    }

    const tex = new THREE.CanvasTexture(adCanvas);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    createdTextures.push(tex);
    return tex;
  };

  // 18. Dirty, Torn & Peeling 1914 Billboards / Pasted Wall Posters (for working-district walls & timber fences)
  const createPeelingPosterTexture = (
    headline: string,
    subline: string,
    bgColor: string,
    fgColor: string,
    accentColor: string,
    seed: number
  ): THREE.CanvasTexture => {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 512;
    pCanvas.height = 320;
    const ctx = pCanvas.getContext('2d')!;
    const W = pCanvas.width;
    const H = pCanvas.height;
    const randP = seededNoise(seed * 97 + headline.length * 31);

    // Backing wall stone/plaster showing behind torn edges
    ctx.fillStyle = '#8b7e68';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = randP() > 0.5 ? 'rgba(66,58,46,0.34)' : 'rgba(164,150,126,0.28)';
      ctx.fillRect(randP() * W, randP() * H, 4 + randP() * 14, 3 + randP() * 8);
    }

    // Earlier faded poster remnant peeking from underneath
    ctx.save();
    ctx.translate(10, 12);
    ctx.rotate(-0.025);
    ctx.fillStyle = '#c8b68e';
    ctx.fillRect(10, 10, W - 36, H - 34);
    ctx.fillStyle = 'rgba(92, 46, 36, 0.35)';
    ctx.fillRect(22, 34, W - 70, 26);
    ctx.restore();

    // Main weathered poster sheet clipped with jagged torn edges/corners
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(14, 18);
    ctx.lineTo(W - 68, 12);
    // Top-right curled/torn corner missing
    ctx.lineTo(W - 44, 34);
    ctx.lineTo(W - 22, 58);
    ctx.lineTo(W - 14, H - 36);
    // Bottom-right rip
    ctx.lineTo(W - 54, H - 14);
    ctx.lineTo(W * 0.58, H - 22);
    ctx.lineTo(W * 0.44, H - 12);
    // Bottom-left jagged tear
    ctx.lineTo(64, H - 16);
    ctx.lineTo(38, H - 46);
    ctx.lineTo(18, H - 72);
    ctx.lineTo(12, 86);
    ctx.lineTo(24, 56);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, H);

    // Faded vintage border
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 7;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.strokeStyle = fgColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 34, W - 68, H - 68);

    // Typography fitted cleanly inside torn sheet
    const safeW = W - 110;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accentColor;
    fitFontSize(ctx, 'OAMARU · 1914', safeW, 'bold', 22, 14);
    ctx.fillText('OAMARU · 1914', W * 0.5, 58, safeW);

    ctx.fillStyle = fgColor;
    fitFontSize(ctx, headline.toUpperCase(), safeW, 'bold', 48, 22);
    ctx.fillText(headline.toUpperCase(), W * 0.5, H * 0.46, safeW);

    ctx.fillStyle = accentColor;
    ctx.fillRect(68, H * 0.64, W - 136, 4);

    ctx.fillStyle = fgColor;
    fitFontSize(ctx, subline.toUpperCase(), safeW, '600', 24, 14);
    ctx.fillText(subline.toUpperCase(), W * 0.5, H * 0.77, safeW);

    // Sun-fading, rain drip streaks & grime splatters
    for (let d = 0; d < 18; d++) {
      const dx = 20 + randP() * (W - 40);
      const dw = 5 + randP() * 16;
      const dh = 60 + randP() * 210;
      const drip = ctx.createLinearGradient(0, 0, 0, dh);
      drip.addColorStop(0, 'rgba(54, 44, 32, 0.34)');
      drip.addColorStop(1, 'rgba(54, 44, 32, 0)');
      ctx.fillStyle = drip;
      ctx.fillRect(dx, 10, dw, dh);
    }

    // Peeled holes / blister scratches inside the advert showing raw backing
    for (let h = 0; h < 6; h++) {
      const hx = 45 + randP() * (W - 110);
      const hy = 40 + randP() * (H - 95);
      const hw = 18 + randP() * 44;
      const hh = 10 + randP() * 26;
      ctx.fillStyle = 'rgba(42, 34, 24, 0.42)';
      ctx.fillRect(hx + 2, hy + 2, hw, hh);
      ctx.fillStyle = '#8b7e68';
      ctx.fillRect(hx, hy, hw - 2, hh - 2);
    }

    // Rusty nail stains near corners
    [
      [34, 34],
      [W - 76, 30],
      [48, H - 56],
      [W - 58, H - 36],
    ].forEach(([nx, ny]) => {
      const rust = ctx.createLinearGradient(nx, ny, nx, ny + 38);
      rust.addColorStop(0, 'rgba(116, 48, 22, 0.65)');
      rust.addColorStop(1, 'rgba(116, 48, 22, 0)');
      ctx.fillStyle = rust;
      ctx.fillRect(nx - 4, ny, 8, 38);
    });

    // Paper-peel fold creases
    for (let f = 0; f < 360; f++) {
      ctx.fillStyle = randP() > 0.5 ? 'rgba(222, 210, 186, 0.24)' : 'rgba(58, 48, 36, 0.24)';
      ctx.fillRect(randP() * W, randP() * H, 3 + randP() * 11, 2 + randP() * 5);
    }
    ctx.restore();

    // Curled pale underside flap at top-right peeling corner + drop shadow
    ctx.fillStyle = 'rgba(26, 20, 14, 0.48)';
    ctx.beginPath();
    ctx.moveTo(W - 68, 12);
    ctx.lineTo(W - 22, 58);
    ctx.lineTo(W - 62, 66);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2d7be';
    ctx.beginPath();
    ctx.moveTo(W - 68, 12);
    ctx.lineTo(W - 22, 58);
    ctx.lineTo(W - 56, 56);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(pCanvas);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    createdTextures.push(tex);
    return tex;
  };

  return {
    limestone,
    limestoneBump,
    limestoneWeathered,
    limestoneRusticated,
    limestoneRusticatedBump,
    polychromeStone,
    castIronLace,
    balustradeStone,
    stripedAwning,
    footpathStone,
    timberDoors,
    posterCollage,
    cobbles,
    cobblesBump,
    cobblesNormal,
    macadam,
    thamesTyneMacadam,
    gutterChannel,
    mud,
    wharfTimber,
    corrugatedIron,
    weatherboard,
    grass,
    wornEarth,
    foliage,
    radiatorHoneycomb,
    clockFace,
    createSignTexture,
    createVintageAdTexture,
    createPeelingPosterTexture,
    dispose: () => {
      createdTextures.forEach((t) => t.dispose());
    },
  };
}
