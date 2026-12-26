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

export type ModelId =
  | 'wheelbarrow-1914'
  | 'driver-farmer-1914' // the player until U-072; not mounted now
  | 'driver-mechanic-1914'
  | 'driver-gilles-1914'
  | 'passenger-amanda-1914'
  | 'driver-archie-1914'
  | 'driver-upperlip-1914'
  | 'animal-cat-1914'
  | 'passenger-captain-1914'
  | 'passenger-lady-1914'
  | 'passenger-schoolboy-1914'
  | 'horse-draught-1914'
  | 'passenger-sheep-1914'
  | 'loco-nzr-f-1914'
  | 'wagon-nzr-l-wool-1914'
  | 'wagon-nzr-l-grain-1914'
  | 'wagon-nzr-l-coal-1914'
  | 'street-worker-1914'
  | 'street-worker-1914-lod1'
  | 'street-townswoman-1914'
  | 'street-townswoman-1914-lod1'
  | 'street-gentleman-1914'
  | 'street-gentleman-1914-lod1'
  | 'dog-bibi'
  | 'dog-teddy'
  | 'dog-lili'
  | 'dog-satchi'
  | 'dog-chloe';

const MODEL_FILES: Record<ModelId, string> = {
  'wheelbarrow-1914': 'models/wheelbarrow-1914.glb',
  'driver-farmer-1914': 'models/driver-farmer-1914.glb',
  'driver-mechanic-1914': 'models/driver-mechanic-1914.glb',
  // Drivers and company of the roster (roster.ts): organic route with a baked picture (driverRig.ts, company.ts).
  'driver-gilles-1914': 'models/driver-gilles-1914.glb',
  'driver-archie-1914': 'models/driver-archie-1914.glb',
  'driver-upperlip-1914': 'models/driver-upperlip-1914.glb',
  'passenger-amanda-1914': 'models/passenger-amanda-1914.glb',
  // Spike (tools/assets/PLAN.md): built and tested, not yet mounted; the street cats still use buildCat.
  'animal-cat-1914': 'models/animal-cat-1914.glb',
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
  // Street bystander (working man), not yet mounted: near version, and -lod1 for beyond ~20 m (tools/assets/PLAN.md section 5).
  'street-worker-1914': 'models/street-worker-1914.glb',
  'street-worker-1914-lod1': 'models/street-worker-1914-lod1.glb',
  // Street bystander (townswoman), not yet mounted: near version, and -lod1 for beyond ~20 m (tools/assets/PLAN.md section 5).
  'street-townswoman-1914': 'models/street-townswoman-1914.glb',
  'street-townswoman-1914-lod1': 'models/street-townswoman-1914-lod1.glb',
  // Street bystander (gentleman), not yet mounted: near version, and -lod1 for beyond ~20 m (tools/assets/PLAN.md section 5).
  'street-gentleman-1914': 'models/street-gentleman-1914.glb',
  'street-gentleman-1914-lod1': 'models/street-gentleman-1914-lod1.glb',
  // The dogs on the Cape Wanbrow road (streetDogs.ts, dogFigures.ts).
  'dog-bibi': 'models/dog-bibi.glb',
  'dog-teddy': 'models/dog-teddy.glb',
  'dog-lili': 'models/dog-lili.glb',
  'dog-satchi': 'models/dog-satchi.glb',
  'dog-chloe': 'models/dog-chloe.glb',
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
      // Loaded on demand so the loader stays out of the main chunk and out of Node tests.
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'), // the files are packed: tools/assets/pack.mjs
      ]);
      const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl(id));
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
      status[id] = 'loaded';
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
 * Show `fallback` in `target` now; swap it for the generated model `id` once that has loaded.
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
