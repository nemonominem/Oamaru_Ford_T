// C-122: builds the Thames Street veranda shopfronts that shopfrontPlan.ts lays out.
//
// Draw-call budget (OVERHAUL.md §2.5, Thames St +5% at most): every part of every shop is merged into
// one mesh per material, and the veranda posts are one instanced mesh per joinery colour, so all the
// shops together cost about ten draw calls. Posts stay separate instances so propColliders.ts derives a
// solid collider for each one (C-123: every post the car can reach is solid).
//
// Materials come only from the C-116 library (no inline materials). The shop windows reuse the
// world's shared shopfront glass so they light at dusk with every other shop window.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialLibrary } from './materialLibrary';
import { PALETTE, SIGNWRITING, hexToCss, type MaterialToken } from './palette';
import { SHOP_BODY, VERANDA, layoutShopfronts, type ShopLayout } from '../shopfrontPlan';

export interface ShopfrontFootprint {
  id: string;
  title: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface ShopfrontsBuild {
  group: THREE.Group;
  layouts: ShopLayout[];
  /** Body footprints for the footprint audit (yaw 0: x across the street, z along it). */
  footprints: ShopfrontFootprint[];
  drawCalls: number;
  dispose: () => void;
}

// Sign atlas: one canvas row per shop, all fascias share one texture and one material.
const ATLAS_W = 1024;
const ATLAS_ROW_H = 80;

function buildFasciaAtlas(layouts: readonly ShopLayout[]): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const rows = layouts.length;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_ROW_H * rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const gilt = hexToCss(SIGNWRITING.gilt);
  const cream = hexToCss(SIGNWRITING.cream);
  layouts.forEach((l, r) => {
    const y0 = r * ATLAS_ROW_H;
    ctx.fillStyle = hexToCss(PALETTE[l.occupant.joinery].color);
    ctx.fillRect(0, y0, ATLAS_W, ATLAS_ROW_H);
    // Painted bead line round the board.
    ctx.strokeStyle = cream;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.strokeRect(5, y0 + 5, ATLAS_W - 10, ATLAS_ROW_H - 10);
    ctx.globalAlpha = 1;
    if (!l.occupant.name) return;
    // The row maps onto a board `fasciaAspect` wide: squeeze the lettering so it reads at true proportions.
    const sx = (ATLAS_W / ATLAS_ROW_H) / l.fasciaAspect;
    const drawW = ATLAS_W / sx;
    ctx.save();
    ctx.translate(ATLAS_W / 2, y0);
    ctx.scale(sx, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const name = l.occupant.name.toUpperCase();
    let size = 40;
    ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
    while (size > 16 && ctx.measureText(name).width > drawW * 0.9) {
      size -= 2;
      ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
    }
    // Shadowed gilt letters, the trade below in cream.
    ctx.globalAlpha = SIGNWRITING.shadowAlpha;
    ctx.fillStyle = hexToCss(SIGNWRITING.shadow);
    ctx.fillText(name, 1.5, ATLAS_ROW_H * 0.4 + 1.5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = gilt;
    ctx.fillText(name, 0, ATLAS_ROW_H * 0.4);
    if (l.occupant.trade) {
      const trade = l.occupant.trade.toUpperCase();
      let ts = 17;
      ctx.font = `600 ${ts}px Georgia, 'Times New Roman', serif`;
      while (ts > 10 && ctx.measureText(trade).width > drawW * 0.8) {
        ts -= 1;
        ctx.font = `600 ${ts}px Georgia, 'Times New Roman', serif`;
      }
      ctx.fillStyle = cream;
      ctx.fillText(trade, 0, ATLAS_ROW_H * 0.77);
    }
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.name = 'shopfront-fascia-atlas';
  tex.needsUpdate = true;
  return tex;
}

export function buildVerandaShopfronts(opts: {
  library: MaterialLibrary;
  /** The world's shared shopfront glass (lit at dusk by the world's lighting pass). */
  glass: THREE.Material;
  groundAt: (x: number, z: number) => number;
}): ShopfrontsBuild {
  const { library, glass, groundAt } = opts;
  const layouts = layoutShopfronts();
  const owned: { dispose: () => void }[] = [];
  const parts = new Map<string, THREE.BufferGeometry[]>();
  const add = (key: string, geo: THREE.BufferGeometry) => {
    let list = parts.get(key);
    if (!list) {
      list = [];
      parts.set(key, list);
    }
    list.push(geo);
  };
  // Axis-aligned box in world coordinates (x across the street, z along it).
  const box = (key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    add(key, g);
  };

  const footprints: ShopfrontFootprint[] = [];
  const postsByJoinery = new Map<MaterialToken, { x: number; y: number; z: number; h: number }[]>();

  layouts.forEach((l, row) => {
    const { slot, occupant, outward, frontX, body } = l;
    const zMid = (slot.zMin + slot.zMax) / 2;
    const width = slot.zMax - slot.zMin;
    // Footpath level at the shop door; the body reaches below the lowest corner so it never floats.
    const g = groundAt(frontX + outward * 0.6, zMid);
    const corners = [
      groundAt(body.xMin, body.zMin),
      groundAt(body.xMin, body.zMax),
      groundAt(body.xMax, body.zMin),
      groundAt(body.xMax, body.zMax),
    ];
    const bottom = Math.min(g, ...corners) - 0.4;
    const z0 = slot.zMin + 0.02;
    const z1 = slot.zMax - 0.02;

    // Body, parapet cornice and the roof behind it.
    box('whitestone.ashlar', body.xMin, body.xMax, bottom, g + SHOP_BODY.parapetTopM, z0, z1);
    const cornX = frontX + outward * 0.16;
    box('whitestone.dressed', Math.min(frontX - outward * 0.3, cornX), Math.max(frontX - outward * 0.3, cornX),
      g + SHOP_BODY.parapetTopM - 0.24, g + SHOP_BODY.parapetTopM + 0.06, z0 - 0.06, z1 + 0.06);
    const roofX0 = frontX - outward * 0.5;
    const roofX1 = frontX - outward * (slot.depthM - 0.15);
    box(occupant.roof, Math.min(roofX0, roofX1), Math.max(roofX0, roofX1),
      g + SHOP_BODY.parapetTopM - 0.02, g + SHOP_BODY.parapetTopM + 0.04, z0 + 0.2, z1 - 0.2);

    // Shopfront: pilasters, stallboards, two display windows and a recessed door.
    const faceX = frontX + outward * 0.06;
    const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
    const [px0, px1] = span(frontX, frontX + outward * 0.14);
    const pil = SHOP_BODY.pilasterW;
    box(occupant.joinery, px0, px1, g - 0.05, g + VERANDA.roofAtWallM, z0, z0 + pil);
    box(occupant.joinery, px0, px1, g - 0.05, g + VERANDA.roofAtWallM, z1 - pil, z1);
    const dHalf = SHOP_BODY.doorW / 2;
    const winSpans: [number, number][] = [
      [z0 + pil + 0.08, zMid - dHalf - 0.14],
      [zMid + dHalf + 0.14, z1 - pil - 0.08],
    ];
    const [sx0, sx1] = span(frontX, faceX + outward * 0.05);
    const [gx0, gx1] = span(faceX, faceX + outward * 0.05);
    for (const [wa, wb] of winSpans) {
      if (wb - wa < 0.6) continue;
      box(occupant.joinery, sx0, sx1, g - 0.05, g + SHOP_BODY.stallboardM, wa, wb);
      box('glass', gx0, gx1, g + SHOP_BODY.stallboardM, g + SHOP_BODY.windowTopM, wa, wb);
      // Transom rail above the glass.
      box(occupant.joinery, sx0, sx1, g + SHOP_BODY.windowTopM, g + SHOP_BODY.windowTopM + 0.14, wa, wb);
    }
    // Panelled door between the windows, upper half glazed, on a dressed stone step.
    const [dx0, dx1] = span(frontX, faceX + outward * 0.03);
    box(occupant.joinery, dx0, dx1, g - 0.05, g + SHOP_BODY.doorH, zMid - dHalf, zMid + dHalf);
    const [dg0, dg1] = span(faceX + outward * 0.03, faceX + outward * 0.05);
    box('glass', dg0, dg1, g + 1.3, g + SHOP_BODY.doorH - 0.18, zMid - dHalf + 0.16, zMid + dHalf - 0.16);
    const [st0, st1] = span(frontX, frontX + outward * 0.42);
    box('whitestone.dressed', st0, st1, g - 0.3, g + 0.07, zMid - dHalf - 0.1, zMid + dHalf + 0.1);
    // Box over the door (lintel) up to the transom line.
    box(occupant.joinery, dx0, dx1, g + SHOP_BODY.doorH, g + SHOP_BODY.windowTopM + 0.14, zMid - dHalf - 0.14, zMid + dHalf + 0.14);

    // Veranda roof: corrugated iron falling from the wall to the fascia.
    const edgeX = l.verandaEdgeX;
    const run = Math.abs(edgeX - frontX) - 0.06;
    const drop = VERANDA.roofAtWallM - VERANDA.roofAtEdgeM;
    const roof = new THREE.BoxGeometry(Math.hypot(run, drop), 0.05, width - 0.04);
    roof.rotateZ(outward === -1 ? Math.atan2(drop, run) : -Math.atan2(drop, run));
    roof.translate(frontX + outward * (run / 2), g + (VERANDA.roofAtWallM + VERANDA.roofAtEdgeM) / 2, zMid);
    add(occupant.roof, roof);

    // Fascia board (joinery back) and its signwritten face from the shared atlas.
    const [fx0, fx1] = span(edgeX - outward * 0.07, edgeX - outward * 0.005);
    box(occupant.joinery, fx0, fx1, g + VERANDA.fasciaBottomM, g + VERANDA.fasciaTopM, slot.zMin, slot.zMax);
    const face = new THREE.PlaneGeometry(width, VERANDA.fasciaTopM - VERANDA.fasciaBottomM);
    face.rotateY(outward === -1 ? -Math.PI / 2 : Math.PI / 2);
    face.translate(edgeX + outward * 0.002, g + (VERANDA.fasciaBottomM + VERANDA.fasciaTopM) / 2, zMid);
    const uv = face.attributes.uv as THREE.BufferAttribute;
    const vTop = 1 - row / layouts.length;
    const vBot = 1 - (row + 1) / layouts.length;
    for (let i = 0; i < uv.count; i++) uv.setY(i, vBot + uv.getY(i) * (vTop - vBot));
    add('sign.fascia', face);

    // Posts: own ground under each, up to the fascia.
    let list = postsByJoinery.get(occupant.joinery);
    if (!list) {
      list = [];
      postsByJoinery.set(occupant.joinery, list);
    }
    for (const p of l.posts) {
      const pg = groundAt(p.x, p.z);
      const top = g + VERANDA.fasciaBottomM;
      list.push({ x: p.x, y: pg - 0.04, z: p.z, h: top - (pg - 0.04) });
    }

    footprints.push({
      id: `shopfront-${slot.id.toLowerCase()}`,
      title: occupant.name ?? `Thames St shop ${slot.id}`,
      x: (body.xMin + body.xMax) / 2,
      z: zMid,
      width: body.xMax - body.xMin,
      depth: slot.zMax - slot.zMin - 0.04,
    });
  });

  const group = new THREE.Group();
  group.name = 'Thames St veranda shopfronts';
  let drawCalls = 0;
  for (const [key, geos] of parts) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    owned.push(merged);
    let mat: THREE.Material;
    if (key === 'glass') mat = glass;
    else if (key === 'sign.fascia') {
      const atlas = buildFasciaAtlas(layouts);
      if (atlas) owned.push(atlas);
      mat = library.getWithMap('sign.fascia', atlas);
    } else mat = library.get(key as MaterialToken);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = `Shopfronts: ${key}`;
    mesh.castShadow = key !== 'glass' && key !== 'sign.fascia';
    mesh.receiveShadow = true;
    group.add(mesh);
    drawCalls += 1;
  }

  const postGeo = new THREE.BoxGeometry(VERANDA.postSizeM, 1, VERANDA.postSizeM);
  postGeo.translate(0, 0.5, 0);
  owned.push(postGeo);
  const m = new THREE.Matrix4();
  for (const [token, posts] of postsByJoinery) {
    if (posts.length === 0) continue;
    const inst = new THREE.InstancedMesh(postGeo, library.get(token), posts.length);
    posts.forEach((p, i) => {
      m.makeScale(1, p.h, 1).setPosition(p.x, p.y, p.z);
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.name = 'Shop veranda post';
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
    drawCalls += 1;
  }

  return {
    group,
    layouts,
    footprints,
    drawCalls,
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}
