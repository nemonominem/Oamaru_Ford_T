// Generated models (GLB) built by the Blender pipeline in tools/assets/ and served from public/models/.
//
// Data path: tools/assets/specs/<id>.json -> tools/assets/build.py (Blender, headless) -> public/models/<id>.glb
// -> mountModel() here. The GLB is in game units and axes (metres, +Y up, +Z forward, origin on the ground).
//
// Each call site keeps its hand-built primitive version as the fallback: it is shown at once and replaced by
// the generated model when the GLB has loaded. If the file cannot be fetched (Node tests, offline build), the
// fallback simply stays. One fetch and one parse per model id; every mount clones the parsed scene, so
// geometry and materials are shared between copies and live as long as the page.
import * as THREE from 'three';
import { putInPocket } from './pocketFlask';
import { putOnHat } from './headgear';

export type ModelId =
  | 'wheelbarrow-1914'
  | 'driver-farmer-1914' // the player until U-072; not mounted now
  | 'driver-arthur-1914'
  | 'driver-gilles-1914'
  | 'passenger-amanda-1914'
  | 'driver-archie-1914'
  | 'driver-upperlip-1914'
  | 'passenger-captain-1914'
  | 'passenger-lady-1914'
  | 'passenger-schoolboy-1914'
  | 'horse-draught-1914'
  | 'passenger-sheep-1914'
  | 'loco-nzr-f-1914'
  | 'wagon-nzr-l-wool-1914'
  | 'wagon-nzr-l-grain-1914'
  | 'wagon-nzr-l-coal-1914'
  | 'street-piper-1914'
  | 'street-worker-1914'
  | 'street-townswoman-1914'
  | 'street-gentleman-1914'
  | 'dog-bibi'
  | 'dog-teddy'
  | 'cat-tabby'
  | 'dog-farm'
  | 'goose-grey'
  | 'kiwi-brown'
  | 'dog-lili'
  | 'dog-satchi'
  | 'dog-chloe';

const MODEL_FILES: Record<ModelId, string> = {
  'wheelbarrow-1914': 'models/wheelbarrow-1914.glb',
  'driver-farmer-1914': 'models/driver-farmer-1914.glb',
  'driver-arthur-1914': 'models/driver-arthur-1914.glb',
  // Drivers and company of the roster (roster.ts): organic route with a baked picture (driverRig.ts, company.ts).
  'driver-gilles-1914': 'models/driver-gilles-1914.glb',
  'driver-archie-1914': 'models/driver-archie-1914.glb',
  'driver-upperlip-1914': 'models/driver-upperlip-1914.glb',
  'passenger-amanda-1914': 'models/passenger-amanda-1914.glb',
  // Organic route pilot (P-12): generated base mesh, rigged by tools/assets/builders/organic.py; src/sim/skinnedFigure.ts.
  'passenger-captain-1914': 'models/passenger-captain-1914.glb',
  'passenger-lady-1914': 'models/passenger-lady-1914.glb',
  // P-12: Tommy the schoolboy; seated gestures sitLap / sitCheer (passengers.ts).
  'passenger-schoolboy-1914': 'models/passenger-schoolboy-1914.glb',
  // P-12 organic route, first animal: the loose horses by the livery stables (oamaruTraffic.ts), coat recoloured.
  'horse-draught-1914': 'models/horse-draught-1914.glb',
  // P-12: Baa-bara the Merino ewe; stands (idle) at her pickup, and aboard (VehicleSeat.sheep).
  'passenger-sheep-1914': 'models/passenger-sheep-1914.glb',
  // The harbour train (src/sim/railStock.ts): F class shunting engine and L class wagons; wheels and rods are nodes.
  'loco-nzr-f-1914': 'models/loco-nzr-f-1914.glb',
  'wagon-nzr-l-wool-1914': 'models/wagon-nzr-l-wool-1914.glb',
  'wagon-nzr-l-grain-1914': 'models/wagon-nzr-l-grain-1914.glb',
  'wagon-nzr-l-coal-1914': 'models/wagon-nzr-l-coal-1914.glb',
  // Angus MacLeod with his pipes: piperFigure.ts.
  'street-piper-1914': 'models/street-piper-1914.glb',
  // Three of the people in the street (C-141, P-30): src/sim/people/generatedBody.ts says who wears them; built by tools/assets/streetBodies/.
  'street-worker-1914': 'models/street-worker-1914.glb',
  'street-townswoman-1914': 'models/street-townswoman-1914.glb',
  'street-gentleman-1914': 'models/street-gentleman-1914.glb',
  // The dogs on the Cape Wanbrow road (streetDogs.ts, animalFigures.ts).
  'dog-bibi': 'models/dog-bibi.glb',
  'dog-teddy': 'models/dog-teddy.glb',
  'dog-farm': 'models/dog-farm.glb',
  'dog-lili': 'models/dog-lili.glb',
  'dog-satchi': 'models/dog-satchi.glb',
  'dog-chloe': 'models/dog-chloe.glb',
  // The street cats and the Race's (streetCats.ts, animalFigures.ts).
  'cat-tabby': 'models/cat-tabby.glb',
  // The geese of the wharf and Harbour Street and the Race's (streetGeese.ts, animalFigures.ts).
  'goose-grey': 'models/goose-grey.glb',
  // The kiwi of the Pre-Race night (nightKiwi.ts, animalFigures.ts).
  'kiwi-brown': 'models/kiwi-brown.glb',
};

/** What a loaded model gives its users: the scene to clone and its animation clips. */
export interface LoadedModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

export type ModelStatus = 'pending' | 'loaded' | 'failed' | 'unavailable';

// QA: readable from Playwright as window.__oamaruModels (id -> status).
const status: Partial<Record<ModelId, ModelStatus>> = {};
if (typeof window !== 'undefined') {
  (window as unknown as { __oamaruModels?: typeof status }).__oamaruModels = status;
}

/** Models asked for that have neither arrived nor failed. */
export const modelsPending = (): number => Object.values(status).filter((s) => s === 'pending').length;

const templates = new Map<ModelId, Promise<LoadedModel>>();

/**
 * The order in which the files are fetched (U-086). A phone's link brings one figure in the time it takes to bring one figure: asked for all at
 * once, the people at the wheel come last. So few at a time, and those of bringForward() before all others.
 */
const AT_ONCE = 2;
let first: readonly ModelId[] = [];
/** After those: a cart that goes without its horse, then a kerb where nobody waits, are worse than a street without its dog. */
const THEN: readonly ModelId[] = ['horse-draught-1914', 'passenger-sheep-1914', 'passenger-lady-1914', 'passenger-schoolboy-1914'];
let fetching = 0;
const queue: { id: ModelId; go: () => void }[] = [];
const rank = (id: ModelId) => {
  const at = [...first, ...THEN].indexOf(id);
  return at < 0 ? Infinity : at;
};
const next = () => {
  while (fetching < AT_ONCE && queue.length) {
    const best = queue.reduce((a, b) => (rank(b.id) < rank(a.id) ? b : a));
    queue.splice(queue.indexOf(best), 1);
    fetching++;
    best.go();
  }
};
const turnOf = (id: ModelId) =>
  new Promise<void>((go) => {
    queue.push({ id, go });
    setTimeout(next); // everything the same moment asks for is in the queue before the first is chosen
  });

const fetchFile = async (url: string): Promise<ArrayBuffer> => {
  try {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    return await answer.arrayBuffer();
  } finally {
    fetching--;
    next();
  }
};

let firstHere: Promise<unknown> = Promise.resolve();
/** Fetches these before anything still waiting, in this order, and at once: called before the town is built, they travel while it is. */
export function bringForward(ids: readonly ModelId[]): void {
  first = ids;
  firstHere = Promise.allSettled(ids.map(loadModel));
  next();
}
/** When everything last brought forward has arrived or failed: for large files that can wait. */
export const firstModelsSettled = (): Promise<unknown> => firstHere;

/** No camera of the game sees this layer, and nothing on it throws a shadow. */
const OUT_OF_SIGHT = 31;

/**
 * The one rule for the code-built figures that stand in for a model (U-086): nobody sees them while the model is on its way, the place is empty
 * until it comes. They show only if it cannot be had, or when the caller calls what this returns. `visible` stays the caller's.
 */
export function standInFor(id: ModelId, ...standIns: THREE.Object3D[]): () => void {
  const show = outOfSightDuring(id, standIns);
  loadModel(id).catch(show);
  return show;
}

/** For what makes no sense without a model that is still on its way, such as a cart without its horse: it comes into sight with it, or with its stand-in. */
export function showWith(id: ModelId, ...others: THREE.Object3D[]): void {
  const show = outOfSightDuring(id, others);
  loadModel(id).then(show, show);
}

/** Hides everything under `objects` if the model is still to come. Returns what shows it again. */
function outOfSightDuring(id: ModelId, objects: THREE.Object3D[]): () => void {
  loadModel(id).catch(() => undefined);
  if (status[id] !== 'pending') return () => undefined;
  const parts: THREE.Object3D[] = [];
  for (const top of objects) top.traverse((o) => parts.push(o));
  for (const o of parts) o.layers.set(OUT_OF_SIGHT);
  return () => parts.forEach((o) => o.layers.set(0));
}

function modelUrl(id: ModelId): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base}${MODEL_FILES[id]}`;
}

export function loadModel(id: ModelId): Promise<LoadedModel> {
  let p = templates.get(id);
  if (!p) {
    p = (async () => {
      if (typeof window === 'undefined' || typeof fetch === 'undefined') {
        status[id] = 'unavailable';
        throw new Error(`model ${id}: no browser`);
      }
      status[id] = 'pending';
      // The file does not wait for the loader, which is loaded on demand so that it stays out of the main chunk and out of Node tests.
      const [file, { GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        turnOf(id).then(() => fetchFile(modelUrl(id))),
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'), // the files are packed: tools/assets/pack.mjs
      ]);
      const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, '');
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          // Skin seen nearly edge on (a nose, a chin) is otherwise read from the picture at so coarse a size that hair and cloth run into it.
          const { map } = mesh.material as THREE.MeshStandardMaterial;
          if (map) map.anisotropy = 8;
        }
      });
      putOnHat(id, gltf.scene);
      status[id] = 'loaded';
      putInPocket(id, gltf.scene);
      return { scene: gltf.scene, animations: gltf.animations };
    })();
    p.catch(() => {
      if (status[id] !== 'unavailable') status[id] = 'failed';
    });
    templates.set(id, p);
  }
  return p;
}

/**
 * Put the generated model `id` in `target` once it has loaded; `fallback` shows only if it cannot be had (standInFor()).
 * The model is placed at the target's origin, so the target's position, ground height and yaw apply to it.
 * onMounted (optional) gets the mounted copy, e.g. to find named nodes to animate.
 */
export function mountModel(
  target: THREE.Group,
  id: ModelId,
  fallback: THREE.Object3D[],
  onMounted?: (model: THREE.Object3D) => void
): void {
  target.add(...fallback);
  standInFor(id, ...fallback);
  loadModel(id).then(
    (template) => {
      target.remove(...fallback);
      const copy = template.scene.clone(true);
      copy.name = `model:${id}`;
      target.add(copy);
      onMounted?.(copy);
    },
    () => {
      /* keep the fallback */
    }
  );
}

export function getModelStatus(): Partial<Record<ModelId, ModelStatus>> {
  return { ...status };
}
