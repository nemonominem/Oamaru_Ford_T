// What the game's things measure, read from what it builds, metres (C-203). One function per thing of register.json; a size there
// names one of these numbers. Runs under tsx, as the tests do.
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
    const { VEHICLE_SPECS } = await import('../../src/sim/vehicles/vehicleSpecs.ts');
    const car = buildFordModelT();
    car.setTopUp(false);
    car.root.updateMatrixWorld(true);
    const { cabMeshes } = car.getSeatAuditRefs();
    const box = (o) => new THREE.Box3().setFromObject(o, true);
    const pane = box(cabMeshes.wsGlass);
    // The doors' outlines are the only tubes on the body: they say where the doors are.
    const doors = [];
    let rail = null;
    car.chassisGroup.traverse((o) => {
      if (!o.isMesh) return;
      const b = box(o);
      if (o.geometry.type === 'TubeGeometry' && b.min.x > 0.4) doors.push(b);
      // The side of the body: the thin long upright board on the left.
      if (o.geometry.type === 'BoxGeometry' && b.min.x > 0.4 && b.max.z - b.min.z > 1.2 && b.max.y - b.min.y > 0.3) rail = b;
    });
    doors.sort((a, b) => b.max.z - a.max.z);
    let tail = Infinity;
    car.chassisGroup.traverse((o) => {
      if (o.isMesh && o.geometry.type === 'CylinderGeometry' && box(o).max.y < 1.01 && box(o).min.y > 0.45 && box(o).max.z < -1.2 && box(o).max.x > 0.5) tail = Math.min(tail, box(o).min.z);
    });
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
      bodyWide: rail.max.x * 2,
      bodyTop: rail.max.y,
      bodyTail: tail,
      frontDoorAhead: doors[0].max.z,
      frontDoorBack: doors[0].min.z,
      boardsWide: bounds['running-board'].max.x * 2,
      boardFront: FITTINGS.runningBoard.zFront,
      boardRear: FITTINGS.runningBoard.zRear,
      boardHigh: FITTINGS.runningBoard.top,
      wheelHigh: (steering.min.y + steering.max.y) / 2,
    };
    car.dispose();
    return out;
  } finally {
    restore();
  }
}

async function streetLamp() {
  // Its numbers stand in the middle of oamaruWorld.ts, not in a table: read there until they have one.
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('../../src/sim/oamaruWorld.ts', import.meta.url), 'utf8');
  const cylinder = (name) => new RegExp(`${name} = track\\(new THREE\\.C(?:ylinder|one)Geometry\\(([^)]*)\\)`).exec(text)[1].split(',').map(Number);
  const at = (name) => Number(new RegExp(`dummy\\.position\\.set\\(lx, ly \\+ ([0-9.]+), lz\\);\\s*dummy\\.updateMatrix\\(\\);\\s*${name}\\.setMatrixAt`).exec(text)[1]);
  const top = at('finialInst') + cylinder('lampFinialGeo')[2] / 2;
  const lanternFoot = at('headInst') - cylinder('lampHeadGeo')[2] / 2;
  const arms = Number(/teleArmGeo, whitePaintMat, poleSpecs\.length \* (\d)/.exec(text)[1]);
  return { high: top, lanternShare: (top - lanternFoot) / top, lanternWideShare: (cylinder('lampCowlGeo')[0] * 2) / top, poleArms: arms };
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
  return { boardTop: b.board.top, bodyTop: b.tub.top, screenFoot: b.screen.foot, doorLong: b.door.front - b.door.rear, radiatorTop: b.radiator.crown + 0.02 };
}

async function carts() {
  const { CART_KINDS: k, CART_JOINT: j } = await import('../../src/sim/cartKinds.ts');
  const w = k.milk.wheel;
  return { floatWheel: w.radius * 2, floatLong: j.shaftTipZ - Math.min(...k.milk.pieces.filter((p) => p.k === 'box').map((p) => p.at[2] - p.size[2] / 2)), floatWide: (w.x + 0.13) * 2 };
}

async function harbour() {
  const { HARBOUR_WORKS, lineLength, BREAKWATER_LIGHT } = await import('../../src/sim/harbour1914.ts');
  const out = { light: BREAKWATER_LIGHT.heightM };
  for (const w of HARBOUR_WORKS) out[w.id] = lineLength(w.line);
  return out;
}

async function memorial() {
  const { TROOPERS_MEMORIAL: m, MEMORIAL_SCALE } = await import('../../src/sim/troopersMemorial.ts');
  return { high: m.heightM * MEMORIAL_SCALE };
}

async function goods() {
  const { GOODS: g } = await import('../../src/sim/streetGoods.ts');
  return { caseEndHigh: g['benzine-case'].size[1], caseEndWide: g['benzine-case'].size[2], baleLong: g['wool-bale'].size[0] };
}

async function road() {
  const { ROAD_REPAIR: r } = await import('../../src/sim/roadRepair.ts');
  return { heapHigh: r.heap.height, lanternHigh: r.lantern.topY - r.lantern.bottomY };
}

/** What each thing measures; `thing` as in register.json. */
export const GAME = {
  ford, buick, bus, triumph, bicycle, carts, harbour, memorial, goods, road, streetLamp,
  loco: () => modelBox('loco-nzr-f-1914'),
  wagon: () => modelBox('wagon-nzr-l-coal-1914'),
};
