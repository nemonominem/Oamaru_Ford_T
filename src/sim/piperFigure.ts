import * as THREE from 'three';
import { loadModel, type LoadedModel, type ModelId } from './assetModels';
import { DRAW_RULES, type TieredSkin } from './render/drawBudget';
import { coarserIndices } from './render/coarserSkin';
import { simplifyMesh } from './render/meshSimplify';
import { setShadowShape, shadowWithoutPicture, shareIndex, throwSimpleShadow } from './render/shadowShape';
import { onBones, type SharedSkeleton } from './sharedSkeleton';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';
import type { EnvironmentState } from './types';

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
/** From here on nobody notices that his plaid is on or off. */
const CHANGES_FROM_M = 70;
/** He, his drones and his flying plaid in any pose, about his own feet. */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 2.1);
/**
 * How far his surface may move from each distance of DRAW_RULES.skinTiers on. His colours are a picture, whose seams must stay shut, so the shapes come
 * from simplifyMesh(), which holds them, with the direction of the surface as a second measure (DRAW_RULES.riders).
 */
const OUTLINE_ERROR_M = [0.014, 0.028, 0.06, 0.1, 0.15];

/**
 * His plaid is for cold weather: he has it on in rain, snow and strong wind, and in any weather from `onBelowC` down, which is all winter and most of
 * spring and autumn. Once on it stays on until it is `offFromC`, so that he does not dress and undress round one temperature.
 */
export const PLAID_WEATHER = { always: ['rainy', 'snowy', 'windy'], onBelowC: 14, offFromC: 16 } as const;
export type PiperAir = Pick<EnvironmentState, 'weather' | 'temperatureC' | 'autoWeather'>;

export function wantsPlaid(air: Pick<PiperAir, 'weather' | 'temperatureC'>, hasIt: boolean): boolean {
  if ((PLAID_WEATHER.always as readonly string[]).includes(air.weather)) return true;
  return air.temperatureC < (hasIt ? PLAID_WEATHER.offFromC : PLAID_WEATHER.onBelowC);
}

export interface PiperFigure {
  move: (dt: number, distanceM: number, state: PiperState) => void;
  /** `air`: the weather he dresses for. */
  drawFrame: (camera: THREE.Camera, air?: PiperAir) => void;
  report: () => { skinned: boolean; clip: PiperClip; plaid: boolean };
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

/** The same shapes, on the same corners, without the plaid and its brooch: every corner of those hangs on a plaid bone, if only by a hundredth (plaid.py). */
function withoutPlaid(shapes: readonly THREE.BufferGeometry[], bones: readonly THREE.Bone[]): THREE.BufferGeometry[] {
  const { skinIndex, skinWeight } = shapes[0].attributes;
  const isPlaid = bones.map((b) => b.name.startsWith('plaid'));
  const ofPlaid = Array.from({ length: skinIndex.count }, (_, i) => [0, 1, 2, 3].some((k) => skinWeight.getComponent(i, k) > 0 && isPlaid[skinIndex.getComponent(i, k)]));
  const rest = (index: ArrayLike<number>, from = 0, to = index.length) => {
    const kept: number[] = [];
    for (let i = from; i < to; i += 3) if (!(ofPlaid[index[i]] && ofPlaid[index[i + 1]] && ofPlaid[index[i + 2]])) kept.push(index[i], index[i + 1], index[i + 2]);
    return kept;
  };
  return shapes.map((worn) => {
    const shape = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(worn.attributes)) shape.setAttribute(name, attribute);
    const seen = worn.userData.seenIndices as number;
    shape.setIndex(rest(worn.index!.array, 0, seen));
    setShadowShape(shape, rest(worn.index!.array, seen));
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
  let plaid = true;
  /** The shapes that are drawn, and what they are with the plaid and without. */
  let dressed: Record<'shapes' | 'withPlaid' | 'bare', THREE.BufferGeometry[]> | null = null;
  let firstLook = true;

  load(MODEL).then(
    (model) => {
      if (closed) return;
      figure = attachSkinnedFigure({ group, headPivot: new THREE.Object3D() }, model, 'idle', { offset: new THREE.Vector3(), scale: 1, layer: [] });
      figure.root.traverse((o) => {
        const skin = o as THREE.SkinnedMesh;
        if (!skin.isSkinnedMesh) return;
        const first = shared.enlist(skin.skeleton.bones, skin.skeleton.boneInverses.map((m) => m.clone()));
        const withPlaid = shapesOf(skin.geometry);
        const bare = withoutPlaid(withPlaid, skin.skeleton.bones);
        const shapes = onBones(withPlaid, first);
        dressed = { shapes, withPlaid, bare };
        skin.bind(shared.skeleton, skin.bindMatrix);
        skin.geometry = shapes[0];
        throwSimpleShadow(skin);
        shadowWithoutPicture(skin);
        skin.receiveShadow = true;
        skin.boundingSphere = REACH.clone();
        owned.push(...withPlaid, ...bare, ...shapes);
        skins.push({ mesh: skin, shapes });
        dress(plaid);
      });
    },
    () => undefined // the stand-in stays
  );

  const dress = (on: boolean) => {
    plaid = on;
    dressed?.shapes.forEach((shape, i) => shareIndex((on ? dressed!.withPlaid : dressed!.bare)[i], shape));
  };
  const frustum = new THREE.Frustum();
  const view = new THREE.Matrix4();
  const body = new THREE.Sphere();
  /** Nobody sees him change: he is out of the picture, or too far off. */
  const unseen = (camera: THREE.Camera, farM: number) => {
    if (farM > CHANGES_FROM_M) return true;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return !frustum.intersectsSphere(body.set(at, REACH.radius + REACH.center.y));
  };

  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  return {
    move: (dt, distanceM, now) => {
      state = now;
      owedSec += dt;
      movedM += distanceM;
      stillSec = distanceM > 1e-5 ? 0 : stillSec + dt;
    },
    drawFrame: (camera, air) => {
      if (!figure) return;
      camera.getWorldPosition(eye);
      group.getWorldPosition(at);
      const farM = Math.hypot(at.x - eye.x, at.z - eye.z);
      // Weather that the player picks changes the whole street at once, and him with it; weather that comes by itself waits until nobody looks.
      if (air && wantsPlaid(air, plaid) !== plaid && (firstLook || !air.autoWeather || unseen(camera, farM))) dress(!plaid);
      if (air) firstLook = false;
      if (farM > POSE_UP_TO_M) return;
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
    report: () => ({ skinned: !!figure, clip, plaid }),
    dispose: () => {
      closed = true;
      owned.forEach((o) => o.dispose());
    },
  };
}
