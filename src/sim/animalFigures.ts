import * as THREE from 'three';
import { loadModel, standInFor, type LoadedModel, type ModelId } from './assetModels';
import type { ArticulatedAnimalRig } from './characterModels';
import { skinShapes, type TieredSkin } from './render/drawBudget';
import { GALLOPS, makeGallop, type Gallop, type GallopId } from './quadrupedGallop';
import { makeChew } from './quadrupedChew';
import { easeSit } from './quadrupedSit';
import { shadowWithoutPicture, throwSimpleShadow } from './render/shadowShape';
import { onBones, type SharedSkeleton } from './sharedSkeleton';
import { readGait, walkClipAdvance } from './gait';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';

/**
 * Dogs, cats and geese drawn from generated models (streetDogs.ts, streetCats.ts, streetGeese.ts). They hang on the traffic's shared skeleton and share one
 * material a look and coat, so another animal adds no texture for its bones and no shader program.
 *
 * Two clocks, as for the cart horses: move() runs on the simulation tick and only notes how far the animal went; drawFrame() runs once
 * before a picture is drawn and poses those near the camera. Walk and gallop go by distance, so a planted paw stays where it landed.
 * A bird's model brings its own 'run' (organic_bird.py); the gallop of the others is made in code.
 * A code-built animal stands in until the model has loaded, and stays if it cannot load.
 */
export interface AnimalFigure {
  group: THREE.Group;
  scale: number;
  /** The stand-in's own joints. Head and tail go on steering the model: a turned head, a wagging tail. */
  rig: ArticulatedAnimalRig;
  /** Fetches the model of one that `comesLater`; may be called every tick. */
  bring: () => void;
  move: (dt: number, distanceM: number) => void;
  /** On a seat of the car it sits on its haunches, whatever move() says; false puts it back on its feet. */
  sit: (on: boolean) => void;
  /** On the ground: what it does as soon as it stands still: stands, sits, or lies down to chew. Its look's `rest` until told. */
  settle: (how: Rest) => void;
  /** How much more light its picture gives back than a lit thing would, 1 by itself. For a model of which there is one (nightKiwi.ts). */
  lighten: (times: number) => void;
  /** Where it holds a ball: just under the nose tip, in the world, as last drawn. False until the model is there. */
  mouth: (out: THREE.Vector3) => boolean;
}

type Rest = 'idle' | 'sitUp' | 'chew' | 'flap' | 'probe';
type AnimalClip = Rest | 'walk' | 'gallop' | 'run';

/** How one animal differs from another of the same model. */
export interface AnimalLook {
  model: ModelId;
  /** Multiplies the model's own colours: for a model whose picture was made to be dyed (fur_prep.py --levels). */
  coat?: number;
  scale?: number;
  /** Its row in GALLOPS: 'sheep' unless it says so. Not read for a model with a run of its own. */
  gallop?: GallopId;
  /** What it does when it stands about: 'idle' unless it says so. */
  rest?: Exclude<Rest, 'chew'>;
  /** It lies down with what it carries and chews it (quadrupedChew.ts). */
  chews?: boolean;
  /** Its model is fetched when bring() is called, not at the start: for one that is not always about. */
  comesLater?: boolean;
}

export interface AnimalReport {
  id: ModelId;
  skinned: boolean;
  x: number;
  z: number;
  yaw: number;
  clip: AnimalClip;
}

export interface AnimalFigures {
  add: (look: AnimalLook, standIn: ArticulatedAnimalRig) => AnimalFigure;
  drawFrame: (camera: THREE.Camera) => void;
  report: () => AnimalReport[];
  dispose: () => void;
}

const POSE_UP_TO_M = 90;
/** Standing this long, an animal lets go of its stride and stands square. */
const STANDS_AFTER_SEC = 0.15;
/** How long it takes to get into a pose. */
const SETTLES_SEC: Record<Rest, number> = { idle: 0.3, sitUp: 0.35, chew: 0.55, flap: 0.3, probe: 0.3 };
/** It breaks into a gallop or a run above so many walking strides a second, and falls back to a walk below. */
const RUN = { fromStrides: 2.6, toStrides: 2.1 };
/** A ball sits this far under and behind the nose tip, as shares of the nose's height. */
const MOUTH = { under: 0.13, behind: 0.09 };
/** The soft shade under it, against its width and length on its feet. A little over the ground, as the ground is not quite flat under it. */
const SHADE = { width: 1.9, length: 1, liftM: 0.025 };
/** A dog in any pose (a cat is smaller), about its own origin. */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.38, 0.02), 0.72);

/** The fastest gait: a gallop made in code, or the run a bird's model brings. */
type Fast = Gallop & { name: 'gallop' | 'run' };

interface Kept extends AnimalFigure {
  look: AnimalLook;
  figure: SkinnedFigure | null;
  /** Its entry among the shapes by distance. */
  skin: TieredSkin | null;
  fast: (Fast & { action: THREE.AnimationAction; at: number }) | null;
  shade: THREE.Object3D | null;
  jaw: { bone: THREE.Object3D; at: THREE.Vector3 } | null;
  clip: AnimalClip;
  seated: boolean;
  settled: Rest;
  movedM: number;
  owedSec: number;
  stillSec: number;
}

function skinOf(root: THREE.Object3D, id: ModelId): THREE.SkinnedMesh {
  let skin: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh;
  });
  if (!skin) throw new Error(`${id} has no skinned mesh`);
  return skin;
}

/** The nose tip is the foremost corner of the model; a ball is held under it. */
export function underTheNose(skin: THREE.SkinnedMesh): THREE.Vector3 {
  const corners = skin.geometry.getAttribute('position');
  const nose = new THREE.Vector3(0, 0, -Infinity);
  const corner = new THREE.Vector3();
  for (let i = 0; i < corners.count; i++) if (corner.fromBufferAttribute(corners, i).applyMatrix4(skin.bindMatrix).z > nose.z) nose.copy(corner);
  nose.y *= 1 - MOUTH.under;
  nose.z -= MOUTH.behind * nose.y;
  return nose;
}

function ownRun(model: LoadedModel): Fast | null {
  const clip = model.animations.find((a) => a.name === 'run');
  const run = readGait(model.scene)?.run;
  return clip && run ? { name: 'run', clip, strideM: run.strideM, maxHz: run.maxHz ?? Infinity } : null;
}

function gallopFor(model: LoadedModel, id: GallopId): Fast {
  const withers = model.scene.getObjectByName('chest');
  const row = GALLOPS[id];
  const size = withers ? new THREE.Vector3().setFromMatrixPosition(withers.matrixWorld).y / row.withersM : 1;
  return { name: 'gallop', ...makeGallop(model.scene, row, size) };
}

export function createAnimalFigures(options: {
  shared: SharedSkeleton;
  /** Told each animal's shapes when its model arrives (render/drawBudget.ts). */
  skins: TieredSkin[];
  /** Lays the soft dark spot that people have under their feet, one metre across (oamaruTraffic.ts). */
  shade?: (parent: THREE.Object3D) => THREE.Object3D;
  load?: (id: ModelId) => Promise<LoadedModel>;
}): AnimalFigures {
  const { shared, skins, load = loadModel } = options;
  const animals: Kept[] = [];
  const owned: { dispose: () => void }[] = [];
  const coats = new Map<string, THREE.MeshStandardMaterial>();
  /** What is worked out once a model: its shapes by distance, its fastest gait, and the place under its nose, in the model's frame. */
  const models = new Map<ModelId, { plain: THREE.BufferGeometry[]; fast: Fast; own: THREE.AnimationClip[]; chew: THREE.AnimationClip | null; mouth: THREE.Vector3; size: THREE.Vector3 }>();
  const prepare = ({ model: id, gallop = 'sheep', chews }: AnimalLook, model: LoadedModel) => {
    let kept = models.get(id);
    if (!kept) {
      const skin = skinOf(model.scene, id);
      const plain = skinShapes(skin.geometry);
      owned.push(...plain.slice(1));
      model.scene.updateMatrixWorld(true);
      const mouth = underTheNose(skin);
      models.set(id, (kept = { plain, own: model.animations.map((clip) => (clip.name === 'sitUp' ? easeSit(model.scene, skin, clip) : clip)), fast: ownRun(model) ?? gallopFor(model, gallop), chew: chews ? makeChew(model.scene, skin, mouth) : null, mouth, size: new THREE.Box3().setFromObject(model.scene).getSize(new THREE.Vector3()) }));
    }
    return kept;
  };
  /** Models with corner colours share one material, whatever they are; one with a picture has its own, one a coat. */
  const coatFor = ({ model, coat }: AnimalLook, own: THREE.MeshStandardMaterial) => {
    const key = `${own.map ? model : ''} ${coat ?? ''}`;
    let made = coats.get(key);
    if (!made) {
      made = own.clone();
      if (coat !== undefined) made.color.setHex(coat);
      coats.set(key, made);
      owned.push(made);
    }
    return made;
  };
  let closed = false;

  const dress = (animal: Kept, model: LoadedModel) => {
    const { plain, fast, own, chew, mouth, size } = prepare(animal.look, model);
    const added = [fast.clip, ...(chew ? [chew] : [])].filter((clip) => !model.animations.includes(clip));
    const figure = attachSkinnedFigure({ group: animal.group, headPivot: animal.rig.headPivot, tailPivot: animal.rig.tailPivot }, { ...model, animations: [...own, ...added] }, 'idle', {
      offset: new THREE.Vector3(),
      scale: animal.look.scale ?? 1,
      layer: ['head', 'tail'],
    });
    animal.rig.group.removeFromParent();
    if (options.shade) {
      animal.shade = options.shade(animal.group);
      animal.shade.position.y = SHADE.liftM;
      animal.shade.scale.set(size.x * animal.scale * SHADE.width, 1, size.z * animal.scale * SHADE.length);
      animal.shade.visible = !animal.seated;
    }
    const skin = skinOf(figure.root, animal.look.model);
    const { bones, boneInverses } = skin.skeleton;
    const head = bones.findIndex((b) => b.name === 'head');
    if (head >= 0) animal.jaw = { bone: bones[head], at: mouth.clone().applyMatrix4(boneInverses[head]) };
    const first = shared.enlist(skin.skeleton.bones, skin.skeleton.boneInverses.map((m) => m.clone()));
    const shapes = onBones(plain, first);
    shared.wear(skin, first, skin.bindMatrix);
    skin.geometry = shapes[0];
    skin.material = coatFor(animal.look, skin.material as THREE.MeshStandardMaterial);
    throwSimpleShadow(skin);
    if ((skin.material as THREE.MeshStandardMaterial).map) shadowWithoutPicture(skin);
    skin.receiveShadow = true;
    skin.boundingSphere = REACH.clone();
    owned.push(...shapes);
    animal.fast = { ...fast, action: figure.mixer.clipAction(fast.clip), at: 0 };
    skins.push((animal.skin = { mesh: skin, shapes, riding: animal.seated }));
    animal.figure = figure;
  };

  const eye = new THREE.Vector3();
  const at = new THREE.Vector3(); // in the world: a dog in the car hangs on the car
  return {
    add: (look, rig) => {
      const group = new THREE.Group();
      rig.group.scale.multiplyScalar(look.scale ?? 1);
      group.add(rig.group);
      let asked = false;
      const animal: Kept = {
        look, rig, group, scale: look.scale ?? 1, figure: null, skin: null, fast: null, shade: null, jaw: null, clip: 'idle', seated: false, settled: look.rest ?? 'idle', movedM: 0, owedSec: 0, stillSec: 0,
        bring: () => {
          if (asked) return;
          asked = true;
          if (load === loadModel) standInFor(look.model, rig.group);
          load(look.model).then(
            (model) => {
              if (!closed) dress(animal, model);
            },
            () => undefined // the stand-in stays
          );
        },
        move: (dt, distanceM) => {
          animal.owedSec += dt;
          animal.movedM += distanceM;
          animal.stillSec = distanceM > 1e-5 ? 0 : animal.stillSec + dt;
        },
        sit: (on) => {
          animal.seated = on;
          if (animal.skin) animal.skin.riding = on;
          if (animal.shade) animal.shade.visible = !on; // no ground under a seat
          animal.movedM = 0;
          animal.stillSec = STANDS_AFTER_SEC + 1;
        },
        settle: (how) => {
          animal.settled = how;
        },
        lighten: (times) => {
          (animal.skin?.mesh.material as THREE.MeshStandardMaterial | undefined)?.color.setHex(look.coat ?? 0xffffff).multiplyScalar(times);
        },
        mouth: (out) => {
          if (!animal.jaw) return false;
          animal.jaw.bone.updateWorldMatrix(true, false);
          out.copy(animal.jaw.at).applyMatrix4(animal.jaw.bone.matrixWorld);
          return true;
        },
      };
      animals.push(animal);
      if (!look.comesLater) animal.bring();
      return animal;
    },
    drawFrame: (camera) => {
      camera.getWorldPosition(eye);
      for (const animal of animals) {
        const { figure, group } = animal;
        if (!figure || !group.visible) continue;
        group.getWorldPosition(at);
        if (Math.hypot(at.x - eye.x, at.z - eye.z) > POSE_UP_TO_M) continue;
        if (animal.seated) {
          figure.play('sitUp', 0.01);
          animal.clip = 'sitUp';
        } else if (animal.movedM > 0) {
          const { fast, scale } = animal;
          const paces = animal.owedSec > 0 && figure.gait ? animal.movedM / animal.owedSec / (figure.gait.walk.strideM * scale) : 0;
          if (fast && paces > (animal.clip === fast.name ? RUN.toStrides : RUN.fromStrides)) {
            figure.play(fast.name, 0.18);
            fast.action.timeScale = 0;
            const strides = Math.min(walkClipAdvance(animal.movedM, fast.strideM, 1, scale), fast.maxHz * animal.owedSec);
            fast.at = (fast.at + strides) % 1;
            fast.action.time = fast.at * fast.clip.duration;
            animal.clip = fast.name;
          } else {
            figure.walk(animal.movedM);
            animal.clip = 'walk';
          }
        } else if (animal.stillSec > STANDS_AFTER_SEC) {
          const rest = animal.settled;
          figure.play(rest, SETTLES_SEC[rest]);
          animal.clip = rest;
        }
        figure.update(Math.min(0.25, animal.owedSec));
        animal.movedM = 0;
        animal.owedSec = 0;
      }
    },
    report: () => animals.map((d) => {
      d.group.getWorldPosition(at);
      return { id: d.look.model, skinned: !!d.figure, x: at.x, z: at.z, yaw: d.group.rotation.y, clip: d.clip };
    }),
    dispose: () => {
      closed = true;
      owned.forEach((o) => o.dispose());
    },
  };
}
