// C-122: builds the Thames Street veranda shopfronts that shopfrontPlan.ts lays out.
//
// Draw-call budget (OVERHAUL.md §2.5, Thames St +5% at most): every part of every shop is merged into
// one mesh per material, and the veranda posts are one instanced mesh per joinery colour, so all the
// shops together cost about ten draw calls. Posts stay separate instances so propColliders.ts derives a
// solid collider for each one (C-123: every post the car can reach is solid).
//
// Materials come only from the C-116 library (no inline materials). The windows and the open door are the town's shared openings
// (U-041): openings.ts places them, `room` in shopfrontPlan.ts says what kind of shop is behind them.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialLibrary } from './materialLibrary';
import { PALETTE, SIGNWRITING, hexToCss, type MaterialToken } from './palette';
import type { OpeningsMaterial } from './openingsMaterial';
import { openingPanes } from './openingsMesh';
import { layoutShop } from '../openings';
import { SHOP_BODY, layoutShopfronts, verandaFrame, type VerandaTimber, type ShopLayout, type VerandaShape } from '../shopfrontPlan';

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
/** A veranda post one metre high, foot at the ground: turned (plinth, shaft, collar, cap) or square. Shares of the height from REF-059. */
function postGeometry(kind: VerandaShape['post']): THREE.BufferGeometry {
  const block = (size: number, y0: number, y1: number) => new THREE.BoxGeometry(size, y1 - y0, size).translate(0, (y0 + y1) / 2, 0);
  if (kind === 'square') return block(0.12, 0, 1);
  const shaft = new THREE.CylinderGeometry(0.068, 0.076, 0.83, 8, 1, true).translate(0, 0.545, 0);
  const pieces = [block(0.2, 0, 0.14), shaft, block(0.175, 0.6, 0.625), block(0.19, 0.93, 1)];
  const out = mergeGeometries(pieces, false)!;
  pieces.forEach((p) => p.dispose());
  return out;
}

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
  /** The town's shared doors, windows and rooms (U-041). */
  openings: OpeningsMaterial;
  groundAt: (x: number, z: number) => number;
}): ShopfrontsBuild {
  const { library, openings, groundAt } = opts;
  const layouts = layoutShopfronts();
  const owned: { dispose: () => void }[] = [];
  const parts = new Map<string, THREE.BufferGeometry[]>();
  /** The two groups of shops, either side of the wharf road: each is drawn only when it is in the picture. */
  let block = '';
  const add = (material: string, geo: THREE.BufferGeometry) => {
    const key = `${material}|${block}`;
    let list = parts.get(key);
    if (!list) {
      list = [];
      parts.set(key, list);
    }
    list.push(geo);
  };
  // Axis-aligned box in world coordinates (x across the street, z along it).
  // `buried` names faces that lie inside another piece and are left out: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z.
  const box = (key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, buried: readonly number[] = []) => {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    if (buried.length) g.setIndex(Array.from(g.index!.array).filter((_, i) => !buried.includes(Math.floor(i / 6))));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    add(key, g);
  };

  const footprints: ShopfrontFootprint[] = [];
  const postSets = new Map<string, { joinery: MaterialToken; post: VerandaShape['post']; at: { x: number; y: number; z: number; h: number }[] }>();

  layouts.forEach((l, row) => {
    const { slot, occupant, outward, frontX, body } = l;
    const zMid = (slot.zMin + slot.zMax) / 2;
    block = zMid < 0 ? 'north' : 'south';
    const width = slot.zMax - slot.zMin;
    /** The faces of a box that look at the wall and at the street, by their numbers in `box()`. */
    const [towardsWall, towardsStreet] = outward === 1 ? [1, 0] : [0, 1];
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

    const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
    if (!slot.verandaOnly) {
      // Body, parapet cornice and the roof behind it.
      box('whitestone.ashlar', body.xMin, body.xMax, bottom, g + SHOP_BODY.parapetTopM, z0, z1);
      const cornX = frontX + outward * 0.16;
      box('whitestone.dressed', Math.min(frontX - outward * 0.3, cornX), Math.max(frontX - outward * 0.3, cornX),
        g + SHOP_BODY.parapetTopM - 0.24, g + SHOP_BODY.parapetTopM + 0.06, z0 - 0.06, z1 + 0.06);
      const roofX0 = frontX - outward * 0.5;
      const roofX1 = frontX - outward * (slot.depthM - 0.15);
      box(occupant.roof, Math.min(roofX0, roofX1), Math.max(roofX0, roofX1),
        g + SHOP_BODY.parapetTopM - 0.02, g + SHOP_BODY.parapetTopM + 0.04, z0 + 0.2, z1 - 0.2);

      // Shopfront: pilasters and stallboards; the two display windows and the recessed door are openings.
      const faceX = frontX + outward * 0.06;
      const [px0, px1] = span(frontX, frontX + outward * 0.14);
      const pil = SHOP_BODY.pilasterW;
      box(occupant.joinery, px0, px1, g - 0.05, g + l.veranda.roofAtWallM, slot.zMin, z0 + pil);
      box(occupant.joinery, px0, px1, g - 0.05, g + l.veranda.roofAtWallM, z1 - pil, slot.zMax);
      const dHalf = SHOP_BODY.doorW / 2;
      const winSpans: [number, number][] = [
        [z0 + pil + 0.04, zMid - dHalf - 0.14],
        [zMid + dHalf + 0.14, z1 - pil - 0.04],
      ];
      const [sx0, sx1] = span(frontX, faceX + outward * 0.05);
      for (const [wa, wb] of winSpans) {
        if (wb - wa < 0.6) continue;
        box(occupant.joinery, sx0, sx1, g - 0.05, g + SHOP_BODY.stallboardM, wa, wb);
        // Transom rail above the glass.
        box(occupant.joinery, sx0, sx1, g + SHOP_BODY.windowTopM, g + SHOP_BODY.windowTopM + 0.14, wa, wb);
      }
      // A strip over the joints of each window's frame with the door's and with the pilaster.
      for (const joint of winSpans.flat()) box(occupant.joinery, sx0, sx1, g - 0.05, g + SHOP_BODY.windowTopM + 0.14, joint - 0.05, joint + 0.05, [towardsWall, 2, 3]);
      add('openings', openingPanes(layoutShop(l, g, row), openings.table, occupant.joinery === 'joinery.red'));
      // A dressed stone step before the door.
      const [st0, st1] = span(frontX, frontX + outward * 0.42);
      box('whitestone.dressed', st0, st1, g - 0.3, g + 0.07, zMid - dHalf - 0.1, zMid + dHalf + 0.1);
    }

    // Veranda roof: corrugated iron falling from the wall to the kerb, straight or bent over ribs.
    const v = l.veranda;
    const edgeX = l.verandaEdgeX;
    const run = Math.abs(edgeX - frontX) - 0.06;
    // One skin: joints between separate sheets let the light through.
    const bends = v.bulgeM > 0 ? 8 : 1;
    const roof = Array.from({ length: bends + 1 }, (_, k): [number, number] => {
      const t = k / bends;
      return [outward * run * t, v.roofAtWallM + (v.roofAtEdgeM - v.roofAtWallM) * t + v.bulgeM * 4 * t * (1 - t)];
    });
    const outline = new THREE.Shape([...roof.map(([x, y]) => new THREE.Vector2(x, y + 0.025)), ...roof.map(([x, y]) => new THREE.Vector2(x, y - 0.025)).reverse()]);
    const skin = new THREE.ExtrudeGeometry(outline, { depth: width, bevelEnabled: false });
    skin.setIndex(Array.from({ length: skin.attributes.position.count }, (_, i) => i));
    add(occupant.roof, skin.translate(frontX, g, slot.zMin));
    const frame = verandaFrame(l);
    const timber = (t: VerandaTimber, buried: readonly number[]) => box(occupant.joinery, ...span(t.x0, t.x1), g + t.y0, g + t.y1, t.z - t.thick / 2, t.z + t.thick / 2, buried);
    timber(frame.plate, [towardsWall]);
    timber(frame.board, []);
    for (const beam of frame.beams) timber(beam, [towardsWall, towardsStreet]);
    for (const corbel of frame.corbels) timber(corbel, [towardsWall, 2]);

    // The name: signwritten from the shared atlas, on the board along the kerb or on one that stands on the roof.
    const [fx0, fx1] = span(frame.board.x0, frame.board.x1);
    // A moulding along its top.
    box(occupant.joinery, ...span(edgeX - outward * 0.09, edgeX + outward * 0.03), g + v.eaveTopM - 0.05, g + v.eaveTopM + 0.03, slot.zMin, slot.zMax);
    const standing = v.board.bottomM >= v.eaveTopM;
    if (standing && occupant.name) box(occupant.joinery, fx0, fx1, g + v.board.bottomM - 0.1, g + v.board.topM, zMid - l.boardWidthM / 2, zMid + l.boardWidthM / 2);
    if (occupant.name) {
      const face = new THREE.PlaneGeometry(l.boardWidthM, v.board.topM - v.board.bottomM);
      face.rotateY(outward === -1 ? -Math.PI / 2 : Math.PI / 2);
      face.translate(edgeX + outward * 0.002, g + (v.board.bottomM + v.board.topM) / 2, zMid);
      const uv = face.attributes.uv as THREE.BufferAttribute;
      const vTop = 1 - row / layouts.length;
      const vBot = 1 - (row + 1) / layouts.length;
      for (let i = 0; i < uv.count; i++) uv.setY(i, vBot + uv.getY(i) * (vTop - vBot));
      add('sign.fascia', face);
    } else if (!standing) {
      // No name: the posts run up over the board and part it into panels.
      for (const p of l.posts) box(occupant.joinery, ...span(edgeX - outward * 0.01, edgeX + outward * 0.03), g + v.eaveBottomM, g + v.eaveTopM, p.z - 0.07, p.z + 0.07);
    }

    // Posts: own ground under each, up to the fascia.
    const setKey = `${occupant.joinery} ${v.post} ${block}`;
    const set = postSets.get(setKey) ?? { joinery: occupant.joinery, post: v.post, at: [] };
    postSets.set(setKey, set);
    for (const p of l.posts) {
      const pg = groundAt(p.x, p.z);
      const top = g + v.eaveBottomM;
      set.at.push({ x: p.x, y: pg - 0.04, z: p.z, h: top - (pg - 0.04) });
    }

    if (slot.verandaOnly) return;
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
  for (const [place, geos] of parts) {
    const [key] = place.split('|');
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    owned.push(merged);
    let mat: THREE.Material;
    if (key === 'openings') mat = openings.material;
    else if (key === 'sign.fascia') {
      const atlas = buildFasciaAtlas(layouts);
      if (atlas) owned.push(atlas);
      mat = library.getWithMap('sign.fascia', atlas);
    } else mat = library.get(key as MaterialToken);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = `Shopfronts: ${place}`;
    mesh.castShadow = key !== 'openings' && key !== 'sign.fascia';
    mesh.receiveShadow = true;
    group.add(mesh);
    drawCalls += 1;
  }

  const postShapes = { turned: postGeometry('turned'), square: postGeometry('square') };
  owned.push(postShapes.turned, postShapes.square);
  const m = new THREE.Matrix4();
  for (const { joinery, post, at: posts } of postSets.values()) {
    if (posts.length === 0) continue;
    const inst = new THREE.InstancedMesh(postShapes[post], library.get(joinery), posts.length);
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
