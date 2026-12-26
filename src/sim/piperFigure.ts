import * as THREE from 'three';
import { loadModel, type LoadedModel, type ModelId } from './assetModels';
import { DRAW_RULES, type TieredSkin } from './render/drawBudget';
import { coarserIndices } from './render/coarserSkin';
import { simplifyMesh } from './render/meshSimplify';
import { setShadowShape, shadowWithoutPicture, throwSimpleShadow } from './render/shadowShape';
import { onBones, type SharedSkeleton } from './sharedSkeleton';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';

/**
 * Angus MacLeod as he is seen (C-182): one skinned mesh with man, kilt, plaid and pipes, built by tools/assets (street-piper-1914) and
 * hung on the traffic's shared skeleton. oamaruTraffic.ts says where he is and what he does; which clip that is, is the table LOOKS.
 *
 * Two clocks, as for the dogs (dogFigures.ts): move() runs on the simulation tick and only notes how far he went; drawFrame() poses him once
 * before a picture is drawn. His march and his run go by distance, so a planted foot stays where it landed.
 */
export type PiperState = 'playing' | 'fleeing' | 'down';
type PiperClip = 'idle' | 'walk' | 'run' | 'down';

/** What he does when he moves and when he does not, and how fast (seconds) one runs into the other. */
const LOOKS: Record<PiperState, { moving: PiperClip; still: PiperClip; fadeSec: number }> = {
  playing: { moving: 'walk', still: 'idle', fadeSec: 0.35 },
  fleeing: { moving: 'run', still: 'idle', fadeSec: 0.18 },
  down: { moving: 'down', still: 'down', fadeSec: 0.22 },
};

const MODEL: ModelId = 'street-piper-1914';
const POSE_UP_TO_M = 130;
const STANDS_AFTER_SEC = 0.15;
/** He, his drones and his flying plaid in any pose, about his own feet. */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 2.1);
/**
 * How far his surface may move from each distance of DRAW_RULES.skinTiers on. His colours are a picture, whose seams must stay shut, so the shapes come
 * from simplifyMesh(), which holds them, with the direction of the surface as a second measure (DRAW_RULES.riders).
 */
const OUTLINE_ERROR_M = [0.014, 0.028, 0.06, 0.1, 0.15];

export interface PiperFigure {
  move: (dt: number, distanceM: number, state: PiperState) => void;
  drawFrame: (camera: THREE.Camera) => void;
  report: () => { skinned: boolean; clip: PiperClip };
  dispose: () => void;
}

function shapesOf(geo: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const positions = geo.getAttribute('position').array;
  const normal = geo.getAttribute('normal');
  const full = geo.index!.array;
  const colours = Float32Array.from({ length: normal.count * 3 }, (_, i) => normal.getComponent(Math.floor(i / 3), i % 3));
  const shadow = coarserIndices(positions, full, [DRAW_RULES.skinShadowErrorM])[0];
  const lighter = simplifyMesh({ positions, index: full, colours, colourMetres: DRAW_RULES.riders.normalMetres }, OUTLINE_ERROR_M);
  return [full, ...lighter].map((index) => {
    const shape = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geo.attributes)) shape.setAttribute(name, attribute);
    shape.setIndex(Array.from(index));
    setShadowShape(shape, shadow);
    return shape;
  });
}

export function createPiperFigure(options: {
  /** Moved and turned by the traffic; what stands in it already stays until the model has loaded, and for good if it cannot. */
  group: THREE.Group;
  shared: SharedSkeleton;
  skins: TieredSkin[];
  load?: (id: ModelId) => Promise<LoadedModel>;
}): PiperFigure {
  const { group, shared, skins, load = loadModel } = options;
  const owned: { dispose: () => void }[] = [];
  let figure: SkinnedFigure | null = null;
  let closed = false;
  let state: PiperState = 'playing';
  let clip: PiperClip = 'idle';
  let movedM = 0;
  let owedSec = 0;
  let stillSec = 0;

  load(MODEL).then(
    (model) => {
      if (closed) return;
      figure = attachSkinnedFigure({ group, headPivot: new THREE.Object3D() }, model, 'idle', { offset: new THREE.Vector3(), scale: 1, layer: [] });
      figure.root.traverse((o) => {
        const skin = o as THREE.SkinnedMesh;
        if (!skin.isSkinnedMesh) return;
        const first = shared.enlist(skin.skeleton.bones, skin.skeleton.boneInverses.map((m) => m.clone()));
        const plain = shapesOf(skin.geometry);
        const shapes = onBones(plain, first);
        skin.bind(shared.skeleton, skin.bindMatrix);
        skin.geometry = shapes[0];
        throwSimpleShadow(skin);
        shadowWithoutPicture(skin);
        skin.receiveShadow = true;
        skin.boundingSphere = REACH.clone();
        owned.push(...plain, ...shapes);
        skins.push({ mesh: skin, shapes });
      });
    },
    () => undefined // the stand-in stays
  );

  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  return {
    move: (dt, distanceM, now) => {
      state = now;
      owedSec += dt;
      movedM += distanceM;
      stillSec = distanceM > 1e-5 ? 0 : stillSec + dt;
    },
    drawFrame: (camera) => {
      if (!figure) return;
      camera.getWorldPosition(eye);
      group.getWorldPosition(at);
      if (Math.hypot(at.x - eye.x, at.z - eye.z) > POSE_UP_TO_M) return;
      const look = LOOKS[state];
      const next = movedM > 0 ? look.moving : stillSec > STANDS_AFTER_SEC ? look.still : clip;
      figure.play(next, look.fadeSec);
      if (next === 'walk') figure.walk(movedM);
      if (next === 'run') figure.run(movedM);
      clip = next;
      figure.update(Math.min(0.25, owedSec));
      movedM = 0;
      owedSec = 0;
    },
    report: () => ({ skinned: !!figure, clip }),
    dispose: () => {
      closed = true;
      owned.forEach((o) => o.dispose());
    },
  };
}
