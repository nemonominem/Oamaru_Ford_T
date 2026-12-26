// Every pose in which the game shows a figure, made by the game's own code (no copy of a pose is kept here). Used by the
// figure check (check.mjs) and by its test. A new figure is a new row in FIGURES.
import { readFileSync } from 'node:fs';
import { loadGlb } from '../../../tests/loadGlb.mjs';

const REPO = new URL('../../../', import.meta.url).pathname;
const spec = (id) => JSON.parse(readFileSync(`${REPO}tools/assets/specs/${id}.json`, 'utf8'));

/** The car's instruments are drawn on canvases; Node has none and the check does not look at them. */
export function withoutCanvas() {
  const draw = new Proxy({}, {
    get: (_t, k) => {
      if (k === 'measureText') return (s) => ({ width: String(s).length * 8 });
      if (k === 'getImageData' || k === 'createImageData') return (a, b, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, (w || a) * (h || b)) * 4) });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  });
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const canvas = () => ({ width: 128, height: 128, style: {}, getContext: () => draw });
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: { createElement: (tag) => (tag === 'canvas' ? canvas() : {}) } });
  return () => (before ? Object.defineProperty(globalThis, 'document', before) : delete globalThis.document);
}

/** What of the car stands round the people in it: a coat that is open underneath shows nothing to anyone when he sits on it. */
const cabOf = (car) => {
  const { leftSide, rightSide, frontSeatCushion, frontSeatBack, rearSeatCushion, rearSeatBack, floorPan } = car.getSeatAuditRefs().cabMeshes;
  return [leftSide, rightSide, frontSeatCushion, frontSeatBack, rearSeatCushion, rearSeatBack, floorPan];
};

/** Of the bus, all that is drawn: its body is one mesh a material. */
const busOf = (car) => {
  const out = [];
  car.chassisGroup.getObjectByName('searle-bus').traverse((o) => o.isMesh && out.push(o));
  return out;
};

/** At the wheel: straight on, and at both ends of the lock. */
const atTheWheel = async (id) => {
  const { buildFordModelT } = await import('../../../src/sim/modelTGeometry.ts');
  const car = buildFordModelT();
  const driver = car.adoptDriverModel('player', await loadGlb(`public/models/${id}.glb`));
  car.setOccupantMode('player-driver', false);
  const LOCK = 0.56 * 2.2; // physics maxSteer x the viewport's wheel ratio
  let t = 1;
  const turned = (rad) => () => {
    car.steeringWheel.rotation.y = rad;
    car.chassisGroup.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) car.updateOccupants(0, 0, rad / 2.2, (t += 0.5), 0, 0, 0); // any re-grip has ended
    car.chassisGroup.updateMatrixWorld(true);
    return { root: driver.figure, cab: cabOf(car) };
  };
  return { 'at the wheel': turned(0), 'wheel hard left': turned(LOCK), 'wheel hard right': turned(-LOCK) };
};

const attach = async (id, clip, placement, shape, make) => {
  const THREE = await import('three');
  const { attachSkinnedFigure } = await import('../../../src/sim/skinnedFigure.ts');
  const { settleShape } = await import('../../../src/sim/seatedShape.ts');
  const group = new THREE.Group();
  const headPivot = new THREE.Object3D();
  group.add(headPivot);
  const model = await loadGlb(`public/models/${id}.glb`);
  if (make) model.animations.push(make(model));
  const figure = attachSkinnedFigure({ group, headPivot }, model, clip, placement ?? { offset: new THREE.Vector3(), scale: 1, layer: ['head'] });
  if (shape) settleShape(figure.root, shape === 'seated');
  return { figure, group, headPivot, model };
};

/** On a seat of a vehicle, looking ahead and to either side. The roster knows whether this figure sits a little off the middle. */
const seated = (seatId, clips = ['sitLap'], vehicle = 'model-t') => async (id) => {
  const { seatIn, seatPerson } = await import('../../../src/sim/carSeats.ts');
  const { COMPANY } = await import('../../../src/sim/roster.ts');
  const { buildFordModelT } = await import('../../../src/sim/modelTGeometry.ts');
  const { createVehicleRig } = await import('../../../src/sim/vehicles/vehicleRig.ts');
  const car = buildFordModelT();
  createVehicleRig(car, false).show(vehicle);
  const seat = seatIn(vehicle, seatId);
  const person = COMPANY.find((c) => c.figure?.model === id)?.figure ?? { model: id, heightM: spec(id).organic.height };
  const out = {};
  for (const clip of clips) {
    const at = seat.at.clone();
    const { figure, group, headPivot } = await attach(id, clip, seatPerson(person, seat, at), 'seated');
    group.position.copy(at);
    group.rotation.y = seat.yaw ?? 0;
    car.root.rotation.y = -group.rotation.y; // the measures take a figure to face +Z
    car.chassisGroup.add(group);
    const facing = (yaw) => () => {
      headPivot.rotation.y = yaw;
      figure.update(1 / 60);
      car.root.updateMatrixWorld(true);
      return { root: figure.root, cab: vehicle === 'model-t' ? cabOf(car) : busOf(car) };
    };
    const name = `seated ${vehicle === 'model-t' ? '' : 'in the bus '}${seatId}${clip === 'sitLap' ? '' : `, ${clip}`}`;
    out[name] = facing(0);
    if (clip === 'sitLap') Object.assign(out, { [`${name}, head left`]: facing(0.7), [`${name}, head right`]: facing(-0.7) });
  }
  return out;
};

/** A clip at `phases` moments of its round. */
const clip = (name, phases = 1, make) => async (id) => {
  const { figure, group, model } = await attach(id, name, undefined, 'standing', make);
  const length = model.animations.find((a) => a.name === name).duration;
  const out = {};
  let now = 0;
  for (let i = 0; i < phases; i++) {
    out[phases === 1 ? name : `${name} ${i + 1}/${phases}`] = () => {
      const want = (i / phases) * length;
      figure.update((want - now + length) % length);
      now = want;
      group.updateMatrixWorld(true);
      return { root: figure.root, cab: [] };
    };
  }
  return out;
};

/** A gallop made by the game on the model's own skeleton (src/sim/quadrupedGallop.ts), at eight moments of the stride. */
const gallop = (row) => async (id) => {
  const { GALLOPS, makeGallop } = await import('../../../src/sim/quadrupedGallop.ts');
  return clip('gallop', 8, (model) => makeGallop(model.scene, GALLOPS[row]).clip)(id);
};

const DOG = { kind: 'animal', poses: [clip('idle'), clip('walk', 8), clip('sitUp')] };

/** Which figures are checked, and in which poses the game shows them. */
export const FIGURES = {
  'driver-gilles-1914': { kind: 'person', poses: [atTheWheel, seated('front'), seated('rear'), seated('rearRight'), seated('left1', ['sitLap'], 'searle-bus'), clip('idle'), clip('walk', 8)] },
  'passenger-amanda-1914': { kind: 'person', poses: [atTheWheel, seated('front'), seated('rear'), seated('rearRight'), seated('left1', ['sitLap'], 'searle-bus'), clip('idle'), clip('walk', 8)] },
  'driver-archie-1914': { kind: 'person', poses: [atTheWheel, seated('front'), seated('rear'), seated('rearRight'), seated('left1', ['sitLap'], 'searle-bus'), clip('idle'), clip('walk', 8), clip('waitSway', 8)] },
  'driver-upperlip-1914': { kind: 'person', poses: [atTheWheel, seated('front'), seated('rear'), seated('rearRight'), seated('left1', ['sitLap'], 'searle-bus'), clip('idle'), clip('walk', 8), clip('waitFolded', 2)] },
  'driver-arthur-1914': { kind: 'person', poses: [atTheWheel, seated('front', ['sitLap', 'sitPoint']), seated('left1', ['sitLap', 'sitPoint'], 'searle-bus'), clip('idle'), clip('walk', 8), clip('wave', 4)] },
  'passenger-lady-1914': { kind: 'person', poses: [seated('front', ['sitLap', 'sitHoldHat']), seated('rear', ['sitLap', 'sitHoldHat']), seated('left1', ['sitLap', 'sitHoldHat'], 'searle-bus'), clip('idle')] },
  'passenger-schoolboy-1914': { kind: 'person', poses: [seated('front', ['sitLap', 'sitCheer']), seated('rear', ['sitLap', 'sitCheer']), seated('left1', ['sitLap', 'sitCheer'], 'searle-bus'), clip('idle')] },
  'passenger-captain-1914': { kind: 'person', poses: [seated('front', ['sitLap', 'sitSpyglass', 'sitPipe']), seated('rear', ['sitLap', 'sitSpyglass', 'sitPipe']), seated('left1', ['sitLap', 'sitSpyglass', 'sitPipe'], 'searle-bus'), clip('idle')] },
  'street-piper-1914': { kind: 'person', poses: [clip('idle', 4), clip('walk', 8), clip('run', 8), clip('down')] },
  'dog-bibi': DOG,
  'dog-teddy': DOG,
  'cat-tabby': { kind: 'animal', poses: [clip('idle'), clip('walk', 8), gallop('cat'), clip('sitUp')] },
  'dog-farm': DOG,
  'goose-grey': { kind: 'animal', poses: [clip('idle'), clip('walk', 8), clip('run', 8), clip('flap', 8)] },
  'kiwi-brown': { kind: 'animal', poses: [clip('idle'), clip('walk', 8), clip('run', 8), clip('probe', 6)] },
  'dog-lili': DOG,
  'dog-satchi': DOG,
  'dog-chloe': DOG,
  'horse-draught-1914': { kind: 'animal', poses: [clip('idle'), clip('walk', 8), clip('graze')] },
  'passenger-sheep-1914': { kind: 'animal', poses: [clip('idle'), clip('walk', 8), clip('lie')] },
};

/** One figure in one pose as plain numbers (measure.mjs). */
async function readSkin({ root, cab }) {
  const THREE = await import('three');
  const meshes = [];
  root.traverse((o) => o.isSkinnedMesh && o.geometry.index && meshes.push(o));
  const rest = [], posed = [], index = [], bones = [], uv = [], colour = [];
  const joints = {};
  root.traverse((o) => { if (o.isBone) joints[o.name] = o.getWorldPosition(new THREE.Vector3()).toArray(); });
  const v = new THREE.Vector3();
  const restJoints = {};
  for (const { skeleton } of meshes) skeleton.bones.forEach((b, i) => (restJoints[b.name] = v.setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()).toArray()));
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const from = rest.length / 3;
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i);
      rest.push(v.x, v.y, v.z);
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      posed.push(v.x, v.y, v.z);
      let most = 0;
      for (let k = 1; k < 4; k++) if (g.attributes.skinWeight.getComponent(i, k) > g.attributes.skinWeight.getComponent(i, most)) most = k;
      bones.push(mesh.skeleton.bones[g.attributes.skinIndex.getComponent(i, most)].name);
      if (g.attributes.uv) uv.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i));
      if (g.attributes.color) colour.push(g.attributes.color.getX(i), g.attributes.color.getY(i), g.attributes.color.getZ(i));
    }
    // Behind the draw range lies the simpler shape that throws the shadow (render/shadowShape.ts).
    const drawn = Math.min(g.index.count, g.drawRange.start + g.drawRange.count);
    for (let i = g.drawRange.start; i < drawn; i++) index.push(from + g.index.getX(i));
  }
  const around = [];
  for (const mesh of cab) {
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    for (let i = 0; i < g.attributes.position.count; i++) around.push(...v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray());
  }
  const scale = root.getWorldScale(new THREE.Vector3()).x;
  return { rest: Float64Array.from(rest), posed: Float64Array.from(posed), index, bone: (i) => bones[i], bones, joints, restJoints, uv, colour, scale, around: Float64Array.from(around) };
}

/** Calls `look(poseName, skin)` for each pose of the figure. */
export async function eachPose(id, look) {
  for (const make of FIGURES[id].poses) {
    const poses = await make(id);
    for (const [name, pose] of Object.entries(poses)) await look(name, await readSkin(pose()));
  }
}
