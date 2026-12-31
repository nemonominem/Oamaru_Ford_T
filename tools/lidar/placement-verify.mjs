/**
 * Line-14 diagnostic (new file): recomputes the ground-dependent placement quantities of the
 * drawn traffic objects whose local transforms changed between BEFORE and AFTER, using each
 * tree's own exported constants and functions. The grounding formulas are re-implemented here
 * verbatim from src/sim/oamaruTraffic.ts (a file unchanged between the trees); the re-
 * implementation is validated against the dumped local transforms in both trees before any
 * delta is attributed.
 *
 *   OAMARU_TOWN=1911 npx tsx tools/lidar/placement-verify.mjs static <out.jsonl>
 *   OAMARU_TOWN=1911 npx tsx tools/lidar/placement-verify.mjs poses <poses.json> <out.jsonl>
 *
 * static: every SIDE_STREET_BLOCKADES entry (base height, wing variants with their ground
 * samples, cart closed/open poses with their ground samples), the Tyne St bandstand
 * (sampleFootprintGround at (-24,22,4.3,4.3,0,0.35)) and its flower ring (24 angles x 2 radii).
 * poses:  input JSON [{id, kind, x, z, yaw}]; kind is 'car' (computeCarGrounding, BUICK
 * constants), 'dray:grain' / 'dray:brewery' (computeDrayGrounding) or 'twowheel' (the ground
 * part of placeOnTwoWheels, axleHalf from TRIUMPH for kind 'twowheel:triumph' or a number).
 */
import '../../tests/setup-node.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  getRenderedGroundHeight,
  SIDE_STREET_BLOCKADES,
  blockadeLocalToWorld,
  blockadeOpenDrayPose,
  sampleFootprintGround,
} from '../../src/sim/terrain.ts';
import { CART_JOINT, CART_KINDS } from '../../src/sim/cartKinds.ts';
import { BUICK } from '../../src/sim/vehicles/buickTable.ts';
import { TRIUMPH } from '../../src/sim/vehicles/triumphTable.ts';

const rh = getRenderedGroundHeight;
const clamp = THREE.MathUtils.clamp;
const mode = process.argv[2];
const outPath = process.argv[mode === 'static' ? 3 : 4];
const rows = [];
const emit = (r) => rows.push(r);

/** Verbatim from src/sim/oamaruTraffic.ts (computeDrayGrounding). */
function computeDrayGrounding(x, z, yaw, kind) {
  const horseZ = CART_JOINT.horseZ;
  const wheelX = kind.wheel.x;
  const axleZ = kind.axle.z;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const hC = rh(x, z);
  const hFront = rh(x + horseZ * sinY, z + horseZ * cosY);
  const rearLX = -wheelX * cosY + axleZ * sinY;
  const rearLZ = wheelX * sinY + axleZ * cosY;
  const rearRX = wheelX * cosY + axleZ * sinY;
  const rearRZ = -wheelX * sinY + axleZ * cosY;
  const hRearL = rh(x + rearLX, z + rearLZ);
  const hRearR = rh(x + rearRX, z + rearRZ);
  const rearAvg = (hRearL + hRearR) * 0.5;
  const rotX = clamp(-Math.atan2(hFront - rearAvg, horseZ - axleZ), -0.18, 0.18);
  const cosPitch = Math.cos(rotX);
  const sinPitch = Math.sin(rotX);
  const rotZ = clamp(Math.atan2((hRearR - hRearL) / Math.max(0.5, cosPitch), wheelX * 2), -0.14, 0.14);
  const sinRoll = Math.sin(rotZ);
  const contactOffsetY = (lx, lz) => lx * sinRoll * cosPitch - lz * sinPitch;
  const y = (hFront - contactOffsetY(0, horseZ) + (hRearL - contactOffsetY(-wheelX, axleZ)) + (hRearR - contactOffsetY(wheelX, axleZ))) / 3;
  return {
    y, rotX, rotZ,
    samples: {
      hC: [x, z, hC],
      hFront: [x + horseZ * sinY, z + horseZ * cosY, hFront],
      hRearL: [x + rearLX, z + rearLZ, hRearL],
      hRearR: [x + rearRX, z + rearRZ, hRearR],
    },
  };
}

/** Verbatim from src/sim/oamaruTraffic.ts (computeCarGrounding). */
function computeCarGrounding(x, z, yaw) {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const hC = rh(x, z);
  const half = BUICK.trackHalf;
  const axle = BUICK.wheelbase / 2;
  const fLX = -half * cosY + axle * sinY;
  const fLZ = half * sinY + axle * cosY;
  const fRX = half * cosY + axle * sinY;
  const fRZ = -half * sinY + axle * cosY;
  const rLX = -half * cosY - axle * sinY;
  const rLZ = half * sinY - axle * cosY;
  const rRX = half * cosY - axle * sinY;
  const rRZ = -half * sinY - axle * cosY;
  const hFL = rh(x + fLX, z + fLZ);
  const hFR = rh(x + fRX, z + fRZ);
  const hRL = rh(x + rLX, z + rLZ);
  const hRR = rh(x + rRX, z + rRZ);
  const frontAvg = (hFL + hFR) * 0.5;
  const rearAvg = (hRL + hRR) * 0.5;
  const leftAvg = (hFL + hRL) * 0.5;
  const rightAvg = (hFR + hRR) * 0.5;
  const rotX = clamp(-Math.atan2(frontAvg - rearAvg, 2 * axle), -0.24, 0.24);
  const cosPitch = Math.cos(rotX);
  const sinPitch = Math.sin(rotX);
  const rotZ = clamp(Math.atan2((rightAvg - leftAvg) / Math.max(0.5, cosPitch), 2 * half), -0.14, 0.14);
  const sinRoll = Math.sin(rotZ);
  const yAt = (lx, lz, h) => h - (lx * sinRoll * cosPitch - lz * sinPitch);
  const y = (yAt(-half, axle, hFL) + yAt(half, axle, hFR) + yAt(-half, -axle, hRL) + yAt(half, -axle, hRR)) * 0.25;
  return {
    y, rotX, rotZ,
    samples: {
      hC: [x, z, hC],
      hFL: [x + fLX, z + fLZ, hFL],
      hFR: [x + fRX, z + fRZ, hFR],
      hRL: [x + rLX, z + rLZ, hRL],
      hRR: [x + rRX, z + rRZ, hRR],
    },
  };
}

/** Ground part of placeOnTwoWheels from src/sim/oamaruTraffic.ts (lean affects only rotZ). */
function twoWheelGround(x, z, yaw, axleHalf) {
  const dx = axleHalf * Math.sin(yaw);
  const dz = axleHalf * Math.cos(yaw);
  const front = rh(x + dx, z + dz);
  const rear = rh(x - dx, z - dz);
  return {
    y: (front + rear) / 2,
    rotX: -Math.atan2(front - rear, 2 * axleHalf),
    samples: { front: [x + dx, z + dz, front], rear: [x - dx, z - dz, rear] },
  };
}

if (mode === 'static') {
  SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
    const baseH = rh(blk.x, blk.z);
    emit({ type: 'blockade', idx, id: blk.id, blk: { x: blk.x, z: blk.z, yaw: blk.yaw }, baseH, basePoint: [blk.x, blk.z, baseH], hasCart: !!blk.hasCart });
    // wingLocalY verbatim: samples at centerLocalX + [-1.7, 0, 1.7], maxH starts at baseH
    const wingLocalY = (centerLocalX) => {
      let maxH = baseH;
      const samples = [];
      for (const s of [-1.7, 0, 1.7]) {
        const w = blockadeLocalToWorld(blk, centerLocalX + s, 0);
        const g = rh(w.x, w.z);
        samples.push([w.x, w.z, g]);
        maxH = Math.max(maxH, g);
      }
      return { maxH, wingY: maxH - baseH, samples };
    };
    for (const [side, closedX, openX] of [['left', -3.1, -5.85], ['right', 3.1, 5.85]]) {
      for (const [variant, cx] of [['closed', closedX], ['open', openX]]) {
        const r = wingLocalY(cx);
        emit({ type: 'wing', blkIdx: idx, blkId: blk.id, side, variant, centerLocalX: cx, ...r });
      }
    }
    if (blk.hasCart) {
      const localX = idx % 2 === 0 ? -0.4 : 0.4;
      const localZ = -1.6;
      const localYaw = Math.PI * 0.44 * (idx % 2 === 0 ? 1 : -1);
      const closedWorld = blockadeLocalToWorld(blk, localX, localZ);
      const closedWorldYaw = blk.yaw + localYaw;
      const closedPose = computeDrayGrounding(closedWorld.x, closedWorld.z, closedWorldYaw, CART_KINDS.grain);
      emit({ type: 'blockadeCart', blkIdx: idx, blkId: blk.id, variant: 'closed', local: { localX, localZ, localYaw }, world: { x: closedWorld.x, z: closedWorld.z, yaw: closedWorldYaw }, baseH, drayY: closedPose.y - baseH, pose: { y: closedPose.y, rotX: closedPose.rotX, rotZ: closedPose.rotZ }, samples: closedPose.samples });
      const open = blockadeOpenDrayPose(blk, idx);
      const openWorld = blockadeLocalToWorld(blk, open.localX, open.localZ);
      const openWorldYaw = blk.yaw + open.localYaw;
      const openPose = computeDrayGrounding(openWorld.x, openWorld.z, openWorldYaw, CART_KINDS.grain);
      emit({ type: 'blockadeCart', blkIdx: idx, blkId: blk.id, variant: 'open', local: open, world: { x: openWorld.x, z: openWorld.z, yaw: openWorldYaw }, baseH, drayY: openPose.y - baseH, pose: { y: openPose.y, rotX: openPose.rotX, rotZ: openPose.rotZ }, samples: openPose.samples });
    }
  });
  // Tyne St bandstand at (-24, 22): stand.position.y = sampleFootprintGround(...).floorY
  const placement = sampleFootprintGround(-24, 22, 4.3, 4.3, 0, 0.35);
  emit({ type: 'bandstand', at: [-24, 22], floorY: placement.floorY, minGroundY: placement.minGroundY, maxGroundY: placement.maxGroundY, centerGroundY: placement.centerGroundY, samples: placement.samples.map((s) => [s.wx, s.wz, s.groundY]) });
  // flower ring: 24 angles x radii [2.4, 3.15]; bedTopY = ringMaxY + 0.1
  let ringMaxY = -Infinity;
  let ringMinY = Infinity;
  const ringSamples = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    for (const r of [2.4, 3.15]) {
      const x = -24 + Math.cos(a) * r;
      const z = 22 + Math.sin(a) * r;
      const g = rh(x, z);
      ringSamples.push([x, z, g]);
      ringMaxY = Math.max(ringMaxY, g);
      ringMinY = Math.min(ringMinY, g);
    }
  }
  emit({ type: 'flowers', at: [-24, 22], ringMaxY, ringMinY, bedTopY: ringMaxY + 0.1, samples: ringSamples });
} else if (mode === 'poses') {
  const poses = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  for (const p of poses) {
    let r;
    if (p.kind === 'car') r = computeCarGrounding(p.x, p.z, p.yaw);
    else if (p.kind.startsWith('dray:')) {
      const kindId = p.kind.slice(5);
      const kind = CART_KINDS[kindId];
      if (!kind) throw new Error(`unknown cart kind ${kindId}`);
      r = computeDrayGrounding(p.x, p.z, p.yaw, kind);
    }
    else if (p.kind === 'twowheel:triumph') r = twoWheelGround(p.x, p.z, p.yaw, TRIUMPH.wheelbase / 2);
    else if (p.kind.startsWith('twowheel:')) r = twoWheelGround(p.x, p.z, p.yaw, Number(p.kind.slice(10)));
    else throw new Error(`unknown kind ${p.kind}`);
    emit({ id: p.id, kind: p.kind, x: p.x, z: p.z, yaw: p.yaw, y: r.y, rotX: r.rotX, rotZ: r.rotZ ?? null, samples: r.samples });
  }
} else {
  throw new Error(`unknown mode ${mode}`);
}

writeFileSync(outPath, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
console.log(`placement-verify ${mode}: wrote ${rows.length} records to ${outPath}`);
