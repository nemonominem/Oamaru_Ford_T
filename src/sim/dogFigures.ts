import * as THREE from 'three';
import { loadModel, type LoadedModel, type ModelId } from './assetModels';
import type { ArticulatedAnimalRig } from './characterModels';
import { skinShapes, type TieredSkin } from './render/drawBudget';
import { throwSimpleShadow } from './render/shadowShape';
import { onBones, type SharedSkeleton } from './sharedSkeleton';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';

/**
 * Dogs drawn from generated models (DOG_SPOTS in streetDogs.ts, every look but 'collie'). They hang on the traffic's shared skeleton
 * and wear one plain material with their colours on the corners, so another dog adds no texture and no shader program.
 *
 * Two clocks, as for the cart horses: move() runs on the simulation tick and only notes how far the dog went; drawFrame() runs once
 * before a picture is drawn and poses the dogs near the camera. The walk goes by distance, so a planted paw stays where it landed.
 * A code-built collie stands in until the model has loaded, and stays if it cannot load.
 */
export interface DogFigure {
  group: THREE.Group;
  /** The stand-in's own joints. Head and tail go on steering the model: a turned head, a wagging tail. */
  rig: ArticulatedAnimalRig;
  move: (dt: number, distanceM: number) => void;
  /** On a seat of the car it sits on its haunches, whatever move() says; false puts it back on its feet. */
  sit: (on: boolean) => void;
}

type DogClip = 'idle' | 'walk' | 'sitUp';

export interface DogReport {
  id: ModelId;
  skinned: boolean;
  x: number;
  z: number;
  clip: DogClip;
}

export interface DogFigures {
  add: (look: ModelId) => DogFigure;
  drawFrame: (camera: THREE.Camera) => void;
  report: () => DogReport[];
  dispose: () => void;
}

const POSE_UP_TO_M = 90;
/** Standing this long, a dog lets go of its stride and stands square. */
const STANDS_AFTER_SEC = 0.15;
/** A dog in any pose, about its own origin. */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.38, 0.02), 0.72);

interface Kept extends DogFigure {
  look: ModelId;
  figure: SkinnedFigure | null;
  /** Its entry among the shapes by distance. */
  skin: TieredSkin | null;
  clip: DogClip;
  seated: boolean;
  movedM: number;
  owedSec: number;
  stillSec: number;
}

export function createDogFigures(options: {
  buildStandIn: () => ArticulatedAnimalRig;
  shared: SharedSkeleton;
  /** Told each dog's shapes when its model arrives (render/drawBudget.ts). */
  skins: TieredSkin[];
  load?: (id: ModelId) => Promise<LoadedModel>;
}): DogFigures {
  const { shared, skins, load = loadModel } = options;
  const dogs: Kept[] = [];
  const owned: { dispose: () => void }[] = [];
  let coat: THREE.Material | null = null;
  let closed = false;

  const dress = (dog: Kept, model: LoadedModel) => {
    const figure = attachSkinnedFigure({ group: dog.group, headPivot: dog.rig.headPivot, tailPivot: dog.rig.tailPivot }, model, 'idle', {
      offset: new THREE.Vector3(),
      scale: 1,
      layer: ['head', 'tail'],
    });
    dog.rig.group.removeFromParent();
    let mesh: THREE.SkinnedMesh | null = null;
    figure.root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    if (!mesh) throw new Error(`${dog.look} has no skinned mesh`);
    const skin = mesh as THREE.SkinnedMesh;
    const first = shared.enlist(skin.skeleton.bones, skin.skeleton.boneInverses.map((m) => m.clone()));
    const plain = skinShapes(skin.geometry);
    const shapes = onBones(plain, first);
    skin.bind(shared.skeleton, skin.bindMatrix);
    skin.geometry = shapes[0];
    if (!coat) owned.push((coat = (skin.material as THREE.Material).clone()));
    skin.material = coat;
    throwSimpleShadow(skin);
    skin.receiveShadow = true;
    skin.boundingSphere = REACH.clone();
    owned.push(...plain.slice(1), ...shapes);
    skins.push((dog.skin = { mesh: skin, shapes, riding: dog.seated }));
    dog.figure = figure;
  };

  const eye = new THREE.Vector3();
  const at = new THREE.Vector3(); // in the world: a dog in the car hangs on the car
  return {
    add: (look) => {
      const rig = options.buildStandIn();
      const group = new THREE.Group();
      group.add(rig.group);
      const dog: Kept = {
        look, rig, group, figure: null, skin: null, clip: 'idle', seated: false, movedM: 0, owedSec: 0, stillSec: 0,
        move: (dt, distanceM) => {
          dog.owedSec += dt;
          dog.movedM += distanceM;
          dog.stillSec = distanceM > 1e-5 ? 0 : dog.stillSec + dt;
        },
        sit: (on) => {
          dog.seated = on;
          if (dog.skin) dog.skin.riding = on;
          dog.movedM = 0;
          dog.stillSec = STANDS_AFTER_SEC + 1;
        },
      };
      dogs.push(dog);
      load(look).then(
        (model) => {
          if (!closed) dress(dog, model);
        },
        () => undefined // the stand-in stays
      );
      return dog;
    },
    drawFrame: (camera) => {
      camera.getWorldPosition(eye);
      for (const dog of dogs) {
        const { figure, group } = dog;
        if (!figure) continue;
        group.getWorldPosition(at);
        if (Math.hypot(at.x - eye.x, at.z - eye.z) > POSE_UP_TO_M) continue;
        if (dog.seated) {
          figure.play('sitUp', 0.01);
          dog.clip = 'sitUp';
        } else if (dog.movedM > 0) {
          figure.walk(dog.movedM);
          dog.clip = 'walk';
        } else if (dog.stillSec > STANDS_AFTER_SEC) {
          figure.play('idle', dog.clip === 'sitUp' ? 0.01 : 0.25);
          dog.clip = 'idle';
        }
        figure.update(Math.min(0.25, dog.owedSec));
        dog.movedM = 0;
        dog.owedSec = 0;
      }
    },
    report: () => dogs.map((d) => {
      d.group.getWorldPosition(at);
      return { id: d.look, skinned: !!d.figure, x: at.x, z: at.z, clip: d.clip };
    }),
    dispose: () => {
      closed = true;
      owned.forEach((o) => o.dispose());
    },
  };
}
