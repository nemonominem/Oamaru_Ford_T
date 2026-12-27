// What the game's things measure, read from what it builds, metres (C-203). One function per thing of register.json; a size there
// names one of these numbers. Runs under tsx, as the tests do.
import { readFileSync } from 'node:fs';
import { stubDocument } from '../../tests/stub-document.mjs';
import { loadGlb } from '../../tests/loadGlb.mjs';

const range = (b) => ({ wide: b.max.x - b.min.x, high: b.max.y - b.min.y, long: b.max.z - b.min.z });

async function modelBox(file) {
  const THREE = await import('three');
  const { scene } = await loadGlb(`public/models/${file}.glb`);
  scene.updateMatrixWorld(true);
  return range(new THREE.Box3().setFromObject(scene, true));
}

async function ford() {
  const restore = stubDocument();
  try {
    const THREE = await import('three');
    const { buildFordModelT } = await import('../../src/sim/modelTGeometry.ts');
    const { PANELS } = await import('../../src/sim/modelTPanels.ts');
    const { FITTINGS } = await import('../../src/sim/modelTFittings.ts');
    const { FORD } = await import('../../src/sim/vehicles/fordTable.ts');
    const { VEHICLE_SPECS } = await import('../../src/sim/vehicles/vehicleSpecs.ts');
    const { DRIVER_POSTURE } = await import('../../src/sim/driverRig.ts');
    const car = buildFordModelT();
    car.setTopUp(false);
    car.root.updateMatrixWorld(true);
    const { cabMeshes } = car.getSeatAuditRefs();
    const box = (o) => new THREE.Box3().setFromObject(o, true);
    const pane = box(cabMeshes.wsGlass);
    const body = car.bodyBounds;
    const steering = box(car.root.getObjectByName('steering-rim'));
    const shell = PANELS.radiatorShell;
    const bounds = car.fittingBounds;
    const out = {
      wheelbase: VEHICLE_SPECS['model-t'].chassis.wheelbase,
      track: VEHICLE_SPECS['model-t'].chassis.halfTrack * 2,
      wheelAcross: VEHICLE_SPECS['model-t'].chassis.wheelRadius * 2,
      radiatorWide: (shell.halfWidth + shell.bevel) * 2,
      radiatorTop: shell.crownY + shell.bevel,
      bonnetLong: PANELS.bonnet.front.z - PANELS.bonnet.rear.z,
      screenAhead: pane.min.z,
      screenTop: pane.max.y,
      screenWide: pane.max.x - pane.min.x + 0.04,
      headLampsApart: FITTINGS.headLamp.x * 2,
      headLampHigh: FITTINGS.headLamp.y,
      sideLampsApart: FITTINGS.sideLamp.x * 2,
      sideLampAhead: FITTINGS.sideLamp.z,
      bodyWide: body.body.max.x * 2,
      bodyTop: body.body.max.y,
      bodyTail: body.body.min.z,
      frontDoorAhead: FORD.doors[0].front,
      frontDoorBack: FORD.doors[0].rear,
      boardsWide: bounds['running-board'].max.x * 2,
      boardFront: FITTINGS.runningBoard.zFront,
      boardRear: FITTINGS.runningBoard.zRear,
      boardHigh: FITTINGS.runningBoard.top,
      hoodRear: Math.min(...FORD.hoodDown.frontBow.map(([z]) => z)),
      hoodWide: FORD.hoodDown.half * 2,
      hoodFront: FORD.hoodUp.stations[0][1],
      hoodMiddle: FORD.hoodUp.stations.find(([z]) => z === -0.42)[2],
      hoodBackBow: FORD.hoodUp.stations.find(([z]) => z === -1.18)[2],
      hoodEdge: FORD.hoodUp.stations[3][3],
      hoodUpWide: FORD.hoodUp.half * 2,
      screenLean: FORD.screen.foot[0] - FORD.screen.bar[0],
      eyeHigh: FORD.cab[1] + DRIVER_POSTURE.eye.y,
      wheelHigh: (steering.min.y + steering.max.y) / 2,
    };
    car.dispose();
    return out;
  } finally {
    restore();
  }
}

async function streetLamp() {
  const { STREET_LAMP, TELEGRAPH_POLE, lampShares, lampShapes, poleShapes } = await import('../../src/sim/streetLamp.ts');
  // From the built shapes, so that a slip in the building shows too.
  const [iron] = lampShapes().iron;
  iron.computeBoundingBox();
  const [arms] = poleShapes().arms;
  arms.computeBoundingBox();
  const high = iron.boundingBox.max.y;
  return {
    high, lanternShare: lampShares.lantern, lanternWideShare: lampShares.wideAsPhotographed, plinthShare: STREET_LAMP.post[0][1] * 2,
    poleArms: TELEGRAPH_POLE.arms.count, poleHigh: TELEGRAPH_POLE.high, armLong: arms.boundingBox.max.x * 2, armsApart: TELEGRAPH_POLE.arms.apart,
  };
}

async function bicycle() {
  const { BICYCLE: b } = await import('../../src/sim/safetyBicycle.ts');
  return { wheelAcross: (b.wheelR + 0.024) * 2, wheelbase: b.frontZ - b.rearZ };
}

async function triumph() {
  const { TRIUMPH: t } = await import('../../src/sim/vehicles/triumph.ts');
  return { wheelAcross: t.wheel.radius * 2, wheelbase: t.wheelbase, saddleHigh: t.seat.y, gripHigh: t.grip.y, tankTop: t.tank.top, tankLong: t.tank.to - t.tank.from };
}

async function buick() {
  const { BUICK: b } = await import('../../src/sim/vehicles/buickTable.ts');
  return { wheelbase: b.wheelbase, wheelAcross: b.wheel.radius * 2, bodyTop: b.rail, seatTop: b.seats.front.back.at(-1)[2], bonnetLong: b.radiator.front - b.dash.front, hoodRear: b.hoodDown.rear, screenAhead: b.screen.z };
}

async function bus() {
  const { BUS: b } = await import('../../src/sim/vehicles/searleBusTable.ts');
  return {
    boardTop: b.board.top, bodyTop: b.tub.top, screenFoot: b.screen.foot, screenWide: 2 * b.screen.halfWidth, screenBar: b.screen.bar, screenTop: b.screen.top,
    roofPostsTop: 2 * b.roofPosts.line[1][0], roofPostsFoot: 2 * b.roofPosts.line[3][0], doorLong: b.door.front - b.door.rear, radiatorTop: b.radiator.crown + 0.02,
    hornBulb: b.horn.bulbRadius * 2, hornBulbAt: b.horn.bulb[1], hornDrumAt: b.horn.foot[1], hornLean: (b.horn.foot[0] - b.horn.bulb[0]) / (b.horn.bulb[1] - b.horn.foot[1]), hornLow: Math.min(...b.horn.trumpets.map((t) => t.mouth[1])),
    hornMouths: b.horn.trumpets.reduce((sum, t) => sum + 2 * t.radius, 0) / 3, hornSpread: b.horn.trumpets[1].mouth[0] - b.horn.trumpets[2].mouth[0],
  };
}

async function carts() {
  const { CART_KINDS: k, CART_JOINT: j } = await import('../../src/sim/cartKinds.ts');
  const w = k.milk.wheel;
  return { floatWheel: w.radius * 2, floatLong: j.shaftTipZ - Math.min(...k.milk.pieces.filter((p) => p.k === 'box').map((p) => p.at[2] - p.size[2] / 2)), floatWide: (w.x + 0.13) * 2 };
}

/** How much a cart's shafts rise a metre, off the triangles that are drawn. */
const shaftRise = (cartShape, kind) => {
  const { position } = cartShape({ ...kind, pieces: [] }).painted;
  const ends = Array.from({ length: position.length / 3 }, (_, i) => position.slice(i * 3, i * 3 + 3)).filter(([x, , z]) => x > 0.2 && z > 0);
  const middle = (z) => { const at = ends.filter((p) => Math.abs(p[2] - z) < 0.02).map((p) => p[1]); return (Math.min(...at) + Math.max(...at)) / 2; };
  const [back, tip] = [Math.min(...ends.map((p) => p[2])), Math.max(...ends.map((p) => p[2]))];
  return (middle(tip) - middle(back)) / (tip - back);
};

/** Off the triangles that are drawn, not off the table they come from. */
async function carrierCart() {
  const { CART_KINDS, CART_JOINT } = await import('../../src/sim/cartKinds.ts');
  const { cartShape } = await import('../../src/sim/cartGeometry.ts');
  const horse = (await import('../assets/specs/horse-draught-1914.json', { with: { type: 'json' } })).default;
  const { wheel, axle, pieces, ...rest } = CART_KINDS.grain;
  const corners = (list) => {
    const { position } = cartShape({ wheel, axle, ...rest, pieces: list }).painted;
    return Array.from({ length: position.length / 3 }, (_, i) => position.slice(i * 3, i * 3 + 3)).filter(([x, , z]) => x > 0.5 && z < CART_JOINT.bodyFrontZ + 0.1);
  };
  const side = corners(pieces.filter((p) => p.k === 'side'));
  const rails = corners(pieces.filter((p) => p.k === 'bar' && p.paint !== 'iron' && Math.abs(p.to[2] - p.from[2]) > 1));
  const [tail, nose] = [Math.min(...side.map((p) => p[2])), Math.max(...side.map((p) => p[2]))];
  const high = (list, z, pick) => pick(...list.filter((p) => Math.abs(p[2] - z) < 0.08).map((p) => p[1]));
  const upper = rails.filter((p) => p[1] > high(side, nose, Math.max) + 0.05);
  const end = (z, list = upper.filter((p) => Math.abs(p[2] - z) < 0.015)) => [z, list.reduce((sum, p) => sum + p[1], 0) / list.length];
  const [back, front] = [end(Math.min(...upper.map((p) => p[2]))), end(Math.max(...upper.map((p) => p[2])))];
  const railAt = (z) => back[1] + ((front[1] - back[1]) * (z - back[0])) / (front[0] - back[0]);
  return {
    wheelAcross: wheel.radius * 2, track: wheel.x * 2, bodyLong: nose - tail, tail: axle.z - tail,
    floorTail: high(side, tail, Math.min), floorNose: high(side, nose, Math.min), plankNose: high(side, nose, Math.max), railNose: railAt(nose),
    shaftShare: CART_JOINT.shaftY / horse.organic.withersHeight, shaftRise: shaftRise(cartShape, CART_KINDS.grain),
  };
}

async function bakersCart() {
  const { CART_KINDS, CART_SIGNS } = await import('../../src/sim/cartKinds.ts');
  const { cartShape } = await import('../../src/sim/cartGeometry.ts');
  const { wheel, axle, pieces, ...rest } = CART_KINDS.bread;
  const [left, middle] = CART_SIGNS.baker.groups;
  // What is drawn of one paint's side boards, on one side, clear of the shafts; places from the axle.
  const drawn = (paint) => {
    const { position } = cartShape({ wheel, axle, ...rest, pieces: pieces.filter((p) => p.k === 'side' && p.paint === paint) }).painted;
    return Array.from({ length: position.length / 3 }, (_, i) => position.slice(i * 3, i * 3 + 3)).filter(([x]) => x > 0.52).map(([, y, z]) => [y, z - axle.z]).filter(([, z]) => z < 0.87);
  };
  const [body, board] = [drawn('bakerBody'), drawn('bakerBoard')];
  const low = body.filter(([y]) => y < 1.1);
  const [tail, nose] = [Math.min(...low.map(([, z]) => z)), Math.max(...low.map(([, z]) => z))];
  const heights = (z, from) => from.filter((p) => Math.abs(p[1] - z) < 0.01).map(([y]) => y);
  return {
    wheelAcross: wheel.radius * 2, track: wheel.x * 2, tail: -tail, nose, floorTail: Math.min(...heights(tail, body)), lowFront: Math.max(...heights(nose, body)),
    shaftRise: shaftRise(cartShape, CART_KINDS.bread),
    bodyTop: Math.max(...heights(Math.min(...body.map(([, z]) => z)), body)),
    boardLong: Math.max(...board.map(([, z]) => z)) - Math.min(...board.map(([, z]) => z)), boardHigh: Math.max(...board.map(([y]) => y)),
    leftLong: left.size[0], leftHigh: left.size[1], middleLong: middle.size[0], middleHigh: middle.size[1], middleUp: middle.at[1] - left.at[1],
  };
}

async function breweryDray() {
  const { CART_KINDS } = await import('../../src/sim/cartKinds.ts');
  const { wheel, axle, pieces } = CART_KINDS.brewery;
  const casks = pieces.filter((p) => p.k === 'turned');
  const [cask] = casks;
  const rail = pieces.filter((p) => p.k === 'bar' && p.both && p.from[0] > 0.7).flatMap((p) => [p.from[1], p.to[1]]);
  return {
    wheelAcross: wheel.radius * 2, track: wheel.x * 2, deckUp: cask.at[1], casks: casks.length, caskHigh: cask.profile.at(-3)[1],
    caskBelly: Math.max(...cask.profile.map(([r]) => r)) * 2, caskHead: cask.profile[0][0] * 2, firstCask: Math.max(...casks.map((c) => c.at[2])) - axle.z,
    railUp: Math.max(...rail),
  };
}

async function harbour() {
  const { HARBOUR_WORKS, lineLength, BREAKWATER_LIGHT } = await import('../../src/sim/harbour1914.ts');
  const out = { light: BREAKWATER_LIGHT.heightM };
  for (const w of HARBOUR_WORKS) out[w.id] = lineLength(w.line);
  return out;
}

async function memorial() {
  const { MEMORIAL: m } = await import('../../src/sim/troopersMemorial.ts');
  return {
    high: m.top, foot: m.foot.half * 2, lip: m.lip.half * 2, block: m.block.half * 2, blockTop: m.block.top, sweepFoot: m.sweep.footHalf * 2,
    sweepTop: m.sweep.topHalf * 2, capTop: m.cap.top, pedestalTop: m.pedestal.top, panel: m.order.top - m.pedestal.top, cornice: m.entablature.corniceHalf * 2,
    corniceTop: m.entablature.top, atticTop: m.attic.top, piers: m.pier.at * 2, pierTop: m.pier.top, lampTop: m.pier.lampTop, lion: m.lion.half * 2,
  };
}

async function thamesStreet() {
  const t = await import('../../src/sim/thamesStreet.ts');
  const { STREET_TREE_STEP_M } = await import('../../src/sim/vegetation.ts');
  const { VERANDA_KINDS, layoutShopfronts } = await import('../../src/sim/shopfrontPlan.ts');
  const posts = layoutShopfronts().filter((l) => l.slot.side === 'east').sort((a, b) => b.posts.length - a.posts.length)[0].posts;
  return {
    across: t.fromFront('east', 0) - t.fromFront('west', 0), footpath: t.THAMES_FRONT_BEHIND_KERB, rowsApart: t.THAMES_TREE_ROW * 2, treeStep: STREET_TREE_STEP_M,
    postStep: (posts.at(-1).z - posts[0].z) / (posts.length - 1), eaveBottom: VERANDA_KINDS.panelled.eaveBottomM, eaveTop: VERANDA_KINDS.panelled.eaveTopM,
    crossingGap: t.THAMES_CROSSING.gapM, gutterWide: t.THAMES_KERBSIDE.east.gutterM, railHigh: t.HITCHING_RAIL.highM,
  };
}

async function goods() {
  const { GOODS: g } = await import('../../src/sim/streetGoods.ts');
  return { caseEndHigh: g['benzine-case'].size[1], caseEndWide: g['benzine-case'].size[2], baleLong: g['wool-bale'].size[0] };
}

async function road() {
  const { ROAD_REPAIR: r } = await import('../../src/sim/roadRepair.ts');
  return { heapHigh: r.heap.height, lanternHigh: r.lantern.topY - r.lantern.bottomY };
}

/** The engine's parts are not separate in its model: they are read from the table that it is built from. Heights from the rail top. */
async function loco() {
  const { RAIL_FLANGE_DEPTH, F_CLASS_MOTION } = await import('../../src/sim/railStock.ts');
  const { dimensions: d } = JSON.parse(readFileSync(new URL('../assets/specs/loco-nzr-f-1914.json', import.meta.url), 'utf8'));
  const box = await modelBox('loco-nzr-f-1914');
  const up = (y) => y - RAIL_FLANGE_DEPTH;
  return {
    ...box, high: up(box.high), plateTop: d.runningPlateY, eave: d.cab.eaveY, cabLong: d.cab.z1 - d.cab.z0 + 2 * d.cab.overhang, roofTop: d.cab.roofY,
    tankLong: d.saddleTank.z1 - d.saddleTank.z0, tankWide: d.saddleTank.halfWidth * 2, tankTop: d.saddleTank.topY, domeTop: d.dome.topY,
    frontAxle: F_CLASS_MOTION.axleZ[0], rearAxle: -F_CLASS_MOTION.axleZ[2],
    chimneyAt: d.chimney.z, domeAt: d.dome.z, domeWide: d.dome.radius * 2, chimneyWide: d.chimney.stemRadius * 2, tankFront: d.saddleTank.z1,
    boxTop: d.toolbox.topY, waist: d.bunker.waistY, lampTop: d.headlamp.funnelTopY, sandTop: d.sandbox.topY,
  };
}

async function wagon() {
  const { dimensions: d } = JSON.parse(readFileSync(new URL('../assets/specs/wagon-nzr-l-coal-1914.json', import.meta.url), 'utf8'));
  return { ...(await modelBox('wagon-nzr-l-coal-1914')), floor: d.floorY, sideTop: d.floorY + d.sideHeight, sideHigh: d.sideHeight, wheel: d.wheelRadius * 2 };
}

/** What each thing measures; `thing` as in register.json. */
export const GAME = {
  ford, buick, bus, triumph, bicycle, carts, 'float-length': carts, 'carrier-cart': carrierCart, 'bakers-cart': bakersCart, 'brewery-dray': breweryDray, harbour, memorial, goods, road, streetLamp,
  'thames-street': thamesStreet,
  loco,
  wagon,
};
