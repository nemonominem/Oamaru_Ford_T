import * as THREE from 'three';
import { PIVOT_GAITS, pivotGaitPhase, pivotPhaseOf } from './gait';
import type { StreetEmitter } from './streetSounds';
import { tagKind } from '../qa/renderBreakdown';
import {
  TOTAL_CIRCUIT_LEN,
  projectToCircuitLoop,
  clearCircuitDistance,
  sampleCircuitLoop,
} from './circuitPath';
import {
  ROAD_OBSTRUCTIONS,
  SIDE_STREET_BLOCKADES,
  blockadeLocalToWorld,
  blockadeOpenDrayPose,
  SPEED_TRAP_ZONE,
  getActiveWorldColliders,
  getRenderedGroundHeight,
  getTerrainHeightAndSurface,
  sampleFootprintGround,
} from './terrain';
import {
  ArticulatedHumanRig,
  HumanPreset,
  createCharacterPool,
} from './characterModels';
import {
  clearPersistedKiwiGrudge,
  loadPersistedKiwiGrudge,
  savePersistedKiwiGrudge,
} from './arthurTour';
import {
  advanceAlongCircuit,
  chooseLaneAndSpeed,
  holdBehindQueue,
  noteRoadUser,
  shortestAngleDiff,
  type CircuitDriver,
  type RoadUserAhead,
} from './circuitDriving';
import { createCrossingKeeper } from './crossingKeeper';
import { crossingHoldSpeed, roadDirZ, roadQueueSpeed, type LevelCrossing } from './railway';
import { islandAhead, laneBesideIsland } from './roadIslands';
import { TROOPERS_MEMORIAL } from './troopersMemorial';
import { simRng } from './seededRng';
import { updatesAt60Hz } from './fixedTicker';
import { keepOutsideCar, stepChaserTowardCar, stepWalkerToward } from './pedestrianContact';
import { keepFigureOutsideCar, type BoxShape, type CarPose } from './carFootprint';
import { noShove, SHAKEN_ACCEL_MPS2, takeLostSpeed, type Shove } from './contacts/contactWorld';
import { LOOSE_HORSE_BOX, LOOSE_HORSE_SPOTS } from './looseHorses';
import { getStaticPropCollidersNear } from './propColliders';
import { chooseFallSpot, chooseRecoverySpot, lyingClearOfProps, type FallSpot } from './piperLanding';
import { adoptSkinnedFigure, type SkinnedFigure } from './skinnedFigure';
import { RaceEntrantCategory, RaceStandingEntry, SurfaceType, TrialMode } from './types';

/**
 * Two-bone limb in the YZ plane. rotation.x = 0 hangs the bone on local −Y.
 * A negative rotation.x swings that bone toward +Z (the bicycle's forward).
 * poleUp holds the mid joint above the root-to-target line, which is a knee;
 * false holds it below, which is an elbow.
 */
export function poseSagittalLimb(
  root: THREE.Object3D,
  mid: THREE.Object3D,
  originY: number,
  originZ: number,
  targetY: number,
  targetZ: number,
  len1: number,
  len2: number,
  poleUp: boolean,
): void {
  const dy = targetY - originY;
  const dz = targetZ - originZ;
  const raw = Math.hypot(dy, dz);
  const maxReach = len1 + len2 - 0.012;
  const minReach = Math.abs(len1 - len2) + 0.012;
  const dist = Math.min(maxReach, Math.max(minReach, raw || minReach));
  const inv = raw > 1e-5 ? 1 / raw : 1;
  const dirY = raw > 1e-5 ? dy * inv : -1;
  const dirZ = raw > 1e-5 ? dz * inv : 0;
  const adj = (len1 * len1 + dist * dist - len2 * len2) / (2 * dist);
  const bend = Math.sqrt(Math.max(0, len1 * len1 - adj * adj));
  const pole = poleUp ? 1 : -1;
  const jointY = dirY * adj + pole * dirZ * bend;
  const jointZ = dirZ * adj - pole * dirY * bend;
  root.rotation.set(Math.atan2(-jointZ, -jointY), 0, 0);
  const sy = dirY * dist - jointY;
  const sz = dirZ * dist - jointZ;
  const c = Math.cos(root.rotation.x);
  const s = Math.sin(root.rotation.x);
  const localY = sy * c + sz * s;
  const localZ = -sy * s + sz * c;
  mid.rotation.set(Math.atan2(-localZ, -localY), 0, 0);
}

export type ObstacleKind = 'vehicle' | 'parked-car' | 'prop' | 'cyclist' | 'pedestrian' | 'animal';
export type ObstacleActorType =
  | 'walker'
  | 'spectator'
  | 'constable'
  | 'piper'
  | 'cyclist'
  | 'dog'
  | 'sheep'
  | 'cat'
  | 'goose'
  | 'horse'
  | 'race-animal'
  | 'car'
  | 'barrel';

export interface DynamicObstacle {
  x: number;
  z: number;
  radius: number;
  kind: ObstacleKind;
  restitution?: number;
  vx?: number;
  vz?: number;
  actorType?: ObstacleActorType;
  actorIdx?: number;
  /**
   * C-123: plan shape of a long actor (dray, car, horse) as an oriented box around (x, z), heading `yaw`.
   * When set, the car meets this box instead of the `radius` circle. Measured from the rendered
   * meshes with __oamaruQa.trafficFootprints().
   */
  box?: BoxShape;
  yaw?: number;
  /** C-098: how far a crash has pushed this vehicle off its line. Set only while a contact world that shoves is in use. */
  shove?: Shove;
}

/** Centre to centre, a dray's horse (3.05 m ahead) and the car's tail (1.74 m) with 2 m to spare (C-135). */
const SPAWN_CLEAR_M = 7;

/** C-123: measured plan shapes (metres from the actor's origin), see DynamicObstacle.box. */
export const ACTOR_BOX_SHAPES = {
  // Horse and cart: horse's nose 3.0 m ahead of the origin, cart tail 2.11 m behind, 1.86 m across.
  dray: { halfWidth: 0.95, front: 3.05, rear: 2.15 },
  // Rival and parked touring cars: 3.18-3.28 m long, 1.72 m across.
  motorCar: { halfWidth: 0.88, front: 1.68, rear: 1.62 },
  // Loose horse: see looseHorses.ts.
  horse: LOOSE_HORSE_BOX,
} as const satisfies Record<string, BoxShape>;

export interface CrowdCluster {
  x: number;
  z: number;
  density: number;
  label: string;
}

export interface GroundingSampleEntry {
  kind: string;
  id: string;
  surface: string;
  x: number;
  z: number;
  actualY: number;
  groundY: number;
  delta: number;
}

export interface GroundingSurfaceSummary {
  surface: string;
  count: number;
  maxAbsDelta: number;
  worstId: string | null;
  violationCount: number;
}

export interface GroundingAuditResult {
  ok: boolean;
  count: number;
  maxAbsDelta: number;
  worst: GroundingSampleEntry | null;
  violations: GroundingSampleEntry[];
  bySurface: Record<string, GroundingSurfaceSummary>;
}

export interface FootprintAuditEntry {
  id: string;
  title: string;
  kind: 'building' | 'structure';
  x: number;
  z: number;
  width: number;
  depth: number;
  yaw: number;
  group: THREE.Object3D;
}

export interface RaceEntrantHealthEntry {
  id: string;
  progress: number;
  speed: number;
  stalledFrames: number;
  maxStalledFrames: number;
}

export interface PlayerTrafficContext {
  x: number;
  z: number;
  yaw: number;
  speedMps: number;
  badDrivingIntensity: number;
  hornJustFired: boolean;
  surface: SurfaceType;
  trialMode?: TrialMode;
  nightFactor?: number;
  lapCount?: number;
  /** C-026: the level crossings, open or closed (railway.ts). Everyone on the road waits at a closed one. */
  crossings?: readonly LevelCrossing[];
}

export interface SpatialTrafficAudioHints {
  crowdProximity: number;
  crowdDensity: number;
  nearestCrowdDist: number;
  nearestClusterLabel: string;
  crowdPan: number;
  /** Carts, ridden horses and bicycles, each with its own place, speed and gait phase (C-097: streetSounds.ts). */
  street: readonly StreetEmitter[];
  horsePan: number;
  horseStartleIntensity: number;
  otherCarProximity: number;
  otherCarPan: number;
  harbourProximity: number;
  harbourPan: number;
  dogBarkIntensity: number;
  dogPan: number;
  chasingDogCount: number;
  sheepPanicIntensity: number;
  sheepPan: number;
  trainProximity: number;
  trainPan: number;
  piperProximity: number;
  piperPan: number;
  piperPanicLevel: number;
  piperDown: boolean;
  piperJustHit: boolean;
  kiwiEscapedJustNow: boolean;
  kiwiGrudgeActive: boolean;
  kiwiPan: number;
  grudgeShoutJustNow: boolean;
  grudgeShoutPan: number;
  barrelHitJustNow: boolean;
  barrelPan: number;
  lateRacePressure: boolean;
}

interface IdleSpectator {
  group: THREE.Group;
  head: THREE.Object3D;
  arms: THREE.Object3D[];
  elbows: THREE.Object3D[];
  phase: number;
  mode: 'cheering' | 'discussing' | 'watching';
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  knockX: number;
  knockZ: number;
  knockVx: number;
  knockVz: number;
  stumbleTimer: number;
  collidable: boolean;
}

interface WalkingPedestrian {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftKnee: THREE.Object3D;
  rightKnee: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftElbow: THREE.Object3D;
  rightElbow: THREE.Object3D;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  speed: number;
  phase: number;
  progress: number;
  dir: 1 | -1;
  evadeTimer: number;
  gait?: 'unsteady';
  x: number;
  z: number;
  latOffset: number;
  knockX: number;
  knockZ: number;
  knockVx: number;
  knockVz: number;
  stumbleTimer: number;
  /** U-054: 0 = walking the footpath, 1 = chasing the car (grudge), 2 = walking back to the footpath. */
  chaseMode: 0 | 1 | 2;
}

interface IdleAnimal {
  kind: 'horse';
  x: number;
  z: number;
  /** Rendered group whose heading the collision box follows (loose horses). */
  yawGroup?: THREE.Object3D;
  head: THREE.Object3D;
  tail: THREE.Object3D;
  startleTimer: number;
  phase: number;
  /** P-12 organic route: the generated horse that replaces the primitive once loaded (loose horses only). */
  skinned?: { figure: SkinnedFigure | null };
}

interface ReactiveDog {
  group: THREE.Group;
  head: THREE.Object3D;
  tail: THREE.Object3D;
  legs: THREE.Object3D[];
  knees: THREE.Object3D[];
  homeX: number;
  homeZ: number;
  homeYaw: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  canChase: boolean;
  isChasing: boolean;
  barkLevel: number;
  flankSign: number;
  phase: number;
  vx: number;
  vz: number;
  hitTimer: number;
}

interface ReactiveSheep {
  group: THREE.Group;
  head: THREE.Object3D;
  tail: THREE.Object3D;
  legs: THREE.Object3D[];
  knees: THREE.Object3D[];
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  panicTimer: number;
  scatterBias: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  phase: number;
}

interface MovingVintageCar {
  id: string;
  name: string;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  headlightBulbs: THREE.Mesh[];
  progress: number;
  totalDist: number;
  speedMps: number;
  curSpeedMps: number;
  laneOffset: number;
  baseLaneOffset: number;
  curLaneOffset: number;
  gridProgress: number;
  gridLane: number;
  x: number;
  z: number;
  yaw: number;
  isYielding: boolean;
  lowSpeedSec: number;
  stalledFrames: number;
  maxStalledFrames: number;
}

interface MovingHorseDray {
  group: THREE.Group;
  horseLegs: THREE.Object3D[];
  horseKnees: THREE.Object3D[];
  cartWheels: THREE.Object3D[];
  head: THREE.Object3D;
  tail: THREE.Object3D;
  progress: number;
  speedMps: number;
  curSpeedMps: number;
  laneOffset: number;
  baseLaneOffset: number;
  curLaneOffset: number;
  x: number;
  z: number;
  yaw: number;
  isYielding: boolean;
  lowSpeedSec: number;
}

interface MovingCyclist {
  id: string;
  name: string;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  crank: THREE.Object3D;
  pedals: [THREE.Object3D, THREE.Object3D];
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftKnee: THREE.Object3D;
  rightKnee: THREE.Object3D;
  progress: number;
  totalDist: number;
  speedMps: number;
  curSpeedMps: number;
  laneOffset: number;
  baseLaneOffset: number;
  curLaneOffset: number;
  gridProgress: number;
  gridLane: number;
  x: number;
  z: number;
  yaw: number;
  hitTimer: number;
  phase: number;
  isYielding: boolean;
  lowSpeedSec: number;
  stalledFrames: number;
  maxStalledFrames: number;
}

interface RaceAnimalRacer {
  id: string;
  name: string;
  species: 'horse' | 'sheep' | 'dog' | 'goose' | 'cat';
  group: THREE.Group;
  headPivot?: THREE.Object3D;
  tailPivot?: THREE.Object3D;
  legPivots?: THREE.Object3D[];
  kneePivots?: THREE.Object3D[];
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  neck?: THREE.Object3D;
  progress: number;
  totalDist: number;
  speedMps: number;
  curSpeedMps: number;
  laneOffset: number;
  baseLaneOffset: number;
  curLaneOffset: number;
  gridProgress: number;
  gridLane: number;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  hitTimer: number;
  phase: number;
  obsIndex: number;
  isYielding: boolean;
  lowSpeedSec: number;
  stalledFrames: number;
  maxStalledFrames: number;
}

interface Seagull {
  group: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  centerX: number;
  centerZ: number;
  baseY: number;
  orbitR: number;
  speed: number;
  phase: number;
}

interface StreetCat {
  group: THREE.Group;
  tail: THREE.Object3D;
  /** Hip pivots: front-left, front-right, back-left, back-right (U-019 / 13 Dec playtest: legs swing in a walking gait). */
  legs: THREE.Object3D[];
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  sit: boolean;
  flee: number;
  vx: number;
  vz: number;
  phase: number;
}

interface StreetGoose {
  group: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  neck: THREE.Object3D;
  x: number;
  z: number;
  yaw: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  flee: number;
  vx: number;
  vz: number;
  phase: number;
}

interface BeatConstable {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftKnee: THREE.Object3D;
  rightKnee: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftElbow: THREE.Object3D;
  rightElbow: THREE.Object3D;
  head: THREE.Object3D;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  chasing: boolean;
  chaseLeft: number;
  knockVx: number;
  knockVz: number;
  stumbleTimer: number;
  phase: number;
}

export interface TrafficActorOverride {
  id: string;
  x?: number;
  z?: number;
  yaw?: number;
  speed?: number;
  laneOffset?: number;
  progress?: number;
  totalDist?: number;
}

export interface TrafficSerializedState {
  trialMode: TrialMode;
  kiwiGrudgeActive: boolean;
  arthurTourSuppressGrudge: boolean;
  raceHeldOnGrid: boolean;
  flagDropTarget: number;
  flagDropSmooth: number;
  raceElapsedSec: number;
  playerCrossedStartLine?: boolean;
  challengerIds: string[];
  challengerSurgeBias: number;
  piper?: {
    x: number;
    z: number;
    yaw: number;
    state: 'playing' | 'fleeing' | 'down';
    panicTimer: number;
    downTimer: number;
    noFlee?: boolean;
  };
  breweryDray?: {
    shuttleDist: number;
    x: number;
    z: number;
    yaw: number;
    curSpeedMps: number;
    dropCooldown: number;
  };
  cars?: TrafficActorOverride[];
  drays?: TrafficActorOverride[];
  cyclists?: TrafficActorOverride[];
  raceAnimals?: TrafficActorOverride[];
}

export interface OamaruTrafficHandle {
  group: THREE.Group;
  /**
   * Once per rendered frame, before its ticks: clears the "just happened" flags of getSpatialAudioHints(). A flag
   * raised by any tick, or by notifyActorCollision(), stays up until the next frame, so each event is heard once.
   */
  beginFrame: () => void;
  /** One simulation tick (C-092). Called on the fixed tick, never on frame time; dt 0 only re-poses the figures. */
  update: (
    dt: number,
    elapsed: number,
    windMps: number,
    lightsOn: boolean,
    player?: PlayerTrafficContext
  ) => void;
  getObstacles: () => DynamicObstacle[];
  /** C-098: let a contact world push drays and motor cars off their line (off by default: they stand like walls). */
  setShovable: (on: boolean) => void;
  /** Put every shoved vehicle back on its line at once (a scene was loaded, the race grid was staged). */
  clearShoves: () => void;
  notifyActorCollision: (
    obs: DynamicObstacle,
    pushDirX: number,
    pushDirZ: number,
    inboundSpeed: number
  ) => void;
  setTrialMode: (mode: TrialMode) => void;
  stageRaceGrid: () => void;
  setRaceCountdownHold: (held: boolean, flagDropProgress?: number) => void;
  setArthurTourSuppressGrudge: (suppress: boolean) => void;
  clearKiwiGrudge: () => void;
  captureState: () => TrafficSerializedState;
  /** `keepClear`: spots (the player's car) that drays and cars put back on their starting marks must not stand on. */
  applyState: (
    saved: TrafficSerializedState,
    options?: { resetActors?: boolean; keepClear?: readonly { x: number; z: number }[] }
  ) => void;
  getRaceHealth: () => RaceEntrantHealthEntry[];
  getRivalMapPoints: () => { x: number; z: number; category: RaceEntrantCategory }[];
  getRivalCarStates: () => { x: number; z: number; yaw: number }[];
  getDynamicDebugStates: () => {
    id: string;
    kind: 'car' | 'van' | 'dray' | 'cyclist' | 'animal';
    x: number;
    z: number;
    yaw: number;
    speed: number;
    laneOffset: number;
    progress: number;
  }[];
  /** Piper position; when down, `lyingClear` says his lying body touches no prop or wall (U-063). */
  getPiperMapPoint: () => { x: number; z: number; down: boolean; lyingClear?: boolean; fellInPlace?: boolean };
  getPeopleAuditPoints: () => Array<{
    id: string;
    category: 'walker' | 'spectator' | 'constable' | 'piper';
    x: number;
    z: number;
  }>;
  getRacePosition: (px: number, pz: number, playerLap: number) => number;
  getRaceStandings: (px: number, pz: number, playerLap: number) => RaceStandingEntry[];
  getSpatialAudioHints: (
    px: number,
    pz: number,
    pYaw?: number,
    trainPos?: { x: number; z: number }
  ) => SpatialTrafficAudioHints;
  getGroundingAudit: () => GroundingAuditResult;
  getFootprintEntries: () => readonly FootprintAuditEntry[];
  dispose: () => void;
}

export function buildOamaruTraffic(getWalkableMeshes?: () => readonly THREE.Object3D[]): OamaruTrafficHandle {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const charPool = track(createCharacterPool());

  const footCanvas = document.createElement('canvas');
  footCanvas.width = 64;
  footCanvas.height = 64;
  const footCtx = footCanvas.getContext('2d')!;
  const footGrad = footCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  footGrad.addColorStop(0, 'rgba(28, 24, 18, 0.55)');
  footGrad.addColorStop(1, 'rgba(28, 24, 18, 0)');
  footCtx.fillStyle = footGrad;
  footCtx.fillRect(0, 0, 64, 64);
  const footTex = track(new THREE.CanvasTexture(footCanvas));
  footTex.colorSpace = THREE.SRGBColorSpace;
  const footMat = track(
    new THREE.MeshBasicMaterial({
      map: footTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const footGeo = track(new THREE.CircleGeometry(0.42, 14));
  footGeo.rotateX(-Math.PI / 2);
  const addFootDisc = (parent: THREE.Object3D) => {
    const disc = new THREE.Mesh(footGeo, footMat);
    disc.position.y = 0.03;
    disc.renderOrder = 2;
    parent.add(disc);
  };

  // Period Vehicle, Cart & Bird Materials
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd4aa4f, roughness: 0.28, metalness: 0.88 }));
  const timberCartMat = track(new THREE.MeshStandardMaterial({ color: 0x6c4c2f, roughness: 0.82 }));
  const burlapMat = track(new THREE.MeshStandardMaterial({ color: 0xa68f68, roughness: 0.95 }));
  const ironWheelMat = track(new THREE.MeshStandardMaterial({ color: 0x222325, roughness: 0.55, metalness: 0.6 }));

  // Textured timber packing crate & staved oak cask materials (U-044)
  const crateCanvas = document.createElement('canvas');
  crateCanvas.width = 128;
  crateCanvas.height = 128;
  const crateCtx = crateCanvas.getContext('2d')!;
  crateCtx.fillStyle = '#9c784c';
  crateCtx.fillRect(0, 0, 128, 128);
  for (let p = 0; p < 5; p++) {
    crateCtx.fillStyle = p % 2 === 0 ? '#a88355' : '#916d43';
    crateCtx.fillRect(0, p * 25 + 1, 128, 22);
    crateCtx.fillStyle = '#4a321a';
    crateCtx.fillRect(0, p * 25, 128, 2);
  }
  crateCtx.strokeStyle = '#6f4e2a';
  crateCtx.lineWidth = 10;
  crateCtx.strokeRect(5, 5, 118, 118);
  crateCtx.beginPath();
  crateCtx.moveTo(8, 120);
  crateCtx.lineTo(120, 8);
  crateCtx.stroke();
  const crateTex = track(new THREE.CanvasTexture(crateCanvas));
  crateTex.colorSpace = THREE.SRGBColorSpace;
  crateTex.name = 'crate-plank-tex';
  const texturedCrateMat = track(
    new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.86 })
  );

  const caskCanvas = document.createElement('canvas');
  caskCanvas.width = 128;
  caskCanvas.height = 128;
  const caskCtx = caskCanvas.getContext('2d')!;
  caskCtx.fillStyle = '#6f4828';
  caskCtx.fillRect(0, 0, 128, 128);
  for (let s = 0; s < 10; s++) {
    const sx = Math.round(s * 12.8);
    caskCtx.fillStyle = s % 2 === 0 ? '#794f2d' : '#654022';
    caskCtx.fillRect(sx + 1, 0, 11, 128);
    caskCtx.fillStyle = '#382210';
    caskCtx.fillRect(sx, 0, 1.5, 128);
  }
  const caskTex = track(new THREE.CanvasTexture(caskCanvas));
  caskTex.colorSpace = THREE.SRGBColorSpace;
  caskTex.name = 'oak-cask-stave-tex';
  const texturedCaskMat = track(
    new THREE.MeshStandardMaterial({ map: caskTex, roughness: 0.78 })
  );
  const rubberTyreMat = track(new THREE.MeshStandardMaterial({ color: 0x45433f, roughness: 0.86 }));
  const barrierRedMat = track(new THREE.MeshStandardMaterial({ color: 0x8f2924, roughness: 0.75 }));
  const barrierWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.78 }));
  const glassMat = track(new THREE.MeshStandardMaterial({ color: 0xa8c2cf, roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.55 }));
  const leatherSeatMat = track(new THREE.MeshStandardMaterial({ color: 0x3d2318, roughness: 0.68 }));

  const bayHorseHex = 0x5b341f;
  const chestnutHorseHex = 0x804728;
  const dappleGreyHex = 0x9b9a95;

  const gullWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf2f0eb, roughness: 0.72 }));
  const gullTipMat = track(new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.75 }));
  const beakMat = track(new THREE.MeshStandardMaterial({ color: 0xd98c2b, roughness: 0.6 }));

  const idleAnimals: IdleAnimal[] = [];
  const dogs: ReactiveDog[] = [];
  const sheepList: ReactiveSheep[] = [];
  const spectators: IdleSpectator[] = [];
  const walkers: WalkingPedestrian[] = [];
  const crowdClusters: CrowdCluster[] = [];
  const movingCars: MovingVintageCar[] = [];
  const movingDrays: MovingHorseDray[] = [];
  const movingCyclists: MovingCyclist[] = [];
  const obstacles: DynamicObstacle[] = [];
  // C-123: obstacles with a box footprint, and the rendered group whose heading the box follows.
  const boxedObstacles: {
    obs: DynamicObstacle;
    group: THREE.Object3D;
    /** C-098: the drawn root, where the traffic last put it (its line), and where a shove last left it. */
    root: THREE.Object3D;
    line: { x: number; y: number; z: number; yaw: number };
    shown: { x: number; z: number };
  }[] = [];
  /** Heading of a group in traffic space: its own yaw plus its parents' (they turn about Y only). */
  const headingOf = (g: THREE.Object3D): number => {
    let yaw = 0;
    let o: THREE.Object3D | null = g;
    while (o && o !== group) {
      yaw += o.rotation.y;
      o = o.parent;
    }
    return yaw;
  };
  const addBox = (obs: DynamicObstacle, shape: BoxShape, headingGroup: THREE.Object3D) => {
    obs.box = shape;
    obs.yaw = headingOf(headingGroup);
    let root = headingGroup;
    while (root.parent && root.parent !== group) root = root.parent;
    boxedObstacles.push({
      obs,
      group: headingGroup,
      root,
      line: { x: root.position.x, y: root.position.y, z: root.position.z, yaw: root.rotation.y },
      shown: { x: NaN, z: NaN },
    });
  };
  /**
   * C-098: draw a struck vehicle where the crash has pushed it. The traffic goes on steering its line and knows nothing of
   * this; the shove fades as the driver recovers (contacts/rapierWorld.ts). Runs last in update(), after every pose is set.
   */
  /**
   * C-098: before the traffic moves, a shoved dray or car takes the push into its own line: along the circuit as progress,
   * across it as lane. So a rival that is held up stays where it is, its lane-keeping brings it back, and the race order
   * follows the car you see. Only what the lane cannot hold (it ends at the kerb) is left as an offset.
   */
  const settleShove = (
    actor: { progress: number; curLaneOffset: number; curSpeedMps: number; totalDist?: number; x: number; z: number; yaw: number },
    s: Shove
  ): void => {
    actor.curSpeedMps = takeLostSpeed(s, actor.yaw, actor.curSpeedMps);
    if (!s.x && !s.z) return;
    const frame = sampleCircuitLoop(actor.progress, actor.curLaneOffset);
    const along = s.x * frame.fx + s.z * frame.fz;
    actor.progress = (actor.progress + along + TOTAL_CIRCUIT_LEN) % TOTAL_CIRCUIT_LEN;
    // C-065: not into the memorial either; what the lane cannot hold stays an offset.
    actor.curLaneOffset = laneBesideIsland(
      actor.progress,
      THREE.MathUtils.clamp(actor.curLaneOffset + s.x * frame.nx + s.z * frame.nz, -5.6, 5.6),
      1
    );
    if (actor.totalDist !== undefined) actor.totalDist += along;
    const now = sampleCircuitLoop(actor.progress, actor.curLaneOffset);
    s.x += frame.x - now.x;
    s.z += frame.z - now.z;
    actor.x = now.x;
    actor.z = now.z;
  };
  /** A shaken driver gathers speed as a 1914 car can, not at once. */
  const afterBlow = (s: Shove | undefined, before: number, wanted: number, dt: number): number =>
    s && s.shakenSec > 0 ? Math.min(wanted, before + SHAKEN_ACCEL_MPS2 * dt) : wanted;
  const applyShove = (b: (typeof boxedObstacles)[number], s: Shove): void => {
    const at = b.root.position;
    // Moved since we last drew it: the traffic has put it back on its line. A parked car is never moved, so its line stays.
    if (at.x !== b.shown.x || at.z !== b.shown.z) Object.assign(b.line, { x: at.x, y: at.y, z: at.z, yaw: b.root.rotation.y });
    const x = b.line.x + s.x;
    const z = b.line.z + s.z;
    const lift = s.x || s.z ? getRenderedGroundHeight(x, z) - getRenderedGroundHeight(b.line.x, b.line.z) : 0;
    at.set(x, b.line.y + lift, z);
    b.root.rotation.y = b.line.yaw + s.yaw;
    b.shown.x = b.obs.x = x;
    b.shown.z = b.obs.z = z;
  };
  const streetCats: StreetCat[] = [];
  const streetGeese: StreetGoose[] = [];
  const beatConstables: BeatConstable[] = [];
  let latestDogBarkIntensity = 0;
  let latestDogX = 0;
  let latestDogZ = 0;
  let latestChasingDogCount = 0;
  let latestSheepPanicIntensity = 0;
  let latestSheepX = 18;
  let latestSheepZ = 100;
  let latestHorseStartle = 0;

  // ---------------------------------------------------------------------------
  // Articulated Edwardian Citizen Wrapper
  // ---------------------------------------------------------------------------
  type CitizenStyle = Extract<
    HumanPreset,
    'gentleman' | 'lady' | 'worker' | 'constable' | 'newsboy' | 'farmer' | 'schoolboy' | 'mechanic' | 'captain'
  >;

  // C-123: every standing figure (people, animals) keeps out of the car's body, see applyCarKeepOut().
  // `actor` is the sim record whose x/z follow the figure, when it has one.
  const standingFigures: { group: THREE.Object3D; radius: number; actor?: { x: number; z: number } }[] = [];
  const figureByGroup = new Map<THREE.Object3D, (typeof standingFigures)[number]>();
  const registerFigure = (g: THREE.Object3D, radius: number, actor?: { x: number; z: number }) => {
    const known = figureByGroup.get(g);
    if (known) {
      if (actor) known.actor = actor;
      return;
    }
    const entry = { group: g, radius, actor };
    standingFigures.push(entry);
    figureByGroup.set(g, entry);
  };
  const createPedestrian = (style: CitizenStyle, variantIdx: number): ArticulatedHumanRig => {
    const rig = charPool.buildHuman(style, variantIdx);
    registerFigure(rig.group, 0.34);
    return rig;
  };

  // ---------------------------------------------------------------------------
  // Articulated Parked / Moving Dray
  // ---------------------------------------------------------------------------
  const createParkedDray = (coatHex: number, cargo: 'grain' | 'milk' | 'bread' = 'grain') => {
    const root = new THREE.Group();
    const horseRig = charPool.buildHorse(coatHex, true);
    horseRig.group.position.set(0, 0, 1.72);
    root.add(horseRig.group);

    const shaftGeo = track(new THREE.BoxGeometry(0.06, 0.06, 2.0));
    [-0.39, 0.39].forEach((sx) => {
      const shaft = new THREE.Mesh(shaftGeo, timberCartMat);
      shaft.position.set(sx, 0.96, 1.1);
      root.add(shaft);
    });

    const bed = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.48, 2.45)), timberCartMat);
    bed.position.set(0, 0.94, -0.88);
    bed.castShadow = true;
    const driverBench = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.14, 0.38)), timberCartMat);
    driverBench.position.set(0, 1.24, 0.12);
    driverBench.castShadow = true;
    const footboard = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.06, 0.28)), timberCartMat);
    footboard.position.set(0, 0.92, 0.48);
    root.add(bed, driverBench, footboard);

    if (cargo === 'milk') {
      const churnMat = track(new THREE.MeshStandardMaterial({ color: 0xc5ccd1, roughness: 0.32, metalness: 0.62 }));
      const churnGeo = track(new THREE.CylinderGeometry(0.2, 0.22, 0.58, 10));
      const lidGeo = track(new THREE.CylinderGeometry(0.1, 0.16, 0.1, 8));
      const spots: [number, number][] = [[-0.38, -0.4], [0.38, -0.4], [-0.38, -1.25], [0.38, -1.25], [0, -0.82]];
      spots.forEach(([sx, sz]) => {
        const churn = new THREE.Mesh(churnGeo, churnMat);
        churn.position.set(sx, 1.48, sz);
        churn.castShadow = true;
        const lid = new THREE.Mesh(lidGeo, churnMat);
        lid.position.set(sx, 1.82, sz);
        root.add(churn, lid);
      });
    } else if (cargo === 'bread') {
      const crateMat = track(new THREE.MeshStandardMaterial({ color: 0x8a6840, roughness: 0.86 }));
      const loafMat = track(new THREE.MeshStandardMaterial({ color: 0xc4a36a, roughness: 0.9 }));
      for (let s = 0; s < 4; s++) {
        const crate = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.28, 0.48)), crateMat);
        crate.position.set(s % 2 === 0 ? -0.34 : 0.34, 1.32, s < 2 ? -0.5 : -1.25);
        crate.castShadow = true;
        root.add(crate);
        for (let loaf = 0; loaf < 2; loaf++) {
          const roll = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 8, 6)), loafMat);
          roll.scale.set(1.3, 0.7, 0.9);
          roll.position.set((s % 2 === 0 ? -0.34 : 0.34) + (loaf === 0 ? -0.12 : 0.12), 1.52, s < 2 ? -0.5 : -1.25);
          root.add(roll);
        }
      }
    } else {
      for (let s = 0; s < 5; s++) {
        const sack = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.36, 0.85)), burlapMat);
        sack.position.set(s % 2 === 0 ? -0.34 : 0.34, s === 4 ? 1.62 : 1.32, s < 2 ? -0.45 : s < 4 ? -1.32 : -0.9);
        sack.rotation.y = (s - 1.5) * 0.09;
        sack.castShadow = true;
        root.add(sack);
      }
    }

    const rimGeo = track(new THREE.TorusGeometry(0.56, 0.05, 8, 22));
    rimGeo.rotateY(Math.PI / 2);
    const spokeGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 1.08, 6));
    const cartWheels: THREE.Group[] = [];

    [-0.88, 0.88].forEach((wx) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.61, -0.88);
      wGroup.add(new THREE.Mesh(rimGeo, ironWheelMat));
      for (let sp = 0; sp < 6; sp++) {
        const spoke = new THREE.Mesh(spokeGeo, timberCartMat);
        spoke.rotation.x = (sp * Math.PI) / 6;
        wGroup.add(spoke);
      }
      root.add(wGroup);
      cartWheels.push(wGroup);
    });

    return {
      root,
      headPivot: horseRig.headPivot,
      tailPivot: horseRig.tailPivot,
      legPivots: horseRig.legPivots,
      kneePivots: horseRig.kneePivots,
      cartWheels,
    };
  };

  // ---------------------------------------------------------------------------
  // High-Definition 1910s Vintage Automobile Builder (Moving & Parked)
  // ---------------------------------------------------------------------------
  const createVintageCar = (bodyColorHex: number, withDriver: boolean) => {
    const cGroup = new THREE.Group();
    const paintMat = track(
      new THREE.MeshStandardMaterial({
        color: bodyColorHex,
        roughness: 0.28,
        metalness: 0.22,
      })
    );

    // Steel ladder chassis + running boards
    const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.14, 3.15)), ironWheelMat);
    chassis.position.set(0, 0.44, 0);
    cGroup.add(chassis);

    [-0.74, 0.74].forEach((rx) => {
      const board = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.05, 1.55)), timberCartMat);
      board.position.set(rx, 0.36, -0.05);
      cGroup.add(board);
    });

    // Louvred Engine Bonnet & Brass Honeycomb Radiator Grille
    const bonnet = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.56, 1.02)), paintMat);
    bonnet.position.set(0, 0.78, 0.88);
    bonnet.castShadow = true;
    const radShell = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.62, 0.14)), brassMat);
    radShell.position.set(0, 0.79, 1.42);
    const radCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.50, 0.16)), ironWheelMat);
    radCore.position.set(0, 0.79, 1.43);
    const radCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 8)), brassMat);
    radCap.position.set(0, 1.14, 1.42);
    cGroup.add(bonnet, radShell, radCore, radCap);

    // Open Touring Coachwork: a hollow tub (floor, sides, back, scuttle) so both seats show from outside,
    // with the folding top furled behind the rear seat. 13 Dec playtest: the old tub was one solid box that
    // swallowed the seats and read as an enclosed car; a 1914 touring car is open, with no side windows.
    const tubFloor = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.06, 1.5)), paintMat);
    tubFloor.position.set(0, 0.52, -0.45);
    const tubSideGeo = track(new THREE.BoxGeometry(0.06, 0.62, 1.55));
    const tubSideL = new THREE.Mesh(tubSideGeo, paintMat);
    tubSideL.position.set(-0.65, 0.80, -0.45);
    tubSideL.castShadow = true;
    const tubSideR = new THREE.Mesh(tubSideGeo, paintMat);
    tubSideR.position.set(0.65, 0.80, -0.45);
    tubSideR.castShadow = true;
    const tubBack = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.62, 0.06)), paintMat);
    tubBack.position.set(0, 0.80, -1.2);
    tubBack.castShadow = true;
    const scuttle = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.62, 0.1)), paintMat);
    scuttle.position.set(0, 0.80, 0.28);
    const sideCapGeo = track(new THREE.BoxGeometry(0.1, 0.04, 1.55));
    const capL = new THREE.Mesh(sideCapGeo, leatherSeatMat);
    capL.position.set(-0.65, 1.12, -0.45);
    const capR = new THREE.Mesh(sideCapGeo, leatherSeatMat);
    capR.position.set(0.65, 1.12, -0.45);
    const frontSeat = new THREE.Mesh(track(new THREE.BoxGeometry(1.20, 0.22, 0.50)), leatherSeatMat);
    frontSeat.position.set(0, 0.82, -0.15);
    const frontSeatBack = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.42, 0.12)), leatherSeatMat);
    frontSeatBack.position.set(0, 1.08, -0.43);
    frontSeatBack.rotation.x = -0.12;
    const rearSeat = new THREE.Mesh(track(new THREE.BoxGeometry(1.20, 0.22, 0.5)), leatherSeatMat);
    rearSeat.position.set(0, 0.82, -0.86);
    const seatBack = new THREE.Mesh(track(new THREE.BoxGeometry(1.22, 0.46, 0.14)), leatherSeatMat);
    seatBack.position.set(0, 1.1, -1.12);
    seatBack.rotation.x = -0.12;
    const hoodMat = track(new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.9 }));
    const furledHood = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 1.3, 10)), hoodMat);
    furledHood.rotation.z = Math.PI / 2;
    furledHood.position.set(0, 1.22, -1.28);
    cGroup.add(tubFloor, tubSideL, tubSideR, tubBack, scuttle, capL, capR, frontSeat, frontSeatBack, rearSeat, seatBack, furledHood);

    // Brass-framed Glass Windscreen
    const wsFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.05, 0.05)), brassMat);
    wsFrame.position.set(0, 1.48, 0.28);
    const wsGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.14, 0.42, 0.02)), glassMat);
    wsGlass.position.set(0, 1.28, 0.28);
    cGroup.add(wsFrame, wsGlass);

    // Swept Steel Mudguards (4 corners)
    const fenderGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9));
    fenderGeo.rotateZ(Math.PI / 2);
    [
      [0.73, 0.48, 1.18],
      [-0.73, 0.48, 1.18],
      [0.73, 0.48, -1.12],
      [-0.73, 0.48, -1.12],
    ].forEach(([fx, fy, fz]) => {
      const fender = new THREE.Mesh(fenderGeo, ironWheelMat);
      fender.position.set(fx, fy, fz);
      cGroup.add(fender);
    });

    // Brass Headlamps with glowing lenses
    const headlightBulbs: THREE.Mesh[] = [];
    const lensMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfff3c8,
        emissive: 0xffd578,
        emissiveIntensity: 0.3,
        roughness: 0.2,
      })
    );
    [-0.44, 0.44].forEach((hx) => {
      const lampBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 10)), brassMat);
      lampBody.rotation.x = Math.PI / 2;
      lampBody.position.set(hx, 0.84, 1.50);
      const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.095, 10)), lensMat);
      lens.position.set(hx, 0.84, 1.585);
      cGroup.add(lampBody, lens);
      headlightBulbs.push(lens);
    });

    // Spare Tyre mounted on side
    const spareTyre = new THREE.Mesh(track(new THREE.TorusGeometry(0.32, 0.075, 8, 16)), rubberTyreMat);
    spareTyre.rotation.y = Math.PI / 2;
    spareTyre.position.set(0.76, 0.82, -0.35);
    cGroup.add(spareTyre);

    // 4 Artillery Spoked Wheels
    const wheels: THREE.Object3D[] = [];
    const tyreGeo = track(new THREE.TorusGeometry(0.34, 0.075, 8, 18));
    tyreGeo.rotateY(Math.PI / 2);
    const woodRimGeo = track(new THREE.TorusGeometry(0.27, 0.032, 6, 16));
    woodRimGeo.rotateY(Math.PI / 2);
    const carSpokeGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 6));

    [
      [0.72, 1.18],
      [-0.72, 1.18],
      [0.72, -1.12],
      [-0.72, -1.12],
    ].forEach(([wx, wz]) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.415, wz);
      wGroup.add(new THREE.Mesh(tyreGeo, rubberTyreMat));
      wGroup.add(new THREE.Mesh(woodRimGeo, timberCartMat));
      for (let sp = 0; sp < 6; sp++) {
        const spoke = new THREE.Mesh(carSpokeGeo, timberCartMat);
        spoke.rotation.x = (sp * Math.PI) / 6;
        wGroup.add(spoke);
      }
      cGroup.add(wGroup);
      wheels.push(wGroup);
    });

    // Articulated Driver inside cockpit
    if (withDriver) {
      const driverRig = charPool.buildHuman('gentleman', 2, { seated: true });
      driverRig.group.scale.setScalar(0.86);
      driverRig.group.position.set(-0.24, 0.85, -0.18);
      driverRig.leftArm.rotation.x = -0.68;
      driverRig.rightArm.rotation.x = -0.68;
      driverRig.leftElbow.rotation.x = -0.52;
      driverRig.rightElbow.rotation.x = -0.52;
      const goggles = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.04, 0.05)), brassMat);
      goggles.position.set(0, 0.065, 0.095);
      driverRig.headPivot.add(goggles);
      const steerCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 6)), brassMat);
      steerCol.position.set(-0.24, 1.04, 0.1);
      steerCol.rotation.x = -0.75;
      cGroup.add(driverRig.group, steerCol);
    }

    return { cGroup, wheels, headlightBulbs };
  };

  // ---------------------------------------------------------------------------
  // 1. Natural 1914 Side-Street Blockades (Carts, Sawhorses, Barrels & Crowds)
  // ---------------------------------------------------------------------------
  const sawhorseRailGeo = track(new THREE.BoxGeometry(4.4, 0.24, 0.12));
  const sawhorseLegGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 1.05, 6));
  const barrelGeo = track(new THREE.CylinderGeometry(0.36, 0.38, 0.92, 10));
  const barrelWingHoopGeo = track(new THREE.CylinderGeometry(0.382, 0.382, 0.055, 10));
  const crateGeo = track(new THREE.BoxGeometry(1.05, 0.88, 1.05));
  const citizenStyles: CitizenStyle[] = ['gentleman', 'lady', 'worker', 'constable', 'newsboy'];


  const computeDrayGrounding = (x: number, z: number, yaw: number, horseZ = 1.72) => {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const hC = getRenderedGroundHeight(x, z);
    const hFront = getRenderedGroundHeight(x + horseZ * sinY, z + horseZ * cosY);
    const rearLX = -0.88 * cosY - 0.88 * sinY;
    const rearLZ = 0.88 * sinY - 0.88 * cosY;
    const rearRX = 0.88 * cosY - 0.88 * sinY;
    const rearRZ = -0.88 * sinY - 0.88 * cosY;
    const hRearL = getRenderedGroundHeight(x + rearLX, z + rearLZ);
    const hRearR = getRenderedGroundHeight(x + rearRX, z + rearRZ);
    const rearAvg = (hRearL + hRearR) * 0.5;
    const rotX = THREE.MathUtils.clamp(-Math.atan2(hFront - rearAvg, horseZ + 0.88), -0.18, 0.18);
    const cosPitch = Math.cos(rotX);
    const sinPitch = Math.sin(rotX);
    const rotZ = THREE.MathUtils.clamp(
      Math.atan2((hRearR - hRearL) / Math.max(0.5, cosPitch), 1.76),
      -0.14,
      0.14
    );
    const sinRoll = Math.sin(rotZ);
    const contactOffsetY = (lx: number, lz: number) => lx * sinRoll * cosPitch - lz * sinPitch;
    const y = (
      (hFront - contactOffsetY(0, horseZ)) +
      (hRearL - contactOffsetY(-0.88, -0.88)) +
      (hRearR - contactOffsetY(0.88, -0.88))
    ) / 3;
    return { y, rotX, rotZ, hC, hFront, hRearL, hRearR };
  };

  const computeCarGrounding = (x: number, z: number, yaw: number) => {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const hC = getRenderedGroundHeight(x, z);
    const fLX = -0.72 * cosY + 1.18 * sinY;
    const fLZ = 0.72 * sinY + 1.18 * cosY;
    const fRX = 0.72 * cosY + 1.18 * sinY;
    const fRZ = -0.72 * sinY + 1.18 * cosY;
    const rLX = -0.72 * cosY - 1.12 * sinY;
    const rLZ = 0.72 * sinY - 1.12 * cosY;
    const rRX = 0.72 * cosY - 1.12 * sinY;
    const rRZ = -0.72 * sinY - 1.12 * cosY;
    const hFL = getRenderedGroundHeight(x + fLX, z + fLZ);
    const hFR = getRenderedGroundHeight(x + fRX, z + fRZ);
    const hRL = getRenderedGroundHeight(x + rLX, z + rLZ);
    const hRR = getRenderedGroundHeight(x + rRX, z + rRZ);
    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    const leftAvg = (hFL + hRL) * 0.5;
    const rightAvg = (hFR + hRR) * 0.5;
    const rotX = THREE.MathUtils.clamp(-Math.atan2(frontAvg - rearAvg, 2.3), -0.24, 0.24);
    const cosPitch = Math.cos(rotX);
    const sinPitch = Math.sin(rotX);
    const rotZ = THREE.MathUtils.clamp(
      Math.atan2((rightAvg - leftAvg) / Math.max(0.5, cosPitch), 1.44),
      -0.14,
      0.14
    );
    const sinRoll = Math.sin(rotZ);
    const yAt = (lx: number, lz: number, h: number) => h - (lx * sinRoll * cosPitch - lz * sinPitch);
    const y = (
      yAt(-0.72, 1.18, hFL) +
      yAt(0.72, 1.18, hFR) +
      yAt(-0.72, -1.12, hRL) +
      yAt(0.72, -1.12, hRR)
    ) * 0.25;
    return { y, rotX, rotZ, hC, frontAvg, rearAvg };
  };

  const blockadeControls: {
    blk: (typeof SIDE_STREET_BLOCKADES)[number];
    baseH: number;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    leftWingClosedY: number;
    leftWingOpenY: number;
    rightWingClosedY: number;
    rightWingOpenY: number;
    drayRoot?: THREE.Group;
    drayClosed?: { x: number; y: number; z: number; yaw: number; rotX: number; rotZ: number; horseWX: number; horseWZ: number };
    drayOpen?: { x: number; y: number; z: number; yaw: number; rotX: number; rotZ: number; horseWX: number; horseWZ: number };
    horseEntry?: IdleAnimal;
    specOffsets: {
      sp: IdleSpectator;
      closedX: number;
      openX: number;
      closedZ: number;
      openZ: number;
      closedY: number;
      openY: number;
      closedWX: number;
      closedWZ: number;
      openWX: number;
      openWZ: number;
    }[];
  }[] = [];

  SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
    const bGroup = new THREE.Group();
    const baseH = getRenderedGroundHeight(blk.x, blk.z);
    bGroup.position.set(blk.x, baseH, blk.z);
    bGroup.rotation.y = blk.yaw;

    const wingLocalY = (centerLocalX: number) => {
      let maxH = baseH;
      const samples = [-1.7, 0, 1.7];
      for (let i = 0; i < samples.length; i++) {
        const w = blockadeLocalToWorld(blk, centerLocalX + samples[i], 0);
        maxH = Math.max(maxH, getRenderedGroundHeight(w.x, w.z));
      }
      return maxH - baseH;
    };
    const leftWingClosedY = wingLocalY(-3.1);
    const leftWingOpenY = wingLocalY(-5.85);
    const rightWingClosedY = wingLocalY(3.1);
    const rightWingOpenY = wingLocalY(5.85);

    const leftWing = new THREE.Group();
    const rightWing = new THREE.Group();
    [-3.1, 3.1].forEach((sx, si) => {
      const wing = si === 0 ? leftWing : rightWing;
      wing.position.set(sx, si === 0 ? leftWingClosedY : rightWingClosedY, 0);
      const rail = new THREE.Mesh(sawhorseRailGeo, si % 2 === 0 ? barrierRedMat : barrierWhiteMat);
      rail.position.set(0, 0.82, 0);
      rail.castShadow = true;
      wing.add(rail);

      [-1.7, 1.7].forEach((lx) => {
        const leg = new THREE.Mesh(sawhorseLegGeo, timberCartMat);
        leg.position.set(lx, 0.48, 0);
        wing.add(leg);
      });
    });

    const barrel = new THREE.Mesh(barrelGeo, texturedCaskMat);
    barrel.name = 'blockade-wing-barrel';
    barrel.position.set(-1.5, 0.46, 0.6);
    barrel.castShadow = true;
    const barrelHoopLow = new THREE.Mesh(barrelWingHoopGeo, ironWheelMat);
    barrelHoopLow.position.y = -0.22;
    const barrelHoopHigh = new THREE.Mesh(barrelWingHoopGeo, ironWheelMat);
    barrelHoopHigh.position.y = 0.22;
    barrel.add(barrelHoopLow, barrelHoopHigh);
    leftWing.add(barrel);

    const crate = new THREE.Mesh(crateGeo, texturedCrateMat);
    crate.name = 'blockade-wing-crate';
    crate.position.set(1.4, 0.44, 0.5);
    crate.castShadow = true;
    rightWing.add(crate);

    bGroup.add(leftWing, rightWing);

    let drayRoot: THREE.Group | undefined;
    let drayClosed:
      | { x: number; y: number; z: number; yaw: number; rotX: number; rotZ: number; horseWX: number; horseWZ: number }
      | undefined;
    let drayOpen:
      | { x: number; y: number; z: number; yaw: number; rotX: number; rotZ: number; horseWX: number; horseWZ: number }
      | undefined;
    let horseEntry: IdleAnimal | undefined;

    if (blk.hasCart) {
      const horseHex = idx % 3 === 0 ? bayHorseHex : idx % 3 === 1 ? chestnutHorseHex : dappleGreyHex;
      const dray = createParkedDray(horseHex);
      const localX = idx % 2 === 0 ? -0.4 : 0.4;
      const localZ = -1.6;
      const localYaw = Math.PI * 0.44 * (idx % 2 === 0 ? 1 : -1);
      const closedWorld = blockadeLocalToWorld(blk, localX, localZ);
      const closedWorldYaw = blk.yaw + localYaw;
      const closedPose = computeDrayGrounding(closedWorld.x, closedWorld.z, closedWorldYaw);
      const drayY = closedPose.y - baseH;
      dray.root.rotation.order = 'YXZ';
      dray.root.position.set(localX, drayY, localZ);
      dray.root.rotation.y = localYaw;
      dray.root.rotation.x = closedPose.rotX;
      dray.root.rotation.z = closedPose.rotZ;
      bGroup.add(dray.root);

      // Pre-Race pose shared with the Pre-Race collider (terrain.ts, C-102)
      const { localX: openLocalX, localZ: openLocalZ, localYaw: openLocalYaw } = blockadeOpenDrayPose(blk, idx);
      const openWorld = blockadeLocalToWorld(blk, openLocalX, openLocalZ);
      const openWorldYaw = blk.yaw + openLocalYaw;
      const openPose = computeDrayGrounding(openWorld.x, openWorld.z, openWorldYaw);
      const openY = openPose.y - baseH;
      drayRoot = dray.root;
      drayClosed = {
        x: localX,
        y: drayY,
        z: localZ,
        yaw: localYaw,
        rotX: closedPose.rotX,
        rotZ: closedPose.rotZ,
        horseWX: closedWorld.x + Math.sin(closedWorldYaw) * 1.72,
        horseWZ: closedWorld.z + Math.cos(closedWorldYaw) * 1.72,
      };
      drayOpen = {
        x: openLocalX,
        y: openY,
        z: openLocalZ,
        yaw: openLocalYaw,
        rotX: openPose.rotX,
        rotZ: openPose.rotZ,
        horseWX: openWorld.x + Math.sin(openWorldYaw) * 1.72,
        horseWZ: openWorld.z + Math.cos(openWorldYaw) * 1.72,
      };

      horseEntry = {
        kind: 'horse',
        x: drayClosed.horseWX,
        z: drayClosed.horseWZ,
        yawGroup: dray.root,
        head: dray.headPivot,
        tail: dray.tailPivot,
        startleTimer: 0,
        phase: idx * 1.4,
      };
      idleAnimals.push(horseEntry);
    }

    // Dense cheering & conversing crowd behind every blockade (pulls onto kerbs in Pre-Race)
    const specOffsets: {
      sp: IdleSpectator;
      closedX: number;
      openX: number;
      closedZ: number;
      openZ: number;
      closedY: number;
      openY: number;
      closedWX: number;
      closedWZ: number;
      openWX: number;
      openWZ: number;
    }[] = [];
    const totalSpecs = blk.spectatorCount + 3;
    for (let s = 0; s < totalSpecs; s++) {
      const style = s === 0 && idx % 3 === 0 ? 'constable' : citizenStyles[(idx + s) % citizenStyles.length];
      const ped = createPedestrian(style, idx * 3 + s);
      const px = -4.3 + (s / Math.max(1, totalSpecs - 1)) * 8.6;
      const pz = s % 2 === 0 ? -0.65 : -1.25;
      const sideSign = px < 0 ? -1 : 1;
      const openX = sideSign * (5.25 + (s % 3) * 0.65);
      const openZ = s % 2 === 0 ? -0.4 : 0.85;
      const closedW = blockadeLocalToWorld(blk, px, pz);
      const openW = blockadeLocalToWorld(blk, openX, openZ);
      const closedY = getRenderedGroundHeight(closedW.x, closedW.z) - baseH;
      const openY = getRenderedGroundHeight(openW.x, openW.z) - baseH;
      ped.group.position.set(px, closedY, pz);
      addFootDisc(ped.group);
      if (s % 3 === 1) {
        ped.group.rotation.y = 0.45; // conversing slightly sideways with neighbor
      }
      bGroup.add(ped.group);
      const specObj: IdleSpectator = {
        group: ped.group,
        head: ped.headPivot,
        arms: [ped.leftArm, ped.rightArm],
        elbows: [ped.leftElbow, ped.rightElbow],
        phase: idx * 1.1 + s * 0.85,
        mode: s % 3 === 0 ? 'cheering' : s % 3 === 1 ? 'discussing' : 'watching',
        baseX: px,
        baseZ: pz,
        x: closedW.x,
        z: closedW.z,
        knockX: 0,
        knockZ: 0,
        knockVx: 0,
        knockVz: 0,
        stumbleTimer: 0,
        collidable: false,
      };
      spectators.push(specObj);
      specOffsets.push({
        sp: specObj,
        closedX: px,
        openX,
        closedZ: pz,
        openZ,
        closedY,
        openY,
        closedWX: closedW.x,
        closedWZ: closedW.z,
        openWX: openW.x,
        openWZ: openW.z,
      });
    }

    blockadeControls.push({
      blk,
      baseH,
      leftWing,
      rightWing,
      leftWingClosedY,
      leftWingOpenY,
      rightWingClosedY,
      rightWingOpenY,
      drayRoot,
      drayClosed,
      drayOpen,
      horseEntry,
      specOffsets,
    });

    const prettyLabel = blk.id
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    crowdClusters.push({ x: blk.x, z: blk.z, density: totalSpecs, label: `${prettyLabel} Barrier` });
    group.add(bGroup);
  });

  let currentTrialMode: TrialMode = 'pre-race';
  let syncRaceActorVisibility: ((mode: TrialMode) => void) | null = null;
  const applyTrialModeToBlockades = (mode: TrialMode) => {
    currentTrialMode = mode;
    const isPre = mode === 'pre-race';
    for (let i = 0; i < blockadeControls.length; i++) {
      const bc = blockadeControls[i];
      // Race blockade wings (sawhorse, barrel, crate) only appear when streets are closed for Race (U-044)
      bc.leftWing.visible = !isPre;
      bc.rightWing.visible = !isPre;
      bc.leftWing.position.set(isPre ? -5.85 : -3.1, isPre ? bc.leftWingOpenY : bc.leftWingClosedY, 0);
      bc.rightWing.position.set(isPre ? 5.85 : 3.1, isPre ? bc.rightWingOpenY : bc.rightWingClosedY, 0);
      if (bc.drayRoot && bc.drayClosed && bc.drayOpen) {
        const pose = isPre ? bc.drayOpen : bc.drayClosed;
        bc.drayRoot.position.set(pose.x, pose.y, pose.z);
        bc.drayRoot.rotation.y = pose.yaw;
        bc.drayRoot.rotation.x = pose.rotX;
        bc.drayRoot.rotation.z = pose.rotZ;
        if (bc.horseEntry) {
          bc.horseEntry.x = pose.horseWX;
          bc.horseEntry.z = pose.horseWZ;
        }
      }
      for (let s = 0; s < bc.specOffsets.length; s++) {
        const so = bc.specOffsets[s];
        const nx = isPre ? so.openX : so.closedX;
        const nz = isPre ? so.openZ : so.closedZ;
        so.sp.baseX = nx;
        so.sp.baseZ = nz;
        so.sp.x = isPre ? so.openWX : so.closedWX;
        so.sp.z = isPre ? so.openWZ : so.closedWZ;
        so.sp.group.position.set(nx, isPre ? so.openY : so.closedY, nz);
      }
    }
    syncRaceActorVisibility?.(mode);
  };
  applyTrialModeToBlockades('pre-race');

  tagKind(group, 'side-street blockades');

  // ---------------------------------------------------------------------------
  // 2. Bustling Sidewalk Spectator & Conversation Clusters Around the Circuit
  // ---------------------------------------------------------------------------
  const conversationClusters: {
    cx: number;
    cz: number;
    label: string;
    members: { dx: number; dz: number; yaw: number; style: CitizenStyle; mode: IdleSpectator['mode'] }[];
  }[] = [
    // Start / Finish Grandstand Crowd near Criterion Hotel & Harbour St West
    {
      cx: -54,
      cz: 9.2,
      label: 'Criterion Hotel',
      members: [
        { dx: -4.2, dz: 0, yaw: Math.PI, style: 'constable', mode: 'watching' },
        { dx: -2.8, dz: 0.3, yaw: Math.PI + 0.3, style: 'gentleman', mode: 'cheering' },
        { dx: -2.0, dz: 0.1, yaw: Math.PI - 0.3, style: 'lady', mode: 'discussing' },
        { dx: -0.9, dz: 0.4, yaw: Math.PI, style: 'newsboy', mode: 'cheering' },
        { dx: 0.2, dz: 0.2, yaw: Math.PI + 0.4, style: 'gentleman', mode: 'discussing' },
        { dx: 1.0, dz: 0.1, yaw: Math.PI - 0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 2.2, dz: 0.3, yaw: Math.PI, style: 'lady', mode: 'cheering' },
        { dx: 3.1, dz: 0.2, yaw: Math.PI, style: 'worker', mode: 'cheering' },
        { dx: 4.3, dz: 0.4, yaw: Math.PI - 0.2, style: 'lady', mode: 'watching' },
      ],
    },
    // North Side opposite Start/Finish (Union Bank steps)
    {
      cx: -54,
      cz: -9.1,
      label: 'Union Bank Steps',
      members: [
        { dx: -3.2, dz: 0, yaw: 0, style: 'gentleman', mode: 'cheering' },
        { dx: -2.2, dz: -0.2, yaw: 0.5, style: 'lady', mode: 'discussing' },
        { dx: -1.4, dz: -0.3, yaw: -0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 0.0, dz: 0, yaw: 0, style: 'worker', mode: 'cheering' },
        { dx: 1.3, dz: -0.2, yaw: 0.4, style: 'lady', mode: 'discussing' },
        { dx: 2.2, dz: -0.1, yaw: -0.4, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // NZ Loan & Mercantile Arcade
    {
      cx: -2,
      cz: -9.1,
      label: 'Loan & Mercantile Arcade',
      members: [
        { dx: -2.2, dz: 0, yaw: 0.6, style: 'gentleman', mode: 'discussing' },
        { dx: -1.3, dz: -0.1, yaw: -0.6, style: 'gentleman', mode: 'discussing' },
        { dx: 0.4, dz: 0.1, yaw: 0, style: 'lady', mode: 'watching' },
        { dx: 1.5, dz: 0, yaw: 0, style: 'worker', mode: 'cheering' },
        { dx: 2.8, dz: -0.2, yaw: 0.3, style: 'lady', mode: 'discussing' },
        { dx: 3.6, dz: -0.1, yaw: -0.4, style: 'gentleman', mode: 'discussing' },
      ],
    },
    // Connell & Clowes & Timber Yard
    {
      cx: 24,
      cz: 9.2,
      label: 'Connell & Clowes Pavement',
      members: [
        { dx: -2.5, dz: 0, yaw: Math.PI + 0.4, style: 'worker', mode: 'discussing' },
        { dx: -1.6, dz: 0.2, yaw: Math.PI - 0.5, style: 'worker', mode: 'discussing' },
        { dx: 0.2, dz: 0.1, yaw: Math.PI, style: 'gentleman', mode: 'cheering' },
        { dx: 1.4, dz: 0.3, yaw: Math.PI, style: 'lady', mode: 'cheering' },
        { dx: 2.5, dz: 0.1, yaw: Math.PI, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Harbour Board Cobble Corner
    {
      cx: 76,
      cz: -9.1,
      label: 'Harbour Board Corner',
      members: [
        { dx: -2.4, dz: 0, yaw: 0, style: 'constable', mode: 'watching' },
        { dx: -1.0, dz: -0.2, yaw: 0.4, style: 'worker', mode: 'discussing' },
        { dx: -0.1, dz: -0.1, yaw: -0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 1.4, dz: 0.1, yaw: 0, style: 'lady', mode: 'cheering' },
        { dx: 2.4, dz: -0.2, yaw: 0, style: 'worker', mode: 'cheering' },
      ],
    },
    // Quay Esplanade Spectators watching climb
    {
      cx: 86.2,
      cz: 42,
      label: 'Quay Esplanade',
      members: [
        { dx: 0, dz: -2.2, yaw: Math.PI / 2, style: 'gentleman', mode: 'cheering' },
        { dx: -0.2, dz: -1.2, yaw: Math.PI / 2 + 0.4, style: 'lady', mode: 'discussing' },
        { dx: -0.1, dz: -0.3, yaw: Math.PI / 2 - 0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 0.1, dz: 1.4, yaw: Math.PI / 2, style: 'worker', mode: 'cheering' },
        { dx: 0, dz: 2.5, yaw: Math.PI / 2, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Wanbrow Ridge Coastal Viewpoint
    {
      cx: 12,
      cz: 109.2,
      label: 'Wanbrow Ridge',
      members: [
        { dx: -2.0, dz: 0, yaw: 0.5, style: 'lady', mode: 'discussing' },
        { dx: -1.1, dz: -0.1, yaw: -0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 0.6, dz: 0.1, yaw: 0, style: 'worker', mode: 'cheering' },
        { dx: 1.8, dz: 0, yaw: 0, style: 'lady', mode: 'cheering' },
      ],
    },
    // Severn St & Oamaru Courthouse Terrace
    {
      cx: -143.2,
      cz: 52,
      label: 'Oamaru Courthouse',
      members: [
        { dx: 0, dz: -2.5, yaw: -Math.PI / 2, style: 'gentleman', mode: 'cheering' },
        { dx: 0.2, dz: -1.4, yaw: -Math.PI / 2 + 0.4, style: 'gentleman', mode: 'discussing' },
        { dx: 0.1, dz: -0.5, yaw: -Math.PI / 2 - 0.5, style: 'lady', mode: 'discussing' },
        { dx: 0, dz: 1.1, yaw: -Math.PI / 2, style: 'constable', mode: 'watching' },
        { dx: 0.2, dz: 2.2, yaw: -Math.PI / 2, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Bank of New South Wales & Chief Post Office Corner (Thames & Itchen)
    {
      cx: -95.2,
      cz: -36,
      label: 'Bank of NSW Steps',
      members: [
        { dx: 0, dz: -2.8, yaw: -Math.PI / 2, style: 'lady', mode: 'cheering' },
        { dx: 0.2, dz: -1.6, yaw: -Math.PI / 2 + 0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 0.1, dz: -0.7, yaw: -Math.PI / 2 - 0.4, style: 'lady', mode: 'discussing' },
        { dx: 0, dz: 0.9, yaw: -Math.PI / 2, style: 'gentleman', mode: 'cheering' },
        { dx: 0.2, dz: 2.0, yaw: -Math.PI / 2, style: 'worker', mode: 'watching' },
        { dx: 0.1, dz: 3.1, yaw: -Math.PI / 2, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Oamaru Town Hall & Opera House Steps (Thames St)
    {
      cx: -112.8,
      cz: -14,
      label: 'Oamaru Town Hall & Opera House',
      members: [
        { dx: 0, dz: -2.6, yaw: Math.PI / 2, style: 'lady', mode: 'cheering' },
        { dx: -0.2, dz: -1.5, yaw: Math.PI / 2 + 0.4, style: 'gentleman', mode: 'discussing' },
        { dx: -0.1, dz: -0.6, yaw: Math.PI / 2 - 0.5, style: 'lady', mode: 'discussing' },
        { dx: 0, dz: 1.0, yaw: Math.PI / 2, style: 'gentleman', mode: 'cheering' },
        { dx: -0.1, dz: 2.1, yaw: Math.PI / 2, style: 'worker', mode: 'cheering' },
      ],
    },
    // Dalgety, Rattray & Co. Saturday Market Stall Shoppers (Harbour St South)
    {
      cx: -4,
      cz: 10.6,
      label: 'Harbour Market Verandah',
      members: [
        { dx: -3.4, dz: 0.2, yaw: 0.1, style: 'lady', mode: 'watching' },
        { dx: -2.2, dz: -0.1, yaw: Math.PI + 0.4, style: 'worker', mode: 'discussing' },
        { dx: -1.3, dz: 0.1, yaw: Math.PI - 0.5, style: 'lady', mode: 'discussing' },
        { dx: 0.4, dz: 0.3, yaw: 0.0, style: 'lady', mode: 'watching' },
        { dx: 1.8, dz: -0.2, yaw: Math.PI + 0.3, style: 'gentleman', mode: 'discussing' },
        { dx: 2.7, dz: 0.0, yaw: Math.PI - 0.4, style: 'lady', mode: 'discussing' },
        { dx: 4.1, dz: -0.1, yaw: Math.PI, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Private Hotel & Seed Store Arcade
    {
      cx: 66,
      cz: 10.5,
      label: 'Private Hotel Arcade',
      members: [
        { dx: -3.2, dz: 0.0, yaw: Math.PI + 0.5, style: 'gentleman', mode: 'discussing' },
        { dx: -2.3, dz: 0.2, yaw: Math.PI - 0.5, style: 'gentleman', mode: 'discussing' },
        { dx: -0.8, dz: 0.1, yaw: Math.PI, style: 'lady', mode: 'watching' },
        { dx: 0.8, dz: 0.2, yaw: Math.PI + 0.3, style: 'worker', mode: 'cheering' },
        { dx: 2.1, dz: -0.1, yaw: Math.PI - 0.3, style: 'lady', mode: 'discussing' },
        { dx: 3.1, dz: 0.1, yaw: Math.PI, style: 'constable', mode: 'watching' },
      ],
    },
    // Sumpter Wharf Cargo Hands & Bystanders
    {
      cx: 92,
      cz: -8.6,
      label: 'Sumpter Wharf Sheds',
      members: [
        { dx: -2.8, dz: 0.2, yaw: 0.4, style: 'worker', mode: 'discussing' },
        { dx: -1.9, dz: -0.1, yaw: -0.5, style: 'worker', mode: 'discussing' },
        { dx: -0.2, dz: 0.0, yaw: 0.0, style: 'worker', mode: 'watching' },
        { dx: 1.4, dz: 0.3, yaw: -0.2, style: 'gentleman', mode: 'cheering' },
        { dx: 2.7, dz: 0.1, yaw: 0.1, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Chief Post Office & Star & Garter Corner Crowd (Thames & Itchen)
    {
      cx: -112.8,
      cz: -38,
      label: 'Post Office Arcade',
      members: [
        { dx: 0.0, dz: -3.0, yaw: Math.PI / 2, style: 'gentleman', mode: 'watching' },
        { dx: -0.2, dz: -1.8, yaw: Math.PI / 2 + 0.4, style: 'lady', mode: 'discussing' },
        { dx: -0.1, dz: -0.9, yaw: Math.PI / 2 - 0.4, style: 'lady', mode: 'discussing' },
        { dx: 0.1, dz: 0.8, yaw: Math.PI / 2, style: 'newsboy', mode: 'cheering' },
        { dx: 0.0, dz: 2.1, yaw: Math.PI / 2, style: 'constable', mode: 'watching' },
      ],
    },
    // Queen's Hotel & National Bank Window Shoppers (Thames St East)
    {
      cx: -95.2,
      cz: 58,
      label: "Queen's Hotel Steps",
      members: [
        { dx: 0.1, dz: -2.4, yaw: -Math.PI / 2, style: 'lady', mode: 'watching' },
        { dx: -0.1, dz: -1.3, yaw: -Math.PI / 2 + 0.5, style: 'lady', mode: 'discussing' },
        { dx: 0.0, dz: -0.4, yaw: -Math.PI / 2 - 0.4, style: 'gentleman', mode: 'discussing' },
        { dx: 0.1, dz: 1.2, yaw: -Math.PI / 2, style: 'worker', mode: 'watching' },
        { dx: 0.0, dz: 2.3, yaw: -Math.PI / 2, style: 'gentleman', mode: 'cheering' },
      ],
    },
    // Connell & Clowes & A. H. Maude Footpath Market (Harbour St North)
    {
      cx: 36,
      cz: -10.5,
      label: 'Connell & Clowes Arcade',
      members: [
        { dx: -3.0, dz: 0.1, yaw: 0.4, style: 'worker', mode: 'discussing' },
        { dx: -2.1, dz: -0.2, yaw: -0.5, style: 'gentleman', mode: 'discussing' },
        { dx: -0.3, dz: 0.0, yaw: 0.0, style: 'lady', mode: 'watching' },
        { dx: 1.1, dz: -0.1, yaw: 0.3, style: 'lady', mode: 'cheering' },
        { dx: 2.4, dz: 0.0, yaw: -0.2, style: 'worker', mode: 'watching' },
      ],
    },
    // Tyne St & Neill Brothers Corner
    {
      cx: -14.5,
      cz: 56,
      label: 'Tyne St Wool Market',
      members: [
        { dx: 0.0, dz: -2.2, yaw: Math.PI / 2, style: 'worker', mode: 'discussing' },
        { dx: -0.2, dz: -1.3, yaw: Math.PI / 2 - 0.5, style: 'gentleman', mode: 'discussing' },
        { dx: 0.1, dz: 0.4, yaw: Math.PI / 2, style: 'lady', mode: 'watching' },
        { dx: 0.0, dz: 1.7, yaw: Math.PI / 2, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Cape Wanbrow Signal Station Viewpoint
    {
      cx: 42,
      cz: 187.5,
      label: 'Cape Wanbrow Signal Station',
      members: [
        { dx: -2.4, dz: 0.0, yaw: 0.3, style: 'lady', mode: 'watching' },
        { dx: -1.2, dz: 0.2, yaw: -0.4, style: 'gentleman', mode: 'discussing' },
        { dx: 0.6, dz: -0.1, yaw: 0.1, style: 'newsboy', mode: 'cheering' },
      ],
    },
    // Steam Flour Mill Spectators
    {
      cx: -95.2,
      cz: -124,
      label: 'Steam Flour Mill',
      members: [
        { dx: 0.1, dz: -2.2, yaw: -Math.PI / 2 + 0.3, style: 'worker', mode: 'discussing' },
        { dx: -0.1, dz: -1.1, yaw: -Math.PI / 2 - 0.4, style: 'worker', mode: 'discussing' },
        { dx: 0.0, dz: 1.4, yaw: -Math.PI / 2, style: 'gentleman', mode: 'watching' },
      ],
    },
  ];

  conversationClusters.forEach((cl, ci) => {
    cl.members.forEach((m, mi) => {
      const wx = cl.cx + m.dx;
      const wz = cl.cz + m.dz;
      const wy = getRenderedGroundHeight(wx, wz);
      const ped = createPedestrian(m.style, ci * 7 + mi);
      ped.group.position.set(wx, wy, wz);
      ped.group.rotation.y = m.yaw;
      addFootDisc(ped.group);
      group.add(ped.group);
      spectators.push({
        group: ped.group,
        head: ped.headPivot,
        arms: [ped.leftArm, ped.rightArm],
        elbows: [ped.leftElbow, ped.rightElbow],
        phase: ci * 1.4 + mi * 0.75,
        mode: m.mode,
        baseX: wx,
        baseZ: wz,
        x: wx,
        z: wz,
        knockX: 0,
        knockZ: 0,
        knockVx: 0,
        knockVz: 0,
        stumbleTimer: 0,
        collidable: true,
      });
    });
    crowdClusters.push({ x: cl.cx, z: cl.cz, density: cl.members.length, label: cl.label });
  });

  // Walking Pedestrians strolling along safe stone footpaths (bustling Saturday market traffic)
  const sidewalkWalkRoutes: {
    x1: number;
    z1: number;
    x2: number;
    z2: number;
    style: CitizenStyle;
    speed: number;
    gait?: 'unsteady';
  }[] = [
    { x1: -72, z1: -9.4, x2: -12, z2: -9.4, style: 'gentleman', speed: 1.35 },
    { x1: -64, z1: -10.4, x2: 18, z2: -10.4, style: 'lady', speed: 1.12 },
    { x1: -8, z1: 9.4, x2: 65, z2: 9.4, style: 'lady', speed: 1.15 },
    { x1: -78, z1: 10.3, x2: 24, z2: 10.3, style: 'gentleman', speed: 1.32 },
    { x1: 12, z1: -9.5, x2: 78, z2: -9.5, style: 'worker', speed: 1.4 },
    { x1: 28, z1: 10.4, x2: 78, z2: 10.4, style: 'newsboy', speed: 1.55 },
    { x1: -95.2, z1: -42.5, x2: -95.2, z2: -14, style: 'lady', speed: 1.2 },
    { x1: -95.2, z1: 18, x2: -95.2, z2: 94, style: 'gentleman', speed: 1.28 },
    { x1: -112.8, z1: -58, x2: -112.8, z2: -18, style: 'gentleman', speed: 1.3 },
    { x1: -112.8, z1: 18, x2: -112.8, z2: 96, style: 'lady', speed: 1.16 },
    { x1: -112.8, z1: -44, x2: -112.8, z2: 36, style: 'constable', speed: 1.08 },
    { x1: -143.2, z1: -48, x2: -143.2, z2: 96, style: 'worker', speed: 1.38 },
    { x1: -160.2, z1: -42, x2: -160.2, z2: 88, style: 'lady', speed: 1.14 },
    { x1: 86.2, z1: 14, x2: 86.2, z2: 98, style: 'gentleman', speed: 1.25 },
    { x1: 86.2, z1: -62, x2: 86.2, z2: -14, style: 'worker', speed: 1.44 },
    { x1: -82, z1: 109.2, x2: 74, z2: 109.2, style: 'lady', speed: 1.18 },
    { x1: -34, z1: 109.6, x2: 52, z2: 109.6, style: 'gentleman', speed: 1.34 },
    { x1: -88, z1: -76.0, x2: -33.5, z2: -76.0, style: 'worker', speed: 1.36 },
    { x1: -14, z1: 28, x2: -14, z2: 92, style: 'lady', speed: 1.22 },
    { x1: -15.5, z1: -9.8, x2: 46, z2: -9.8, style: 'newsboy', speed: 1.6 },
    { x1: -112.8, z1: -136, x2: -112.8, z2: -82, style: 'worker', speed: 1.32 },
    { x1: -10, z1: 187.5, x2: 76, z2: 187.5, style: 'gentleman', speed: 1.26 },
    // Brisk dry-town walkers along Harbour St South footpath (no licensed-pub loitering, H-010)
    { x1: -78, z1: 10.48, x2: -42, z2: 10.48, style: 'gentleman', speed: 1.24 },
    { x1: -66, z1: 10.02, x2: -46, z2: 10.02, style: 'worker', speed: 1.18 },
    { x1: -86, z1: 9.55, x2: -40, z2: 9.55, style: 'schoolboy', speed: 1.7 },
    { x1: 18, z1: 9.62, x2: 74, z2: 9.62, style: 'farmer', speed: 1.1 },
    { x1: -90, z1: -9.62, x2: -40, z2: -9.62, style: 'mechanic', speed: 1.24 },
    { x1: 46, z1: -10.15, x2: 76, z2: -10.15, style: 'lady', speed: 1.06 },
    { x1: 86.35, z1: 18, x2: 86.35, z2: 90, style: 'captain', speed: 1.02 },
    { x1: -143.45, z1: 14, x2: -143.45, z2: 78, style: 'schoolboy', speed: 1.55 },
    { x1: -95.55, z1: 22, x2: -95.55, z2: 88, style: 'mechanic', speed: 1.16 },
  ];

  sidewalkWalkRoutes.forEach((rt, wi) => {
    const ped = createPedestrian(rt.style, wi + 2);
    addFootDisc(ped.group);
    const initProg = (wi * 0.23) % 1;
    const initDir = wi % 2 === 0 ? 1 : -1;
    const initX = rt.x1 + (rt.x2 - rt.x1) * initProg;
    const initZ = rt.z1 + (rt.z2 - rt.z1) * initProg;
    ped.group.position.set(initX, getRenderedGroundHeight(initX, initZ), initZ);
    ped.group.rotation.y = Math.atan2((rt.x2 - rt.x1) * initDir, (rt.z2 - rt.z1) * initDir);
    group.add(ped.group);
    walkers.push({
      group: ped.group,
      leftLeg: ped.leftLeg,
      rightLeg: ped.rightLeg,
      leftKnee: ped.leftKnee,
      rightKnee: ped.rightKnee,
      leftArm: ped.leftArm,
      rightArm: ped.rightArm,
      leftElbow: ped.leftElbow,
      rightElbow: ped.rightElbow,
      x1: rt.x1,
      z1: rt.z1,
      x2: rt.x2,
      z2: rt.z2,
      speed: rt.speed,
      phase: wi * 1.8,
      progress: initProg,
      dir: initDir,
      evadeTimer: 0,
      gait: rt.gait,
      x: initX,
      z: initZ,
      latOffset: 0,
      knockX: 0,
      knockZ: 0,
      knockVx: 0,
      knockVz: 0,
      stumbleTimer: 0,
      chaseMode: 0,
    });
  });

  tagKind(group, 'people');

  // ---------------------------------------------------------------------------
  // 3. Articulated Animals: Farm Collies (Bark & Chase), Merino Sheep & Horses
  // ---------------------------------------------------------------------------
  const dogSpots: { x: number; z: number; yaw: number; canChase: boolean }[] = [
    { x: -46, z: 9.5, yaw: Math.PI, canChase: true }, // Criterion Hotel start/finish collie
    { x: 32, z: -9.2, yaw: 0.2, canChase: true }, // Connell & Clowes collie
    { x: -112.4, z: -10, yaw: Math.PI / 2, canChase: false }, // Oamaru Town Hall & Opera House footpath barker
    { x: -143.5, z: 56, yaw: Math.PI / 2, canChase: true }, // Oamaru Courthouse collie
    { x: 86.5, z: 46, yaw: -Math.PI / 2, canChase: false }, // Quay Esplanade barker
    { x: 10, z: 108.5, yaw: 0, canChase: true }, // Wanbrow Ridge sheepdog
  ];

  dogSpots.forEach((spot, idx) => {
    const dogRig = charPool.buildCollie(idx);
    const dy = getRenderedGroundHeight(spot.x, spot.z);
    dogRig.group.position.set(spot.x, dy, spot.z);
    dogRig.group.rotation.y = spot.yaw;
    group.add(dogRig.group);

    dogs.push({
      group: dogRig.group,
      head: dogRig.headPivot,
      tail: dogRig.tailPivot,
      legs: dogRig.legPivots,
      knees: dogRig.kneePivots,
      homeX: spot.x,
      homeZ: spot.z,
      homeYaw: spot.yaw,
      x: spot.x,
      z: spot.z,
      yaw: spot.yaw,
      speed: 0,
      canChase: spot.canChase,
      isChasing: false,
      barkLevel: 0,
      flankSign: idx % 2 === 0 ? 1 : -1,
      phase: idx * 2.1,
      vx: 0,
      vz: 0,
      hitTimer: 0,
    });
  });

  // North Otago Merino Sheep grazing in Wanbrow inner paddock & coastal grass verge
  const sheepSpecs: {
    x: number;
    z: number;
    yaw: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }[] = [
    // Inner Wanbrow Ridge green paddock (clear of Marine Villa & Tyne St)
    { x: 16, z: 98, yaw: 0.6, minX: -8, maxX: 34, minZ: 74, maxZ: 106 },
    { x: 20, z: 100, yaw: -0.9, minX: -8, maxX: 34, minZ: 74, maxZ: 106 },
    { x: 24, z: 96, yaw: 2.1, minX: -8, maxX: 34, minZ: 74, maxZ: 106 },
    { x: 13, z: 102, yaw: 1.4, minX: -8, maxX: 34, minZ: 74, maxZ: 106 },
    // Open coastal headland pasture south of Wanbrow Ridge road
    { x: 2, z: 129, yaw: -0.4, minX: -46, maxX: 55, minZ: 126.8, maxZ: 150 },
    { x: 7, z: 131, yaw: 0.9, minX: -46, maxX: 55, minZ: 126.8, maxZ: 150 },
    { x: 12, z: 128, yaw: 2.3, minX: -46, maxX: 55, minZ: 126.8, maxZ: 150 },
    // Cape Wanbrow Summit Pasture (west of compound)
    { x: -16, z: 174, yaw: 0.5, minX: -48, maxX: 20, minZ: 162, maxZ: 184 },
    { x: -10, z: 178, yaw: -1.1, minX: -48, maxX: 20, minZ: 162, maxZ: 184 },
    { x: -4, z: 170, yaw: 1.7, minX: -48, maxX: 20, minZ: 162, maxZ: 184 },
    { x: 3, z: 176, yaw: -0.3, minX: -48, maxX: 20, minZ: 162, maxZ: 184 },
  ];

  sheepSpecs.forEach((sp, idx) => {
    const sheepRig = charPool.buildSheep({ withHorns: idx % 3 === 0 });
    sheepRig.group.position.set(sp.x, getRenderedGroundHeight(sp.x, sp.z), sp.z);
    sheepRig.group.rotation.y = sp.yaw;
    group.add(sheepRig.group);

    sheepList.push({
      group: sheepRig.group,
      head: sheepRig.headPivot,
      tail: sheepRig.tailPivot,
      legs: sheepRig.legPivots,
      knees: sheepRig.kneePivots,
      homeX: sp.x,
      homeZ: sp.z,
      x: sp.x,
      z: sp.z,
      yaw: sp.yaw,
      vx: 0,
      vz: 0,
      panicTimer: 0,
      scatterBias: ((idx % 3) - 1) * 0.38,
      minX: sp.minX,
      maxX: sp.maxX,
      minZ: sp.minZ,
      maxZ: sp.maxZ,
      phase: idx * 1.7,
    });
  });

  // Grazing loose horses: spots and rule in looseHorses.ts.
  const looseHorses = LOOSE_HORSE_SPOTS.map(
    (h) => [h.x, h.z, h.yaw, h.coat === 'chestnut' ? chestnutHorseHex : dappleGreyHex] as const,
  );
  const looseHorseMeshes: { x: number; z: number; group: THREE.Group }[] = [];
  looseHorses.forEach(([hx, hz, hyaw, coatHex], idx) => {
    const horseRig = charPool.buildHorse(coatHex, false);
    horseRig.group.position.set(hx, getRenderedGroundHeight(hx, hz), hz);
    horseRig.group.rotation.y = hyaw;
    group.add(horseRig.group);
    looseHorseMeshes.push({ x: hx, z: hz, group: horseRig.group });
    idleAnimals.push({
      kind: 'horse',
      x: hx,
      z: hz,
      yawGroup: horseRig.group,
      head: horseRig.headPivot,
      tail: horseRig.tailPivot,
      startleTimer: 0,
      phase: idx * 2.4,
      // Head and tail pivots keep driving the skinned horse (startle toss, swish); grazing is its own clip.
      skinned: adoptSkinnedFigure(horseRig, 'horse-draught-1914', 'graze', {
        offset: new THREE.Vector3(),
        scale: 1,
        layer: ['head', 'tail'],
        coatHex,
      }),
    });
  });

  tagKind(group, 'animals');

  // Moving horse drays: grain, the morning milk, and the bakery round.
  const movingDraySpecs: {
    coat: number;
    cargo: 'grain' | 'milk' | 'bread';
    progress: number;
    speedMps: number;
    laneOffset: number;
    driver: HumanPreset;
    driverVariant: number;
  }[] = [
    { coat: bayHorseHex, cargo: 'grain', progress: 680, speedMps: 3.1, laneOffset: -2.9, driver: 'worker', driverVariant: 9 },
    { coat: chestnutHorseHex, cargo: 'milk', progress: 90, speedMps: 2.45, laneOffset: 4.2, driver: 'worker', driverVariant: 4 },
    { coat: dappleGreyHex, cargo: 'bread', progress: 128, speedMps: 2.7, laneOffset: -4.2, driver: 'farmer', driverVariant: 2 },
  ];
  movingDraySpecs.forEach((spec) => {
    const dray = createParkedDray(spec.coat, spec.cargo);
    const drayDriver = charPool.buildHuman(spec.driver, spec.driverVariant, { seated: true });
    drayDriver.group.scale.setScalar(0.86);
    drayDriver.group.position.set(0, 1.27, 0.12);
    drayDriver.leftArm.rotation.x = -0.52;
    drayDriver.rightArm.rotation.x = -0.52;
    drayDriver.leftElbow.rotation.x = -0.68;
    drayDriver.rightElbow.rotation.x = -0.68;
    dray.root.add(drayDriver.group);
    const pos = sampleCircuitLoop(spec.progress, spec.laneOffset);
    const dPose = computeDrayGrounding(pos.x, pos.z, pos.yaw);
    dray.root.rotation.order = 'YXZ';
    dray.root.position.set(pos.x, dPose.y, pos.z);
    dray.root.rotation.y = pos.yaw;
    dray.root.rotation.x = dPose.rotX;
    dray.root.rotation.z = dPose.rotZ;
    group.add(dray.root);
    movingDrays.push({
      group: dray.root,
      horseLegs: dray.legPivots,
      horseKnees: dray.kneePivots,
      cartWheels: dray.cartWheels,
      head: dray.headPivot,
      tail: dray.tailPivot,
      progress: spec.progress,
      speedMps: spec.speedMps,
      curSpeedMps: spec.speedMps,
      laneOffset: spec.laneOffset,
      baseLaneOffset: spec.laneOffset,
      curLaneOffset: spec.laneOffset,
      x: pos.x,
      z: pos.z,
      yaw: pos.yaw,
      isYielding: false,
      lowSpeedSec: 0,
    });
    obstacles.push({ x: pos.x, z: pos.z, radius: 1.75, kind: 'vehicle', restitution: 0.35, vx: 0, vz: 0 });
    addBox(obstacles[obstacles.length - 1], ACTOR_BOX_SHAPES.dray, dray.root);
  });

  tagKind(group, 'horse drays');

  // ---------------------------------------------------------------------------
  // 4. Period Automobiles: Parked Kerbside & Cruising Circuit Rivals
  // ---------------------------------------------------------------------------
  // Kerbside parked vintage motorcars safely clear of the driving line
  const parkedCarSpecs: { x: number; z: number; yaw: number; color: number }[] = [
    { x: -16, z: -5.2, yaw: Math.PI / 2, color: 0x1d2c24 },
    { x: 56, z: 5.2, yaw: -Math.PI / 2, color: 0x3b1f22 },
    { x: -108.5, z: -34, yaw: 0, color: 0x1c2432 },
  ];
  const parkedCarMeshes: { x: number; z: number; yaw: number; group: THREE.Group }[] = [];
  parkedCarSpecs.forEach((spec) => {
    const { cGroup } = createVintageCar(spec.color, false);
    const cPose = computeCarGrounding(spec.x, spec.z, spec.yaw);
    cGroup.rotation.order = 'YXZ';
    cGroup.position.set(spec.x, cPose.y, spec.z);
    cGroup.rotation.y = spec.yaw;
    cGroup.rotation.x = cPose.rotX;
    cGroup.rotation.z = cPose.rotZ;
    group.add(cGroup);
    parkedCarMeshes.push({ x: spec.x, z: spec.z, yaw: spec.yaw, group: cGroup });
    obstacles.push({ x: spec.x, z: spec.z, radius: 1.55, kind: 'parked-car', restitution: 0.38 });
    addBox(obstacles[obstacles.length - 1], ACTOR_BOX_SHAPES.motorCar, cGroup);
  });
  const parkedCarFrenet = parkedCarSpecs.map((spec) => {
    const p = projectToCircuitLoop(spec.x, spec.z);
    return { dist: p.dist, lane: p.laneOffset, radius: 1.55 };
  });
  const roadObsFrenet = ROAD_OBSTRUCTIONS.map((obs) => {
    const p = projectToCircuitLoop(obs.x, obs.z);
    return { dist: p.dist, lane: p.laneOffset, radius: obs.radius };
  });

  // Moving Period Touring Cars pacing on the circuit (competitive trial rivals, generic names)
  const movingCarSpecs = [
    {
      id: 'car-roadster',
      name: '1913 Burgundy Touring Car',
      startProgress: 82,
      speedMps: 7.9,
      laneOffset: 2.3,
      gridProgress: 38.2,
      gridLane: -3.9,
      color: 0x5c2224,
    },
    {
      id: 'car-navy-tourer',
      name: '1914 Navy Touring Car',
      startProgress: 310,
      speedMps: 7.6,
      laneOffset: 2.1,
      gridProgress: 38.2,
      gridLane: 1.55,
      color: 0x1e2c3f,
    },
    {
      id: 'car-tourer',
      name: '1912 Deep Green Touring Car',
      startProgress: 520,
      speedMps: 7.4,
      laneOffset: -2.2,
      gridProgress: 38.2,
      gridLane: 4.1,
      color: 0x263529,
    },
  ];
  movingCarSpecs.forEach((ms) => {
    const { cGroup, wheels, headlightBulbs } = createVintageCar(ms.color, true);
    const pos = sampleCircuitLoop(ms.startProgress, ms.laneOffset);
    const cPose = computeCarGrounding(pos.x, pos.z, pos.yaw);
    cGroup.rotation.order = 'YXZ';
    cGroup.position.set(pos.x, cPose.y, pos.z);
    cGroup.rotation.y = pos.yaw;
    cGroup.rotation.x = cPose.rotX;
    cGroup.rotation.z = cPose.rotZ;
    group.add(cGroup);

    movingCars.push({
      id: ms.id,
      name: ms.name,
      group: cGroup,
      wheels,
      headlightBulbs,
      progress: ms.startProgress,
      totalDist: ms.startProgress,
      speedMps: ms.speedMps,
      curSpeedMps: ms.speedMps,
      laneOffset: ms.laneOffset,
      baseLaneOffset: ms.laneOffset,
      curLaneOffset: ms.laneOffset,
      gridProgress: ms.gridProgress,
      gridLane: ms.gridLane,
      x: pos.x,
      z: pos.z,
      yaw: pos.yaw,
      isYielding: false,
      lowSpeedSec: 0,
      stalledFrames: 0,
      maxStalledFrames: 0,
    });
    const carIdx = movingCars.length - 1;
    obstacles.push({
      x: pos.x,
      z: pos.z,
      radius: 1.55,
      kind: 'vehicle',
      restitution: 0.45,
      vx: 0,
      vz: 0,
      actorType: 'car',
      actorIdx: carIdx,
    });
    addBox(obstacles[obstacles.length - 1], ACTOR_BOX_SHAPES.motorCar, cGroup);
  });

  tagKind(group, 'motor cars');

  // Animated 1914 Edwardian safety bicycles. The frame is +z forward,
  // the same yaw sampleCircuitLoop gives the cars (atan2(dx, dz)).
  const cyclistSpecs: {
    id: string;
    name: string;
    startProgress: number;
    speedMps: number;
    laneOffset: number;
    gridProgress: number;
    gridLane: number;
    style: CitizenStyle;
  }[] = [
    {
      id: 'bike-finlayson',
      name: 'Mr. Finlayson (Bicycle)',
      startProgress: 210,
      speedMps: 4.5,
      laneOffset: 4.1,
      gridProgress: 48.6,
      gridLane: -3.7,
      style: 'gentleman',
    },
    {
      id: 'bike-alfie',
      name: 'Alfie the Apprentice (Bicycle)',
      startProgress: 840,
      speedMps: 4.2,
      laneOffset: -4.1,
      gridProgress: 48.6,
      gridLane: 3.7,
      style: 'worker',
    },
  ];
  const BIKE_WHEEL_Y = 0.34;
  const BIKE_REAR_Z = -0.52;
  const BIKE_FRONT_Z = 0.64;
  const BIKE_BB_Y = 0.42;
  const BIKE_BB_Z = 0.02;
  const BIKE_SADDLE_Y = 0.9;
  const BIKE_SADDLE_Z = -0.24;
  const BIKE_BAR_Y = 1.06;
  const BIKE_BAR_Z = 0.1;
  const BIKE_PEDAL_R = 0.15;
  const RIDER_SCALE = 0.92;
  // Seated rig: hip joint is local (x, 0.09, 0.04), shoulders local y 0.49.
  const RIDER_HIP_Y = 0.09;
  const RIDER_HIP_Z = 0.04;
  const RIDER_Y = BIKE_SADDLE_Y - RIDER_HIP_Y * RIDER_SCALE;
  const RIDER_Z = BIKE_SADDLE_Z - RIDER_HIP_Z * RIDER_SCALE;
  const riderLocalY = (y: number) => (y - RIDER_Y) / RIDER_SCALE;
  const riderLocalZ = (z: number) => (z - RIDER_Z) / RIDER_SCALE;
  const bikeTireGeo = track(new THREE.TorusGeometry(0.32, 0.024, 6, 16));
  bikeTireGeo.rotateY(Math.PI / 2);
  const bikeSpokeGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 5));
  const chainringGeo = track(new THREE.TorusGeometry(0.09, 0.008, 6, 14));
  chainringGeo.rotateY(Math.PI / 2);
  const cogGeo = track(new THREE.TorusGeometry(0.04, 0.007, 5, 10));
  cogGeo.rotateY(Math.PI / 2);
  const pedalGeo = track(new THREE.BoxGeometry(0.09, 0.018, 0.042));
  const saddleGeo = track(new THREE.BoxGeometry(0.14, 0.05, 0.22));
  const barGeo = track(new THREE.BoxGeometry(0.46, 0.025, 0.025));
  cyclistSpecs.forEach((cs, idx) => {
    const cRoot = new THREE.Group();
    cRoot.name = 'edwardian-bicycle';
    const wheels: THREE.Object3D[] = [];
    [BIKE_FRONT_Z, BIKE_REAR_Z].forEach((wz) => {
      const wg = new THREE.Group();
      wg.position.set(0, BIKE_WHEEL_Y, wz);
      const tire = new THREE.Mesh(bikeTireGeo, rubberTyreMat);
      wg.add(tire);
      for (let s = 0; s < 3; s++) {
        const sp = new THREE.Mesh(bikeSpokeGeo, ironWheelMat);
        sp.rotation.x = (s * Math.PI) / 3;
        wg.add(sp);
      }
      cRoot.add(wg);
      wheels.push(wg);
    });
    const addTube = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius = 0.015) => {
      const dx = bx - ax;
      const dy = by - ay;
      const dz = bz - az;
      const len = Math.hypot(dx, dy, dz) || 0.001;
      const mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(radius, radius, len, 6)), ironWheelMat);
      mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dx / len, dy / len, dz / len),
      );
      cRoot.add(mesh);
    };
    addTube(0, 0.86, -0.18, 0, 0.98, 0.2);
    addTube(0, 0.96, 0.18, 0, BIKE_BB_Y, BIKE_BB_Z);
    addTube(0, BIKE_BB_Y, BIKE_BB_Z, 0, BIKE_SADDLE_Y - 0.02, BIKE_SADDLE_Z);
    addTube(0, BIKE_BB_Y, BIKE_BB_Z, 0, BIKE_WHEEL_Y, BIKE_REAR_Z);
    addTube(0, 0.78, -0.2, 0, BIKE_WHEEL_Y, BIKE_REAR_Z);
    addTube(0, 0.94, 0.2, 0, BIKE_WHEEL_Y, BIKE_FRONT_Z, 0.013);
    addTube(0.04, 0.9, 0.2, 0.04, BIKE_WHEEL_Y, BIKE_FRONT_Z, 0.012);
    addTube(-0.04, 0.9, 0.2, -0.04, BIKE_WHEEL_Y, BIKE_FRONT_Z, 0.012);
    addTube(0, 0.98, 0.2, 0, BIKE_BAR_Y, BIKE_BAR_Z, 0.014);

    const saddle = new THREE.Mesh(saddleGeo, leatherSeatMat);
    saddle.position.set(0, BIKE_SADDLE_Y, BIKE_SADDLE_Z);
    const handleBar = new THREE.Mesh(barGeo, brassMat);
    handleBar.position.set(0, BIKE_BAR_Y, BIKE_BAR_Z);
    const chainring = new THREE.Mesh(chainringGeo, ironWheelMat);
    chainring.position.set(0.02, BIKE_BB_Y, BIKE_BB_Z);
    const cog = new THREE.Mesh(cogGeo, ironWheelMat);
    cog.position.set(0.02, BIKE_WHEEL_Y, BIKE_REAR_Z);
    cRoot.add(saddle, handleBar, chainring, cog);

    const crank = new THREE.Group();
    crank.position.set(0, BIKE_BB_Y, BIKE_BB_Z);
    const crankArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.016, BIKE_PEDAL_R * 2)), ironWheelMat);
    const leftPedal = new THREE.Mesh(pedalGeo, leatherSeatMat);
    leftPedal.position.set(-0.11, 0, BIKE_PEDAL_R);
    const rightPedal = new THREE.Mesh(pedalGeo, leatherSeatMat);
    rightPedal.position.set(0.11, 0, -BIKE_PEDAL_R);
    crank.add(crankArm, leftPedal, rightPedal);
    cRoot.add(crank);

    const rider = charPool.buildHuman(cs.style, idx + 4, { seated: true });
    rider.group.scale.setScalar(RIDER_SCALE);
    rider.group.position.set(0, RIDER_Y, RIDER_Z);
    rider.headPivot.rotation.x = 0.22;
    const gripY = riderLocalY(BIKE_BAR_Y);
    const gripZ = riderLocalZ(BIKE_BAR_Z);
    poseSagittalLimb(rider.leftArm, rider.leftElbow, 0.49, 0, gripY, gripZ, 0.25, 0.24, false);
    poseSagittalLimb(rider.rightArm, rider.rightElbow, 0.49, 0, gripY, gripZ, 0.25, 0.24, false);
    cRoot.add(rider.group);

    const pos = sampleCircuitLoop(cs.startProgress, cs.laneOffset);
    cRoot.position.set(pos.x, getRenderedGroundHeight(pos.x, pos.z), pos.z);
    cRoot.rotation.y = pos.yaw;
    group.add(cRoot);
    const cycIdx = movingCyclists.length;
    movingCyclists.push({
      id: cs.id,
      name: cs.name,
      group: cRoot,
      wheels,
      crank,
      pedals: [leftPedal, rightPedal],
      leftLeg: rider.leftLeg,
      rightLeg: rider.rightLeg,
      leftKnee: rider.leftKnee,
      rightKnee: rider.rightKnee,
      progress: cs.startProgress,
      totalDist: cs.startProgress,
      speedMps: cs.speedMps,
      curSpeedMps: cs.speedMps,
      laneOffset: cs.laneOffset,
      baseLaneOffset: cs.laneOffset,
      curLaneOffset: cs.laneOffset,
      gridProgress: cs.gridProgress,
      gridLane: cs.gridLane,
      x: pos.x,
      z: pos.z,
      yaw: pos.yaw,
      hitTimer: 0,
      phase: idx * 1.9,
      isYielding: false,
      lowSpeedSec: 0,
      stalledFrames: 0,
      maxStalledFrames: 0,
    });
    obstacles.push({
      x: pos.x,
      z: pos.z,
      radius: 0.68,
      kind: 'cyclist',
      restitution: 0.85,
      vx: 0,
      vz: 0,
      actorType: 'cyclist',
      actorIdx: cycIdx,
    });
  });

  tagKind(group, 'cyclists');

  // Constable Finch manning the Thames North Speed Trap
  const constableFinch = createPedestrian('constable', 1);
  constellationSetup: {
    constableFinch.group.position.set(
      SPEED_TRAP_ZONE.constableX,
      getRenderedGroundHeight(SPEED_TRAP_ZONE.constableX, SPEED_TRAP_ZONE.constableZ),
      SPEED_TRAP_ZONE.constableZ
    );
    constableFinch.group.rotation.y = -Math.PI / 2;
    addFootDisc(constableFinch.group);
    group.add(constableFinch.group);
    obstacles.push({
      x: SPEED_TRAP_ZONE.constableX,
      z: SPEED_TRAP_ZONE.constableZ,
      radius: 0.44,
      kind: 'pedestrian',
      restitution: 0.92,
    });
  }

  // C-026: the crossing keeper by his hut in Thames Street (H-014).
  const keeperRig = createPedestrian('worker', 3);
  addFootDisc(keeperRig.group);
  group.add(keeperRig.group);
  const keeper = createCrossingKeeper(keeperRig, track);
  const keeperObsIndex = obstacles.length;
  obstacles.push({ x: keeper.x, z: keeper.z, radius: 0.44, kind: 'pedestrian', restitution: 0.92 });

  tagKind(group, 'people');

  // ---------------------------------------------------------------------------
  // 5. Higher-Definition Coastal Seagulls Wheeling Over Harbour & Sumpter Wharf
  // ---------------------------------------------------------------------------
  const seagulls: Seagull[] = [];
  const innerWingGeo = track(new THREE.BoxGeometry(0.28, 0.03, 0.16));
  const outerWingGeo = track(new THREE.BoxGeometry(0.26, 0.025, 0.11));
  const gullBodyGeo = track(new THREE.CylinderGeometry(0.055, 0.04, 0.42, 7));
  gullBodyGeo.rotateX(Math.PI / 2);
  const gullBeakGeo = track(new THREE.ConeGeometry(0.022, 0.1, 5));
  gullBeakGeo.rotateX(Math.PI / 2);

  for (let g = 0; g < 15; g++) {
    const gGroup = new THREE.Group();
    const body = new THREE.Mesh(gullBodyGeo, gullWhiteMat);
    const beak = new THREE.Mesh(gullBeakGeo, beakMat);
    beak.position.set(0, 0, 0.25);

    const leftWing = new THREE.Group();
    const lwInner = new THREE.Mesh(innerWingGeo, gullWhiteMat);
    lwInner.position.set(0.15, 0, 0);
    const lwOuter = new THREE.Mesh(outerWingGeo, gullTipMat);
    lwOuter.position.set(0.39, -0.02, -0.04);
    lwOuter.rotation.y = -0.25;
    leftWing.add(lwInner, lwOuter);

    const rightWing = new THREE.Group();
    const rwInner = new THREE.Mesh(innerWingGeo, gullWhiteMat);
    rwInner.position.set(-0.15, 0, 0);
    const rwOuter = new THREE.Mesh(outerWingGeo, gullTipMat);
    rwOuter.position.set(-0.39, -0.02, -0.04);
    rwOuter.rotation.y = 0.25;
    rightWing.add(rwInner, rwOuter);

    gGroup.add(body, beak, leftWing, rightWing);
    group.add(gGroup);

    const overStreet =
      g >= 9
        ? [
            { x: -48, z: 4 },
            { x: -10, z: -6 },
            { x: 36, z: 8 },
            { x: 78, z: -4 },
            { x: 95, z: 42 },
            { x: 95, z: 110 },
          ][g - 9]
        : null;
    seagulls.push({
      group: gGroup,
      leftWing,
      rightWing,
      centerX: overStreet ? overStreet.x : 118 + (g % 3) * 14,
      centerZ: overStreet ? overStreet.z : -18 + (g - 4) * 14,
      baseY: overStreet ? 9 + (g % 3) * 2.2 : 11 + (g % 4) * 2.8,
      orbitR: overStreet ? 10 + (g % 3) * 4 : 12 + (g % 3) * 5,
      speed: 0.42 + (g % 3) * 0.11,
      phase: g * 0.85,
    });
  }

  // ---------------------------------------------------------------------------
  // Street animals, a market barrow, flowers, rubbish, a bandstand, the beat
  // ---------------------------------------------------------------------------
  const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x2f6b34, roughness: 0.8 }));
  const petalMat = track(new THREE.MeshStandardMaterial({ color: 0xc4485a, roughness: 0.7 }));
  const petalCreamMat = track(new THREE.MeshStandardMaterial({ color: 0xf0e2a8, roughness: 0.7 }));
  const flowerYellowMat = track(new THREE.MeshStandardMaterial({ color: 0xe8c23a, roughness: 0.7 }));
  const flowerPurpleMat = track(new THREE.MeshStandardMaterial({ color: 0x7a4f9e, roughness: 0.7 }));
  const cabbageMat = track(new THREE.MeshStandardMaterial({ color: 0x3d7a3a, roughness: 0.78 }));
  const paperMat = track(new THREE.MeshStandardMaterial({ color: 0xd9d3c4, roughness: 0.9 }));
  const bottleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1f6b45,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.78,
    })
  );
  const catMats = [
    track(new THREE.MeshStandardMaterial({ color: 0xc47a32, roughness: 0.78 })),
    track(new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.8 })),
    track(new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.8 })),
    track(new THREE.MeshStandardMaterial({ color: 0xe7e2d8, roughness: 0.78 })),
  ];
  const gooseBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.72 }));
  const gooseFeetMat = track(new THREE.MeshStandardMaterial({ color: 0xe07a22, roughness: 0.6 }));

  const buildCat = (mat: THREE.Material): { group: THREE.Group; tail: THREE.Object3D; legs: THREE.Object3D[] } => {
    const cat = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.14, 0.38, 2, 2, 2)), mat);
    body.position.set(0, 0.17, 0);
    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.044, 0.056, 0.12, 8)), mat);
    neck.position.set(0, 0.22, 0.16);
    neck.rotation.x = 0.52;
    const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.13, 0.14, 2, 2, 2)), mat);
    head.position.set(0, 0.27, 0.23);
    const muzzle = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.05, 0.05)), mat);
    muzzle.position.set(0, 0.24, 0.30);
    const earGeo = track(new THREE.ConeGeometry(0.032, 0.065, 8));
    const earL = new THREE.Mesh(earGeo, mat);
    earL.position.set(-0.045, 0.365, 0.23);
    const earR = new THREE.Mesh(earGeo, mat);
    earR.position.set(0.045, 0.365, 0.23);
    const legGeo = track(new THREE.CylinderGeometry(0.022, 0.017, 0.14, 8));
    const pawGeo = track(new THREE.BoxGeometry(0.042, 0.024, 0.056));
    const legs: THREE.Object3D[] = [];
    [
      [-0.058, 0.13],
      [0.058, 0.13],
      [-0.058, -0.13],
      [0.058, -0.13],
    ].forEach(([lx, lz]) => {
      // Hip pivot at the top of the leg, so a rotation swings the leg and paw from the body.
      const hip = new THREE.Group();
      hip.position.set(lx, 0.145, lz);
      const leg = new THREE.Mesh(legGeo, mat);
      leg.position.set(0, -0.07, 0);
      const paw = new THREE.Mesh(pawGeo, mat);
      paw.position.set(0, -0.133, 0.012);
      hip.add(leg, paw);
      cat.add(hip);
      legs.push(hip);
    });
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.21, -0.17);
    const tailRoot = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 6)), mat);
    const tail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.017, 0.026, 0.26, 10)), mat);
    // Negative X rotation tilts +Y backward (-Z) so base sits squarely inside tailRoot at (0,0,0)
    tail.rotation.x = -0.46;
    tail.position.set(0, 0.115, -0.056);
    const tailTip = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 7, 6)), mat);
    tailTip.position.set(0, 0.23, -0.112);
    tailPivot.add(tailRoot, tail, tailTip);
    cat.add(body, neck, head, muzzle, earL, earR, tailPivot);
    return { group: cat, tail: tailPivot, legs };
  };

  const catSpots: { x: number; z: number; sit: boolean; minX: number; maxX: number; minZ: number; maxZ: number }[] = [
    { x: -52, z: 10.15, sit: true, minX: -60, maxX: -44, minZ: 9.55, maxZ: 10.55 },
    { x: 26, z: -10.05, sit: false, minX: 16, maxX: 42, minZ: -10.45, maxZ: -9.35 },
    { x: 86.45, z: 34, sit: true, minX: 85.8, maxX: 87.3, minZ: 26, maxZ: 46 },
    { x: -111.2, z: -6, sit: false, minX: -111.6, maxX: -109.4, minZ: -12, maxZ: 2 },
  ];
  catSpots.forEach((spot, idx) => {
    const cat = buildCat(catMats[idx % catMats.length]);
    const y = getRenderedGroundHeight(spot.x, spot.z);
    cat.group.position.set(spot.x, y, spot.z);
    group.add(cat.group);
    streetCats.push({
      group: cat.group,
      tail: cat.tail,
      legs: cat.legs,
      homeX: spot.x,
      homeZ: spot.z,
      x: spot.x,
      z: spot.z,
      yaw: idx % 2 === 0 ? 0 : Math.PI,
      minX: spot.minX,
      maxX: spot.maxX,
      minZ: spot.minZ,
      maxZ: spot.maxZ,
      sit: spot.sit,
      flee: 0,
      vx: 0,
      vz: 0,
      phase: idx * 1.7,
    });
  });

  const buildGoose = (): { group: THREE.Group; leftWing: THREE.Object3D; rightWing: THREE.Object3D; neck: THREE.Object3D } => {
    const goose = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 16, 12)), gooseBodyMat);
    body.scale.set(1, 0.72, 1.45);
    body.position.set(0, 0.34, 0);
    const neck = new THREE.Group();
    neck.position.set(0, 0.39, 0.15);
    const neckMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.044, 0.22, 12)), gooseBodyMat);
    neckMesh.position.set(0, 0.095, 0.035);
    neckMesh.rotation.x = 0.42;
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 12, 10)), gooseBodyMat);
    head.position.set(0, 0.19, 0.08);
    const beak = new THREE.Mesh(track(new THREE.ConeGeometry(0.02, 0.09, 8)), gooseFeetMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.185, 0.145);
    neck.add(neckMesh, head, beak);
    const wingGeo = track(new THREE.BoxGeometry(0.05, 0.1, 0.22, 1, 2, 4));
    const leftWing = new THREE.Mesh(wingGeo, gooseBodyMat);
    leftWing.position.set(0.14, 0.36, 0);
    const rightWing = new THREE.Mesh(wingGeo, gooseBodyMat);
    rightWing.position.set(-0.14, 0.36, 0);
    const legGeo = track(new THREE.CylinderGeometry(0.014, 0.013, 0.28, 8));
    const webFootGeo = track(new THREE.BoxGeometry(0.048, 0.018, 0.072));
    [-0.055, 0.055].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, gooseFeetMat);
      leg.position.set(lx, 0.145, 0.01);
      const foot = new THREE.Mesh(webFootGeo, gooseFeetMat);
      foot.position.set(lx, 0.009, 0.035);
      goose.add(leg, foot);
    });
    goose.add(body, neck, leftWing, rightWing);
    return { group: goose, leftWing, rightWing, neck };
  };

  // Geese keep to the south kerb of Harbour Street and a short stretch of the quay.
  const gooseSpots: { x: number; z: number; minX: number; maxX: number; minZ: number; maxZ: number }[] = [
    { x: 42, z: 9.7, minX: 34, maxX: 58, minZ: 9.35, maxZ: 10.45 },
    { x: 46, z: 10.05, minX: 34, maxX: 58, minZ: 9.35, maxZ: 10.45 },
    { x: 50, z: 9.55, minX: 34, maxX: 58, minZ: 9.35, maxZ: 10.45 },
    { x: 54, z: 10.15, minX: 34, maxX: 58, minZ: 9.35, maxZ: 10.45 },
    { x: 86.5, z: 28, minX: 85.9, maxX: 87.2, minZ: 20, maxZ: 40 },
    { x: 86.2, z: 32, minX: 85.9, maxX: 87.2, minZ: 20, maxZ: 40 },
  ];
  gooseSpots.forEach((spot, idx) => {
    const goose = buildGoose();
    const y = getRenderedGroundHeight(spot.x, spot.z);
    goose.group.position.set(spot.x, y, spot.z);
    group.add(goose.group);
    streetGeese.push({
      group: goose.group,
      leftWing: goose.leftWing,
      rightWing: goose.rightWing,
      neck: goose.neck,
      x: spot.x,
      z: spot.z,
      yaw: 0.4,
      minX: spot.minX,
      maxX: spot.maxX,
      minZ: spot.minZ,
      maxZ: spot.maxZ,
      flee: 0,
      vx: 0,
      vz: 0,
      phase: idx * 1.3,
    });
  });

  tagKind(group, 'animals');

  // Market-garden barrow on the north kerb. The seller uses the farmer rig.
  // 13 Dec playtest: moved off the gas lamp at x 30 (the lamp post ran through the bed), produce now
  // rests on the bed, the barrow stands on its wheel and two legs, the sign has a post, and the seller talks.
  {
    const barrow = new THREE.Group();
    const bx = 33.4;
    const bz = -8.7;
    barrow.position.set(bx, getRenderedGroundHeight(bx, bz), bz);
    const BED_TOP = 0.56;
    const bed = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.16, 1.25)), timberCartMat);
    bed.position.set(0, BED_TOP - 0.08, 0);
    bed.castShadow = true;
    // Low side boards round the bed
    const boardGeoLong = track(new THREE.BoxGeometry(0.03, 0.12, 1.25));
    const boardGeoShort = track(new THREE.BoxGeometry(0.85, 0.12, 0.03));
    [-0.41, 0.41].forEach((sx) => {
      const b = new THREE.Mesh(boardGeoLong, timberCartMat);
      b.position.set(sx, BED_TOP + 0.06, 0);
      barrow.add(b);
    });
    [-0.61, 0.61].forEach((sz) => {
      const b = new THREE.Mesh(boardGeoShort, timberCartMat);
      b.position.set(0, BED_TOP + 0.06, sz);
      barrow.add(b);
    });
    // Iron-shod wheel at the front, axle under the bed; its rim touches the ground (radius 0.2, centre 0.2).
    const wheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 14)), ironWheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.2, 0.5);
    const forkGeo = track(new THREE.BoxGeometry(0.035, 0.22, 0.05));
    [-0.06, 0.06].forEach((fx) => {
      const fork = new THREE.Mesh(forkGeo, timberCartMat);
      fork.position.set(fx, 0.3, 0.5);
      barrow.add(fork);
    });
    // Two rear legs carry the back of the bed on the ground.
    const legGeo = track(new THREE.BoxGeometry(0.05, BED_TOP - 0.16, 0.05));
    [-0.34, 0.34].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, timberCartMat);
      leg.position.set(lx, (BED_TOP - 0.16) * 0.5, -0.5);
      barrow.add(leg);
    });
    // Handles run back from under the bed and rise gently towards the seller's hands.
    [-0.36, 0.36].forEach((hx) => {
      const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.045, 1.0)), timberCartMat);
      handle.position.set(hx, BED_TOP - 0.1, -0.95);
      handle.rotation.x = -0.12;
      barrow.add(handle);
    });
    // Produce resting on the bed: cabbages, a heap of potatoes and bunches of carrots.
    const cabbageGeo = track(new THREE.SphereGeometry(0.11, 8, 6));
    const cabbageHalfH = 0.11 * 0.75;
    [[-0.2, 0.32], [0.18, 0.3], [0, 0.48], [-0.18, 0.1]].forEach(([cx, cz]) => {
      const cabbage = new THREE.Mesh(cabbageGeo, cabbageMat);
      cabbage.scale.set(1, 0.75, 1);
      cabbage.position.set(cx, BED_TOP + cabbageHalfH, cz);
      barrow.add(cabbage);
    });
    const potatoMat = track(new THREE.MeshStandardMaterial({ color: 0x9a7a4e, roughness: 0.95 }));
    const potatoGeo = track(new THREE.SphereGeometry(0.045, 6, 5));
    for (let k = 0; k < 9; k++) {
      const potato = new THREE.Mesh(potatoGeo, potatoMat);
      const px = 0.1 + (k % 3) * 0.09;
      const pz = -0.15 - Math.floor(k / 3) * 0.09;
      potato.scale.set(1.2, 0.8, 1);
      potato.position.set(px, BED_TOP + 0.036, pz);
      potato.rotation.y = k * 0.7;
      barrow.add(potato);
    }
    const carrotMat = track(new THREE.MeshStandardMaterial({ color: 0xd8742a, roughness: 0.7 }));
    const carrotGeo = track(new THREE.ConeGeometry(0.022, 0.18, 6));
    const topGeo = track(new THREE.ConeGeometry(0.03, 0.09, 5));
    for (let k = 0; k < 6; k++) {
      const carrot = new THREE.Mesh(carrotGeo, carrotMat);
      carrot.rotation.z = Math.PI / 2;
      carrot.position.set(-0.22, BED_TOP + 0.022 + (k % 2) * 0.03, -0.12 - Math.floor(k / 2) * 0.06);
      const top = new THREE.Mesh(topGeo, leafMat);
      top.rotation.z = Math.PI / 2;
      top.position.set(-0.36, carrot.position.y, carrot.position.z);
      barrow.add(carrot, top);
    }
    // Sign post fixed to the front board
    const signPost = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.44, 0.04)), timberCartMat);
    signPost.position.set(0, BED_TOP + 0.22, 0.6);
    barrow.add(signPost);
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 64;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#f4efe4';
    sctx.fillRect(0, 0, 256, 64);
    sctx.strokeStyle = '#241c14';
    sctx.lineWidth = 8;
    sctx.strokeRect(6, 6, 244, 52);
    sctx.fillStyle = '#1d3a24';
    sctx.font = 'bold 34px Georgia, serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('VEGETABLES', 128, 34);
    const signTex = track(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }));
    const sign = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.2, 0.03)), signMat);
    sign.position.set(0, BED_TOP + 0.48, 0.6);
    barrow.add(bed, wheel, sign);
    group.add(barrow);
    obstacles.push({ x: bx, z: bz, radius: 0.95, kind: 'prop', restitution: 0.35 });

    const seller = createPedestrian('farmer', 1);
    const sellerX = bx - 0.15;
    const sellerZ = bz - 1.7;
    seller.group.position.set(sellerX, getRenderedGroundHeight(sellerX, sellerZ), sellerZ);
    // Half turned to the customer, talking her through the produce.
    seller.group.rotation.y = 0.55;
    addFootDisc(seller.group);
    group.add(seller.group);
    spectators.push({
      group: seller.group,
      head: seller.headPivot,
      arms: [seller.leftArm, seller.rightArm],
      elbows: [seller.leftElbow, seller.rightElbow],
      phase: 0.7,
      mode: 'discussing',
      baseX: sellerX,
      baseZ: sellerZ,
      x: sellerX,
      z: sellerZ,
      knockX: 0,
      knockZ: 0,
      knockVx: 0,
      knockVz: 0,
      stumbleTimer: 0,
      collidable: true,
    });
    const customer = createPedestrian('lady', 5);
    customer.group.position.set(bx + 1.15, getRenderedGroundHeight(bx + 1.15, bz + 0.35), bz + 0.35);
    customer.group.rotation.y = -1.4;
    addFootDisc(customer.group);
    group.add(customer.group);
    spectators.push({
      group: customer.group,
      head: customer.headPivot,
      arms: [customer.leftArm, customer.rightArm],
      elbows: [customer.leftElbow, customer.rightElbow],
      phase: 2.2,
      mode: 'discussing',
      baseX: bx + 1.15,
      baseZ: bz + 0.35,
      x: bx + 1.15,
      z: bz + 0.35,
      knockX: 0,
      knockZ: 0,
      knockVx: 0,
      knockVz: 0,
      stumbleTimer: 0,
      collidable: true,
    });
  }

  const trafficFootprintEntries: FootprintAuditEntry[] = [];

  // Timber bandstand in Tyne Street, south of the cart barrier and off Harbour Street.
  const bandStandSpectators = new Set<IdleSpectator>();
  const bandStandGroup = new THREE.Group();
  let bandStandDeckMesh: THREE.Mesh | null = null;
  {
    const stand = bandStandGroup;
    const sx = -24;
    const sz = 22;
    const standPlacement = sampleFootprintGround(sx, sz, 4.3, 4.3, 0, 0.35);
    stand.position.set(sx, standPlacement.floorY, sz);
    const plinthTopY = 0.22;
    const plinthBotY = standPlacement.minGroundY - 0.35 - standPlacement.floorY;
    const plinthH = plinthTopY - plinthBotY;
    const plinth = new THREE.Mesh(
      track(new THREE.CylinderGeometry(2.18, 2.26, plinthH, 8)),
      track(new THREE.MeshStandardMaterial({ color: 0xbfb299, roughness: 0.88 }))
    );
    plinth.position.y = plinthBotY + plinthH * 0.5;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    const deck = new THREE.Mesh(track(new THREE.CylinderGeometry(2.15, 2.15, 0.16, 8)), timberCartMat);
    deck.position.y = 0.28;
    deck.userData.surfaceLabel = 'bandstand';
    bandStandDeckMesh = deck;
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(2.7, 1.15, 8)), barrierRedMat);
    roof.position.y = 3.15;
    const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.1, 8, 6)), brassMat);
    finial.position.y = 3.78;
    // Eight posts on a 1.95 m circle. Each side gets a top rail, a bottom rail and turned balusters,
    // laid along the chord between its two posts (13 Dec playtest: the old single rail sat on the post
    // circle and pointed radially, so it read as loose timber sticking out of the stand). One side is
    // left open as the band's entrance from Tyne St.
    const POST_R = 1.95;
    const sideAngle = Math.PI / 4;
    const chordLen = 2 * POST_R * Math.sin(sideAngle / 2) - 0.12;
    const apothem = POST_R * Math.cos(sideAngle / 2);
    const deckTopY = 0.36;
    const railGeo = track(new THREE.BoxGeometry(chordLen, 0.055, 0.06));
    const balusterGeo = track(new THREE.CylinderGeometry(0.018, 0.022, 0.5, 6));
    const postGeo = track(new THREE.CylinderGeometry(0.06, 0.07, 2.55, 6));
    for (let p = 0; p < 8; p++) {
      const ang = (p / 8) * Math.PI * 2;
      const post = new THREE.Mesh(postGeo, timberCartMat);
      post.position.set(Math.cos(ang) * POST_R, 1.55, Math.sin(ang) * POST_R);
      stand.add(post);
      if (p === 1) continue; // entrance
      const mid = ang + sideAngle / 2;
      const cx = Math.cos(mid) * apothem;
      const cz = Math.sin(mid) * apothem;
      // A box's long (X) axis after rotation.y = r points along (cos r, -sin r); the chord's tangent at
      // angle m is (-sin m, cos m), so r = pi/2 - m (sign of the direction does not matter for a rail).
      const yaw = Math.PI / 2 - mid;
      [deckTopY + 0.12, deckTopY + 0.66].forEach((ry) => {
        const rail = new THREE.Mesh(railGeo, timberCartMat);
        rail.position.set(cx, ry, cz);
        rail.rotation.y = yaw;
        stand.add(rail);
      });
      const tx = -Math.sin(mid);
      const tz = Math.cos(mid);
      for (let b = 1; b <= 5; b++) {
        const t = (b / 6 - 0.5) * chordLen;
        const bal = new THREE.Mesh(balusterGeo, timberCartMat);
        bal.position.set(cx + tx * t, deckTopY + 0.39, cz + tz * t);
        stand.add(bal);
      }
    }
    stand.add(plinth, deck, roof, finial);
    group.add(stand);
    stand.updateMatrixWorld(true);
    trafficFootprintEntries.push({
      id: 'tyne-bandstand',
      title: 'Tyne St Bandstand',
      kind: 'structure',
      x: sx,
      z: sz,
      width: 2.75,
      depth: 2.75,
      yaw: 0,
      group: stand,
    });
    obstacles.push({ x: sx, z: sz, radius: 2.2, kind: 'prop', restitution: 0.35 });

    const band: { dx: number; dz: number; style: CitizenStyle; mode: IdleSpectator['mode'] }[] = [
      { dx: 0, dz: 0.2, style: 'gentleman', mode: 'cheering' },
      { dx: -0.85, dz: -0.35, style: 'worker', mode: 'cheering' },
      { dx: 0.85, dz: -0.25, style: 'schoolboy', mode: 'watching' },
    ];
    band.forEach((m, mi) => {
      const ped = createPedestrian(m.style, 11 + mi);
      ped.group.position.set(m.dx, 0.36, m.dz);
      ped.group.rotation.y = Math.atan2(-m.dx, -m.dz);
      if (mi < 2) {
        const horn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.055, 0.42, 8)), brassMat);
        horn.rotation.x = Math.PI / 2;
        horn.position.set(0.12, 1.25, 0.28);
        ped.group.add(horn);
      } else {
        const drum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10)), barrierWhiteMat);
        drum.position.set(0, 0.95, 0.22);
        ped.group.add(drum);
      }
      addFootDisc(ped.group);
      stand.add(ped.group);
      const bandSpec: IdleSpectator = {
        group: ped.group,
        head: ped.headPivot,
        arms: [ped.leftArm, ped.rightArm],
        elbows: [ped.leftElbow, ped.rightElbow],
        phase: mi * 0.8,
        mode: m.mode,
        baseX: m.dx,
        baseZ: m.dz,
        x: sx + m.dx,
        z: sz + m.dz,
        knockX: 0,
        knockZ: 0,
        knockVx: 0,
        knockVz: 0,
        stumbleTimer: 0,
        collidable: false,
      };
      spectators.push(bandSpec);
      bandStandSpectators.add(bandSpec);
    });

    // Ring flower bed round the plinth (13 Dec playtest: flowers stood on bare paving with no bed).
    // Built in world space: soil annulus with a low timber edging, filled with leafy clumps in bloom.
    const BED_IN = 2.4;
    const BED_OUT = 3.15;
    let ringMaxY = -Infinity;
    let ringMinY = Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      for (const r of [BED_IN, BED_OUT]) {
        const gy = getRenderedGroundHeight(sx + Math.cos(a) * r, sz + Math.sin(a) * r);
        ringMaxY = Math.max(ringMaxY, gy);
        ringMinY = Math.min(ringMinY, gy);
      }
    }
    const bedTopY = ringMaxY + 0.1;
    const bedDepth = bedTopY - ringMinY + 0.15;
    const makeAnnulus = (rIn: number, rOut: number, depth: number) => {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 40 });
      geo.rotateX(Math.PI / 2); // extrude downwards from y = 0
      return track(geo);
    };
    const soilMat = track(new THREE.MeshStandardMaterial({ color: 0x3e2c1f, roughness: 1 }));
    const edgingMat = track(new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.9 }));
    const soil = new THREE.Mesh(makeAnnulus(BED_IN + 0.06, BED_OUT - 0.06, bedDepth), soilMat);
    soil.position.set(sx, bedTopY - 0.03, sz);
    soil.receiveShadow = true;
    const edgeOuter = new THREE.Mesh(makeAnnulus(BED_OUT - 0.06, BED_OUT, bedDepth + 0.04), edgingMat);
    edgeOuter.position.set(sx, bedTopY + 0.01, sz);
    const edgeInner = new THREE.Mesh(makeAnnulus(BED_IN, BED_IN + 0.06, bedDepth + 0.04), edgingMat);
    edgeInner.position.set(sx, bedTopY + 0.01, sz);
    group.add(soil, edgeOuter, edgeInner);

    const clumpGeo = track(new THREE.SphereGeometry(0.13, 7, 5));
    const bloomGeo = track(new THREE.SphereGeometry(0.045, 6, 4));
    const bloomMats = [petalMat, petalCreamMat, flowerYellowMat, flowerPurpleMat];
    const plants = 28;
    for (let f = 0; f < plants; f++) {
      const ang = (f / plants) * Math.PI * 2 + (f % 2) * 0.05;
      const r = (BED_IN + BED_OUT) * 0.5 + ((f % 3) - 1) * 0.18;
      const fx = sx + Math.cos(ang) * r;
      const fz = sz + Math.sin(ang) * r;
      const clump = new THREE.Mesh(clumpGeo, leafMat);
      clump.scale.set(1, 0.7, 1);
      clump.position.set(fx, bedTopY - 0.03 + 0.08, fz);
      group.add(clump);
      const mat = bloomMats[Math.floor(f / 2) % bloomMats.length];
      for (let b = 0; b < 4; b++) {
        const ba = b * 1.7 + f;
        const bloom = new THREE.Mesh(bloomGeo, mat);
        bloom.position.set(fx + Math.cos(ba) * 0.08, bedTopY - 0.03 + 0.15 + (b % 2) * 0.03, fz + Math.sin(ba) * 0.08);
        group.add(bloom);
      }
    }
  }

  // A short flower row on the Criterion front, and a little street rubbish. Not a tip.
  {
    // 13 Dec playtest: the row now grows in a timber planter box set on the footpath, not out of bare paving.
    {
      const x0 = -62.3;
      const x1 = -58.4;
      const pz = 10.62;
      let maxY = -Infinity;
      let minY = Infinity;
      for (let k = 0; k <= 6; k++) {
        const gy = getRenderedGroundHeight(x0 + ((x1 - x0) * k) / 6, pz);
        maxY = Math.max(maxY, gy);
        minY = Math.min(minY, gy);
      }
      const boxTop = maxY + 0.32;
      const boxH = boxTop - minY + 0.05;
      const len = x1 - x0;
      const planter = new THREE.Mesh(track(new THREE.BoxGeometry(len, boxH, 0.4)), timberCartMat);
      planter.position.set((x0 + x1) * 0.5, boxTop - boxH * 0.5, pz);
      planter.castShadow = true;
      const soilTop = new THREE.Mesh(
        track(new THREE.BoxGeometry(len - 0.08, 0.02, 0.32)),
        track(new THREE.MeshStandardMaterial({ color: 0x3e2c1f, roughness: 1 }))
      );
      soilTop.position.set((x0 + x1) * 0.5, boxTop - 0.03, pz);
      group.add(planter, soilTop);
      const clumpGeo = track(new THREE.SphereGeometry(0.12, 7, 5));
      const bloomGeo = track(new THREE.SphereGeometry(0.042, 6, 4));
      for (let f = 0; f < 8; f++) {
        const fx = x0 + 0.27 + f * ((len - 0.54) / 7);
        const clump = new THREE.Mesh(clumpGeo, leafMat);
        clump.scale.set(1, 0.75, 0.9);
        clump.position.set(fx, boxTop + 0.04, pz);
        group.add(clump);
        const mat = f % 2 === 0 ? petalCreamMat : petalMat;
        for (let b = 0; b < 4; b++) {
          const ba = b * 1.6 + f;
          const bloom = new THREE.Mesh(bloomGeo, mat);
          bloom.position.set(fx + Math.cos(ba) * 0.07, boxTop + 0.12 + (b % 2) * 0.03, pz + Math.sin(ba) * 0.06);
          group.add(bloom);
        }
      }
    }
    const scraps: { x: number; z: number; kind: 'paper' | 'bottle' | 'crate' }[] = [
      { x: -44.5, z: 10.35, kind: 'bottle' },
      { x: -43.6, z: 10.15, kind: 'paper' },
      { x: 38, z: -10.2, kind: 'paper' },
      { x: 39.1, z: -9.85, kind: 'bottle' },
      { x: 86.4, z: 52, kind: 'crate' },
      { x: 86.1, z: 52.6, kind: 'paper' },
    ];
    scraps.forEach((sc) => {
      const y = getRenderedGroundHeight(sc.x, sc.z);
      let mesh: THREE.Mesh;
      if (sc.kind === 'bottle') {
        mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.04, 0.18, 6)), bottleMat);
        mesh.position.set(sc.x, y + 0.09, sc.z);
        mesh.rotation.z = 0.9;
      } else if (sc.kind === 'paper') {
        mesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.012, 0.16)), paperMat);
        mesh.position.set(sc.x, y + 0.02, sc.z);
        mesh.rotation.y = 0.6;
      } else {
        mesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.28, 0.32)), texturedCrateMat);
        mesh.name = 'roadside-scrap-crate';
        mesh.position.set(sc.x, y + 0.14, sc.z);
        mesh.rotation.y = 0.3;
      }
      group.add(mesh);
    });
  }

  tagKind(group, 'barrow, bandstand and flowers');

  // Harbour Street beat. He walks the north kerb until the driving gets reckless.
  {
    const cop = createPedestrian('constable', 4);
    const hx = -48;
    const hz = -9.62;
    cop.group.position.set(hx, getRenderedGroundHeight(hx, hz), hz);
    cop.group.rotation.y = 0;
    addFootDisc(cop.group);
    group.add(cop.group);
    beatConstables.push({
      group: cop.group,
      leftLeg: cop.leftLeg,
      rightLeg: cop.rightLeg,
      leftKnee: cop.leftKnee,
      rightKnee: cop.rightKnee,
      leftArm: cop.leftArm,
      rightArm: cop.rightArm,
      leftElbow: cop.leftElbow,
      rightElbow: cop.rightElbow,
      head: cop.headPivot,
      homeX: hx,
      homeZ: hz,
      x: hx,
      z: hz,
      yaw: 0,
      speed: 0,
      chasing: false,
      chaseLeft: 0,
      knockVx: 0,
      knockVz: 0,
      stumbleTimer: 0,
      phase: 0.6,
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Scottish Bagpiper ("Angus MacLeod") — Strolls, Flees Fast, Still Hittable
  // ---------------------------------------------------------------------------
  const tartanCanvas = document.createElement('canvas');
  tartanCanvas.width = 64;
  tartanCanvas.height = 64;
  const tCtx = tartanCanvas.getContext('2d')!;
  tCtx.fillStyle = '#8b1e24';
  tCtx.fillRect(0, 0, 64, 64);
  tCtx.fillStyle = '#194a30';
  tCtx.fillRect(0, 12, 64, 18);
  tCtx.fillRect(12, 0, 18, 64);
  tCtx.fillStyle = '#182442';
  tCtx.fillRect(0, 42, 64, 10);
  tCtx.fillRect(42, 0, 10, 64);
  tCtx.fillStyle = '#e5be4b';
  tCtx.fillRect(0, 20, 64, 2);
  tCtx.fillRect(20, 0, 2, 64);
  tCtx.fillStyle = '#f2ede2';
  tCtx.fillRect(0, 56, 64, 2);
  tCtx.fillRect(56, 0, 2, 64);
  const tartanTex = track(new THREE.CanvasTexture(tartanCanvas));
  tartanTex.colorSpace = THREE.SRGBColorSpace;
  tartanTex.wrapS = THREE.RepeatWrapping;
  tartanTex.wrapT = THREE.RepeatWrapping;
  tartanTex.repeat.set(2, 2);

  const tartanMat = track(new THREE.MeshStandardMaterial({ map: tartanTex, roughness: 0.85 }));
  const droneWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x1d1410, roughness: 0.45 }));

  const piperGroup = new THREE.Group();
  const piperBodyPivot = new THREE.Group();
  piperGroup.add(piperBodyPivot);

  const piperRig = charPool.buildHuman('piper', 0);
  piperBodyPivot.add(piperRig.group);
  addFootDisc(piperRig.group);

  const piperLegs = [piperRig.leftLeg, piperRig.rightLeg];
  const piperKnees = [piperRig.leftKnee, piperRig.rightKnee];
  const piperHead = piperRig.headPivot;
  const piperArms = [piperRig.leftArm, piperRig.rightArm];
  const piperElbows = [piperRig.leftElbow, piperRig.rightElbow];
  piperArms[0].rotation.set(-0.34, 0, 0.25);
  piperArms[1].rotation.set(-0.38, 0, -0.35);
  piperElbows[0].rotation.x = -0.68;
  piperElbows[1].rotation.x = -0.76;

  // Great Highland Bagpipes (tartan bag, blowpipe, chanter, 3 brass-ferruled drones)
  const pipesGroup = new THREE.Group();
  pipesGroup.position.set(-0.14, 1.24, 0.18);
  const airbag = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 12, 10)), tartanMat);
  airbag.scale.set(0.85, 0.92, 1.38);
  airbag.castShadow = true;
  const chanter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.028, 0.42, 8)), droneWoodMat);
  chanter.position.set(0.14, -0.12, 0.18);
  chanter.rotation.x = 0.55;
  const chanterRing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 8)), brassMat);
  chanterRing.position.set(0.14, -0.27, 0.28);
  chanterRing.rotation.x = 0.55;
  const blowpipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 6)), droneWoodMat);
  blowpipe.position.set(0.09, 0.18, 0.05);
  blowpipe.rotation.set(0.35, 0, -0.35);
  pipesGroup.add(airbag, chanter, chanterRing, blowpipe);

  const droneSpecs: [number, number, number, number][] = [
    [-0.08, 0.38, -0.24, 0.72], // Bass drone
    [-0.02, 0.30, -0.16, 0.52], // Tenor drone 1
    [0.04, 0.30, -0.09, 0.52], // Tenor drone 2
  ];
  droneSpecs.forEach(([dx, dy, dz, len]) => {
    const drone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.015, len, 8)), droneWoodMat);
    drone.position.set(dx, dy, dz);
    drone.rotation.x = -0.58;
    drone.rotation.z = 0.18;
    const bell = new THREE.Mesh(track(new THREE.CylinderGeometry(0.034, 0.02, 0.08, 8)), brassMat);
    bell.position.set(dx - 0.05, dy + Math.cos(0.58) * (len * 0.46), dz - Math.sin(0.58) * (len * 0.46));
    bell.rotation.x = -0.58;
    bell.rotation.z = 0.18;
    pipesGroup.add(drone, bell);
  });
  piperRig.group.add(pipesGroup);

  const piper = {
    x: -10,
    z: 4.2,
    yaw: Math.PI / 2,
    vx: 0,
    vz: 0,
    patrolDir: 1 as 1 | -1,
    state: 'playing' as 'playing' | 'fleeing' | 'down',
    panicTimer: 0,
    downTimer: 0,
    panicLevel: 0,
    dodgeSeed: 1,
    justHit: false,
    noFlee: false,
  };
  piperGroup.position.set(piper.x, getRenderedGroundHeight(piper.x, piper.z), piper.z);
  group.add(piperGroup);

  // C-123: tie each figure to its sim record, and add the figures not made by createPedestrian.
  walkers.forEach((w) => registerFigure(w.group, 0.34, w));
  spectators.forEach((sp) => registerFigure(sp.group, 0.34, sp));
  beatConstables.forEach((cop) => registerFigure(cop.group, 0.34, cop));
  registerFigure(piperGroup, 0.36, piper);
  dogs.forEach((dg) => registerFigure(dg.group, 0.38, dg));
  sheepList.forEach((sh) => registerFigure(sh.group, 0.45, sh));
  streetCats.forEach((cat) => registerFigure(cat.group, 0.22, cat));
  streetGeese.forEach((goose) => registerFigure(goose.group, 0.24, goose));

  // Register dynamic actor obstacle slots synced each frame in update()
  const horseObsOffset = obstacles.length;
  idleAnimals.forEach((an, idx) => {
    obstacles.push({ x: an.x, z: an.z, radius: 0.95, kind: 'animal', restitution: 0.72, actorType: 'horse', actorIdx: idx });
    if (an.yawGroup) addBox(obstacles[obstacles.length - 1], ACTOR_BOX_SHAPES.horse, an.yawGroup);
  });
  const dogObsOffset = obstacles.length;
  dogs.forEach((dg, idx) => {
    obstacles.push({ x: dg.x, z: dg.z, radius: 0.42, kind: 'animal', restitution: 0.95, actorType: 'dog', actorIdx: idx });
  });
  const sheepObsOffset = obstacles.length;
  sheepList.forEach((sh, idx) => {
    obstacles.push({ x: sh.x, z: sh.z, radius: 0.48, kind: 'animal', restitution: 0.95, actorType: 'sheep', actorIdx: idx });
  });
  const catObsOffset = obstacles.length;
  streetCats.forEach((cat, idx) => {
    obstacles.push({ x: cat.x, z: cat.z, radius: 0.32, kind: 'animal', restitution: 0.95, actorType: 'cat', actorIdx: idx });
  });
  const gooseObsOffset = obstacles.length;
  streetGeese.forEach((goose, idx) => {
    obstacles.push({ x: goose.x, z: goose.z, radius: 0.32, kind: 'animal', restitution: 0.95, actorType: 'goose', actorIdx: idx });
  });
  const walkerObsOffset = obstacles.length;
  walkers.forEach((w, idx) => {
    obstacles.push({ x: w.x, z: w.z, radius: 0.42, kind: 'pedestrian', restitution: 0.92, actorType: 'walker', actorIdx: idx });
  });
  const specObsIndices: number[] = [];
  spectators.forEach((sp, idx) => {
    if (sp.collidable) {
      specObsIndices.push(obstacles.length);
      obstacles.push({ x: sp.x, z: sp.z, radius: 0.40, kind: 'pedestrian', restitution: 0.92, actorType: 'spectator', actorIdx: idx });
    }
  });
  const copObsOffset = obstacles.length;
  beatConstables.forEach((cop, idx) => {
    obstacles.push({ x: cop.x, z: cop.z, radius: 0.44, kind: 'pedestrian', restitution: 0.92, actorType: 'constable', actorIdx: idx });
  });
  const piperObsIndex = obstacles.length;
  obstacles.push({ x: piper.x, z: piper.z, radius: 0.45, kind: 'pedestrian', restitution: 0.90, actorType: 'piper', actorIdx: 0 });

  tagKind(group, 'people');

  // ---------------------------------------------------------------------------
  // 7. Nocturnal Brown Kiwi & the town's grudge (Pre-Race night; shouting and the constable only, C-089)
  // ---------------------------------------------------------------------------
  const kiwiFeatherMat = track(new THREE.MeshStandardMaterial({ color: 0x4d3423, roughness: 0.92 }));
  const kiwiBillMat = track(new THREE.MeshStandardMaterial({ color: 0xdecbb0, roughness: 0.6 }));
  const kiwiGroup = new THREE.Group();
  kiwiGroup.name = 'nocturnal-kiwi';
  const kiwiBody = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 12, 10)), kiwiFeatherMat);
  kiwiBody.scale.set(0.95, 0.92, 1.32);
  kiwiBody.position.set(0, 0.21, 0);
  const kiwiHead = new THREE.Group();
  kiwiHead.position.set(0, 0.28, 0.21);
  const kiwiSkull = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 10, 8)), kiwiFeatherMat);
  const kiwiBeak = new THREE.Mesh(track(new THREE.ConeGeometry(0.016, 0.28, 7)), kiwiBillMat);
  kiwiBeak.rotation.x = Math.PI * 0.58;
  kiwiBeak.position.set(0, -0.025, 0.16);
  kiwiHead.add(kiwiSkull, kiwiBeak);
  const kiwiLegGeo = track(new THREE.CylinderGeometry(0.015, 0.012, 0.14, 6));
  const kiwiLegs: THREE.Mesh[] = [-0.055, 0.055].map((lx) => {
    const leg = new THREE.Mesh(kiwiLegGeo, kiwiBillMat);
    leg.position.set(lx, 0.07, 0.02);
    kiwiGroup.add(leg);
    return leg;
  });
  kiwiGroup.add(kiwiBody, kiwiHead);
  kiwiGroup.visible = false;
  group.add(kiwiGroup);

  const kiwiState = {
    active: false,
    x: -18,
    z: 2.5,
    yaw: Math.PI / 2,
    dodgeTimer: 0,
    dodgeVx: 0,
    dodgeVz: 0,
    respawnCooldown: 3.0,
    justEscaped: false,
  };
  const initialPersistedGrudge = loadPersistedKiwiGrudge();
  let kiwiGrudgeActive = initialPersistedGrudge.active;
  let arthurTourSuppressGrudge = false;
  // While the grudge is on, a passer-by shouts at the car now and then (no weapons, C-089).
  let grudgeShoutCooldown = 3.2;
  let grudgeShoutFrame = false;
  let grudgeShoutFrameX = 0;
  let grudgeShoutFrameZ = 0;
  let lateRacePressureActive = false;
  let barrelHitFrame = false;
  let barrelHitFrameX = 0;
  let barrelHitFrameZ = 0;

  // ---------------------------------------------------------------------------
  // 8. 1914 North Otago Brewery Horse-Drawn Dray & Pooled Oak Casks (H-010/H-011)
  //    Hauls casks between Thames North & Station Yards—never local hotels.
  // ---------------------------------------------------------------------------
  const brewerySignCanvas = document.createElement('canvas');
  brewerySignCanvas.width = 512;
  brewerySignCanvas.height = 128;
  const bCtx = brewerySignCanvas.getContext('2d')!;
  bCtx.fillStyle = '#243b2a';
  bCtx.fillRect(0, 0, 512, 128);
  bCtx.strokeStyle = '#d4a656';
  bCtx.lineWidth = 6;
  bCtx.strokeRect(8, 8, 496, 112);
  bCtx.fillStyle = '#f3e7cb';
  bCtx.font = 'bold 34px Georgia, serif';
  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  bCtx.fillText('NORTH OTAGO BREWERY', 256, 64);
  const brewerySignTex = track(new THREE.CanvasTexture(brewerySignCanvas));
  brewerySignTex.colorSpace = THREE.SRGBColorSpace;

  const drayRoot = new THREE.Group();
  drayRoot.name = 'north-otago-brewery-dray';
  const drayHorse = charPool.buildHorse(bayHorseHex, true);
  drayHorse.group.position.set(0, 0, 1.82);
  drayRoot.add(drayHorse.group);

  const drayShaftGeo = track(new THREE.BoxGeometry(0.06, 0.06, 2.05));
  [-0.39, 0.39].forEach((sx) => {
    const shaft = new THREE.Mesh(drayShaftGeo, timberCartMat);
    shaft.position.set(sx, 0.96, 1.16);
    drayRoot.add(shaft);
  });

  const draySignMat = track(new THREE.MeshStandardMaterial({ map: brewerySignTex, roughness: 0.65 }));
  const barrelOakMat = texturedCaskMat;
  const drayBed = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.22, 2.48)), timberCartMat);
  drayBed.position.set(0, 0.84, -0.88);
  drayBed.castShadow = true;
  const drayBench = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.14, 0.38)), timberCartMat);
  drayBench.position.set(0, 1.24, 0.12);
  drayBench.castShadow = true;
  const drayFootboard = new THREE.Mesh(track(new THREE.BoxGeometry(1.16, 0.06, 0.28)), timberCartMat);
  drayFootboard.position.set(0, 0.92, 0.48);
  const draySideGeo = track(new THREE.BoxGeometry(0.06, 0.56, 2.38));
  [-0.76, 0.76].forEach((sx) => {
    const side = new THREE.Mesh(draySideGeo, draySignMat);
    side.position.set(sx, 1.18, -0.88);
    side.castShadow = true;
    drayRoot.add(side);
  });

  // Stacked oak casks lashed on timber flatbed
  const cargoCaskGeo = track(new THREE.CylinderGeometry(0.30, 0.32, 0.78, 12));
  [
    [-0.36, 1.24, -0.45],
    [0.36, 1.24, -0.45],
    [-0.36, 1.24, -1.32],
    [0.36, 1.24, -1.32],
  ].forEach(([cx, cy, cz]) => {
    const cask = new THREE.Mesh(cargoCaskGeo, barrelOakMat);
    cask.rotation.x = Math.PI / 2;
    cask.position.set(cx, cy, cz);
    drayRoot.add(cask);
  });

  // Large spoked iron-tyred dray wheels
  const drayRimGeo = track(new THREE.TorusGeometry(0.56, 0.05, 8, 22));
  drayRimGeo.rotateY(Math.PI / 2);
  const draySpokeGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 1.08, 6));
  const breweryDrayWheels: THREE.Group[] = [];
  [-0.88, 0.88].forEach((wx) => {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.61, -0.88);
    wg.add(new THREE.Mesh(drayRimGeo, ironWheelMat));
    for (let sp = 0; sp < 6; sp++) {
      const spoke = new THREE.Mesh(draySpokeGeo, timberCartMat);
      spoke.rotation.x = (sp * Math.PI) / 6;
      wg.add(spoke);
    }
    drayRoot.add(wg);
    breweryDrayWheels.push(wg);
  });

  const breweryDriver = charPool.buildHuman('worker', 6, { seated: true });
  breweryDriver.group.scale.setScalar(0.86);
  breweryDriver.group.position.set(0, 1.27, 0.12);
  breweryDriver.leftArm.rotation.x = -0.52;
  breweryDriver.rightArm.rotation.x = -0.52;
  breweryDriver.leftElbow.rotation.x = -0.68;
  breweryDriver.rightElbow.rotation.x = -0.68;
  drayRoot.add(drayBed, drayBench, drayFootboard, breweryDriver.group);

  // Smooth C1 closed shuttle paths (no sharp reversals):
  // - Pre-Race: Thames North (x=-104, z=-138) <-> Itchen St Railway Yards (x=70, z=-68)
  // - Race: Severn North (x=-146, z=-148) <-> Thames North (x=-104, z=-78), clear of Itchen East barricade
  type ShuttlePiece =
    | { kind: 'straight'; x1: number; z1: number; x2: number; z2: number; len: number; yaw: number }
    /** Along z, easing sideways from x1 to x2. */
    | { kind: 'ease'; x1: number; z1: number; x2: number; z2: number; len: number }
    | { kind: 'arc'; cx: number; cz: number; r: number; ang0: number; dAng: number; turnDir: 1 | -1; len: number };

  const buildShuttle = (pieces: ShuttlePiece[]) => {
    const totalLen = pieces.reduce((acc, p) => acc + p.len, 0);
    return {
      totalLen,
      sample: (s: number) => {
        let d = ((s % totalLen) + totalLen) % totalLen;
        for (let i = 0; i < pieces.length; i++) {
          const p = pieces[i];
          if (d <= p.len || i === pieces.length - 1) {
            const u = Math.min(1, Math.max(0, d / p.len));
            if (p.kind === 'straight') {
              return {
                x: p.x1 + (p.x2 - p.x1) * u,
                z: p.z1 + (p.z2 - p.z1) * u,
                yaw: p.yaw,
              };
            }
            if (p.kind === 'ease') {
              const dz = p.z2 - p.z1;
              const slope = ((p.x2 - p.x1) * 6 * u * (1 - u)) / Math.abs(dz);
              return { x: p.x1 + (p.x2 - p.x1) * u * u * (3 - 2 * u), z: p.z1 + dz * u, yaw: Math.atan2(slope, Math.sign(dz)) };
            }
            const ang = p.ang0 + p.dAng * u;
            const x = p.cx + Math.cos(ang) * p.r;
            const z = p.cz + Math.sin(ang) * p.r;
            const tx = -Math.sin(ang) * p.turnDir;
            const tz = Math.cos(ang) * p.turnDir;
            return { x, z, yaw: Math.atan2(tx, tz) };
          }
          d -= p.len;
        }
        return { x: -101, z: -122, yaw: 0 };
      },
    };
  };

  // Pre-Race L-shuttle: (-104,-122) -> (-104,-68) -> (70,-68), left-lane offset 3.0m. C-065: it turns round south of the
  // Troopers' Memorial (z -134), clear of the queue at the level crossing.
  const preRaceBreweryShuttle = buildShuttle([
    { kind: 'straight', x1: -101, z1: -122, x2: -101, z2: -76, len: 46, yaw: 0 },
    { kind: 'arc', cx: -96, cz: -76, r: 5.0, ang0: Math.PI, dAng: -Math.PI / 2, turnDir: -1, len: 5.0 * (Math.PI / 2) },
    { kind: 'straight', x1: -96, z1: -71, x2: 70, z2: -71, len: 166, yaw: Math.PI / 2 },
    { kind: 'arc', cx: 70, cz: -68, r: 3.0, ang0: -Math.PI / 2, dAng: Math.PI, turnDir: 1, len: 3.0 * Math.PI },
    { kind: 'straight', x1: 70, z1: -65, x2: -96, z2: -65, len: 166, yaw: -Math.PI / 2 },
    { kind: 'arc', cx: -96, cz: -76, r: 11.0, ang0: Math.PI / 2, dAng: Math.PI / 2, turnDir: 1, len: 11.0 * (Math.PI / 2) },
    { kind: 'straight', x1: -107, z1: -76, x2: -107, z2: -122, len: 46, yaw: Math.PI },
    { kind: 'arc', cx: -104, cz: -122, r: 3.0, ang0: Math.PI, dAng: Math.PI, turnDir: 1, len: 3.0 * Math.PI },
  ]);

  // Race L-shuttle: (-146,-148) -> (-104,-148) -> (-104,-78), left-lane offset 3.0m (stays clear of Itchen East barricade).
  // C-065: 4.2 m from the middle beside the memorial, easing back to 3 m before the level crossing.
  const raceBreweryShuttle = buildShuttle([
    { kind: 'straight', x1: -146, z1: -151, x2: -110.8, z2: -151, len: 35.2, yaw: Math.PI / 2 },
    { kind: 'arc', cx: -110.8, cz: -140, r: 11.0, ang0: -Math.PI / 2, dAng: Math.PI / 2, turnDir: 1, len: 11.0 * (Math.PI / 2) },
    { kind: 'straight', x1: -99.8, z1: -140, x2: -99.8, z2: -128, len: 12, yaw: 0 },
    { kind: 'ease', x1: -99.8, z1: -128, x2: -101, z2: -115, len: 13 },
    { kind: 'straight', x1: -101, z1: -115, x2: -101, z2: -78, len: 37, yaw: 0 },
    { kind: 'arc', cx: -104, cz: -78, r: 3.0, ang0: 0, dAng: Math.PI, turnDir: 1, len: 3.0 * Math.PI },
    { kind: 'straight', x1: -107, z1: -78, x2: -107, z2: -115, len: 37, yaw: Math.PI },
    { kind: 'ease', x1: -107, z1: -115, x2: -108.2, z2: -128, len: 13 },
    { kind: 'straight', x1: -108.2, z1: -128, x2: -108.2, z2: -140, len: 12, yaw: Math.PI },
    { kind: 'arc', cx: -113.2, cz: -140, r: 5.0, ang0: 0, dAng: -Math.PI / 2, turnDir: -1, len: 5.0 * (Math.PI / 2) },
    { kind: 'straight', x1: -113.2, z1: -145, x2: -146, z2: -145, len: 32.8, yaw: -Math.PI / 2 },
    { kind: 'arc', cx: -146, cz: -148, r: 3.0, ang0: Math.PI / 2, dAng: Math.PI, turnDir: 1, len: 3.0 * Math.PI },
  ]);
  /** Where the dray starts on its route: just south of the memorial in Pre-Race, at the Severn Street end in the Race. */
  const BREWERY_START_M = 4;
  /** C-065: the strip beside the memorial holds one vehicle. Going north in the Race the dray waits here until it is free. */
  const BREWERY_WAIT_Z = -113;

  const activeBreweryShuttle = () => (currentTrialMode === 'race' ? raceBreweryShuttle : preRaceBreweryShuttle);
  const drayStartPos = activeBreweryShuttle().sample(BREWERY_START_M);
  const bStartPose = computeDrayGrounding(drayStartPos.x, drayStartPos.z, drayStartPos.yaw, 1.82);
  drayRoot.rotation.order = 'YXZ';
  drayRoot.position.set(drayStartPos.x, bStartPose.y, drayStartPos.z);
  drayRoot.rotation.y = drayStartPos.yaw;
  drayRoot.rotation.x = bStartPose.rotX;
  drayRoot.rotation.z = bStartPose.rotZ;
  group.add(drayRoot);

  const breweryDray = {
    id: 'dray-brewery',
    name: 'North Otago Brewery Dray',
    group: drayRoot,
    horseLegs: drayHorse.legPivots,
    horseKnees: drayHorse.kneePivots,
    cartWheels: breweryDrayWheels,
    head: drayHorse.headPivot,
    tail: drayHorse.tailPivot,
    shuttleDist: BREWERY_START_M,
    speedMps: 3.1,
    curSpeedMps: 3.1,
    x: drayStartPos.x,
    z: drayStartPos.z,
    yaw: drayStartPos.yaw,
    dropCooldown: 2.8,
  };
  const breweryObsIndex = obstacles.length;
  /** The player's car as the brewery dray sees it in the queue at a closed crossing (C-026). */
  const playerAsQueue = [{ x: -9999, z: -9999, radius: 1.7 }];
  obstacles.push({
    x: breweryDray.x,
    z: breweryDray.z,
    radius: 1.75,
    kind: 'vehicle',
    restitution: 0.42,
    vx: 0,
    vz: 0,
  });
  addBox(obstacles[breweryObsIndex], ACTOR_BOX_SHAPES.dray, drayRoot);

  // Pooled 5 rolling wooden export casks occasionally jarred off the North Otago Brewery dray
  const rollBarrelBodyGeo = track(new THREE.CylinderGeometry(0.34, 0.36, 0.72, 14));
  rollBarrelBodyGeo.rotateZ(Math.PI / 2);
  const rollBarrelHoopGeo = track(new THREE.CylinderGeometry(0.365, 0.365, 0.06, 14));
  rollBarrelHoopGeo.rotateZ(Math.PI / 2);
  interface RollingOakCask {
    group: THREE.Group;
    rollMesh: THREE.Group;
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    age: number;
    obsIndex: number;
  }
  const beerBarrels: RollingOakCask[] = [];
  for (let i = 0; i < 5; i++) {
    const bg = new THREE.Group();
    const rollMesh = new THREE.Group();
    const cask = new THREE.Mesh(rollBarrelBodyGeo, barrelOakMat);
    cask.castShadow = true;
    const h1 = new THREE.Mesh(rollBarrelHoopGeo, ironWheelMat);
    h1.position.x = -0.22;
    const h2 = new THREE.Mesh(rollBarrelHoopGeo, ironWheelMat);
    h2.position.x = 0.22;
    rollMesh.add(cask, h1, h2);
    bg.add(rollMesh);
    bg.visible = false;
    group.add(bg);
    const obsIdx = obstacles.length;
    obstacles.push({
      x: -9999,
      z: -9999,
      radius: 0,
      kind: 'prop',
      restitution: 0.88,
      vx: 0,
      vz: 0,
      actorType: 'barrel',
      actorIdx: i,
    });
    beerBarrels.push({
      group: bg,
      rollMesh,
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      age: 0,
      obsIndex: obsIdx,
    });
  }

  tagKind(group, 'horse drays');

  // ---------------------------------------------------------------------------
  // 9. Race-Mode Official Start Grid: 5 Articulated Racing Animals + Race Marshal
  // ---------------------------------------------------------------------------
  const raceSashMat = track(new THREE.MeshStandardMaterial({ color: 0xa62c2b, roughness: 0.72 }));
  const raceNumberPlateMat = track(new THREE.MeshStandardMaterial({ color: 0xf5ecd6, roughness: 0.65 }));

  const addRacingSash = (
    parent: THREE.Group,
    sx: number,
    sy: number,
    sz: number,
    py: number,
    pz: number
  ) => {
    const sash = new THREE.Mesh(track(new THREE.BoxGeometry(sx, sy, sz)), raceSashMat);
    sash.position.set(0, py, pz);
    const plate = new THREE.Mesh(track(new THREE.BoxGeometry(sx + 0.014, sy * 0.74, sz * 0.64)), raceNumberPlateMat);
    plate.position.set(0, py, pz);
    parent.add(sash, plate);
  };

  const raceAnimals: RaceAnimalRacer[] = [];
  const raceAnimalSpecs: {
    id: string;
    name: string;
    species: RaceAnimalRacer['species'];
    gridProgress: number;
    gridLane: number;
    speedMps: number;
    radius: number;
  }[] = [
    {
      id: 'race-horse',
      name: 'Barnaby the Bay Horse',
      species: 'horse',
      gridProgress: 44.6,
      gridLane: -4.1,
      speedMps: 7.75,
      radius: 0.88,
    },
    {
      id: 'race-sheep',
      name: 'Merino Prize Ewe',
      species: 'sheep',
      gridProgress: 44.6,
      gridLane: 1.55,
      speedMps: 6.65,
      radius: 0.48,
    },
    {
      id: 'race-dog',
      name: 'Shep the Farm Collie',
      species: 'dog',
      gridProgress: 44.6,
      gridLane: 4.0,
      speedMps: 7.25,
      radius: 0.44,
    },
    {
      id: 'race-goose',
      name: 'Sumpter Wharf Goose',
      species: 'goose',
      gridProgress: 48.6,
      gridLane: -1.35,
      speedMps: 6.35,
      radius: 0.36,
    },
    {
      id: 'race-cat',
      name: 'Harbour Street Cat',
      species: 'cat',
      gridProgress: 48.6,
      gridLane: 1.35,
      speedMps: 6.5,
      radius: 0.34,
    },
  ];

  raceAnimalSpecs.forEach((spec, idx) => {
    let aGroup: THREE.Group;
    let headPivot: THREE.Object3D | undefined;
    let tailPivot: THREE.Object3D | undefined;
    let legPivots: THREE.Object3D[] | undefined;
    let kneePivots: THREE.Object3D[] | undefined;
    let leftWing: THREE.Object3D | undefined;
    let rightWing: THREE.Object3D | undefined;
    let neck: THREE.Object3D | undefined;

    if (spec.species === 'horse') {
      const rig = charPool.buildHorse(0x6d3b22, false);
      aGroup = rig.group;
      headPivot = rig.headPivot;
      tailPivot = rig.tailPivot;
      legPivots = rig.legPivots;
      kneePivots = rig.kneePivots;
      addRacingSash(aGroup, 0.66, 0.56, 0.36, 1.38, 0.05);
    } else if (spec.species === 'sheep') {
      const rig = charPool.buildSheep({ withHorns: false, hasRibbon: true });
      aGroup = rig.group;
      headPivot = rig.headPivot;
      tailPivot = rig.tailPivot;
      legPivots = rig.legPivots;
      kneePivots = rig.kneePivots;
      addRacingSash(aGroup, 0.44, 0.36, 0.22, 0.66, 0.02);
    } else if (spec.species === 'dog') {
      const rig = charPool.buildCollie(2);
      aGroup = rig.group;
      headPivot = rig.headPivot;
      tailPivot = rig.tailPivot;
      legPivots = rig.legPivots;
      kneePivots = rig.kneePivots;
      addRacingSash(aGroup, 0.28, 0.24, 0.16, 0.48, 0.02);
    } else if (spec.species === 'goose') {
      const rig = buildGoose();
      aGroup = rig.group;
      leftWing = rig.leftWing;
      rightWing = rig.rightWing;
      neck = rig.neck;
      aGroup.scale.setScalar(1.25);
      addRacingSash(aGroup, 0.28, 0.15, 0.14, 0.35, 0.0);
    } else {
      const rig = buildCat(catMats[0]);
      aGroup = rig.group;
      tailPivot = rig.tail;
      aGroup.scale.setScalar(1.3);
      addRacingSash(aGroup, 0.21, 0.14, 0.12, 0.18, 0.0);
    }

    aGroup.name = `race-racer-${spec.species}`;
    const pos = sampleCircuitLoop(spec.gridProgress, spec.gridLane);
    aGroup.position.set(pos.x, getRenderedGroundHeight(pos.x, pos.z), pos.z);
    aGroup.rotation.y = pos.yaw;
    aGroup.visible = false;
    group.add(aGroup);

    const obsIdx = obstacles.length;
    obstacles.push({
      x: pos.x,
      z: pos.z,
      radius: 0, // Active only in Race mode
      kind: 'animal',
      restitution: 0.92,
      vx: 0,
      vz: 0,
      actorType: 'race-animal',
      actorIdx: idx,
    });

    raceAnimals.push({
      id: spec.id,
      name: spec.name,
      species: spec.species,
      group: aGroup,
      headPivot,
      tailPivot,
      legPivots,
      kneePivots,
      leftWing,
      rightWing,
      neck,
      progress: spec.gridProgress,
      totalDist: spec.gridProgress,
      speedMps: spec.speedMps,
      curSpeedMps: spec.speedMps,
      laneOffset: spec.gridLane,
      baseLaneOffset: spec.gridLane,
      curLaneOffset: spec.gridLane,
      gridProgress: spec.gridProgress,
      gridLane: spec.gridLane,
      x: pos.x,
      z: pos.z,
      yaw: pos.yaw,
      radius: spec.radius,
      hitTimer: 0,
      phase: idx * 1.45,
      obsIndex: obsIdx,
      isYielding: false,
      lowSpeedSec: 0,
      stalledFrames: 0,
      maxStalledFrames: 0,
    });
  });

  // Edwardian Race Marshal kerbside by the Start / Finish banner with animated checkered starting flag
  const raceMarshalRig = charPool.buildHuman('gentleman', 2);
  const marshalGroup = raceMarshalRig.group;
  marshalGroup.name = 'race-start-marshal';
  registerFigure(marshalGroup, 0.34);
  const marshalX = -53.2;
  const marshalZ = -6.7;
  marshalGroup.position.set(marshalX, getRenderedGroundHeight(marshalX, marshalZ), marshalZ);
  marshalGroup.rotation.y = 0; // Facing south (+Z) across the start grid
  addFootDisc(marshalGroup);

  // Brass-staffed checkered starting flag attached to marshal's right arm
  const flagCanvas = document.createElement('canvas');
  flagCanvas.width = 128;
  flagCanvas.height = 96;
  const fCtx = flagCanvas.getContext('2d')!;
  const sq = 32;
  for (let fy = 0; fy < 3; fy++) {
    for (let fx = 0; fx < 4; fx++) {
      fCtx.fillStyle = (fx + fy) % 2 === 0 ? '#f4efe6' : '#1b1815';
      fCtx.fillRect(fx * sq, fy * sq, sq, sq);
    }
  }
  fCtx.strokeStyle = '#c89b42';
  fCtx.lineWidth = 4;
  fCtx.strokeRect(2, 2, 124, 92);
  const flagTex = track(new THREE.CanvasTexture(flagCanvas));
  flagTex.colorSpace = THREE.SRGBColorSpace;
  const flagMat = track(
    new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.72, side: THREE.DoubleSide })
  );
  const marshalFlagPivot = new THREE.Group();
  marshalFlagPivot.position.set(0.0, -0.24, 0.04);
  const flagStaff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.016, 1.05, 6)), brassMat);
  flagStaff.position.set(0, 0.45, 0);
  const flagCloth = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.4, 0.015)), flagMat);
  flagCloth.position.set(0.28, 0.76, 0);
  marshalFlagPivot.add(flagStaff, flagCloth);
  raceMarshalRig.rightElbow.add(marshalFlagPivot);
  marshalGroup.visible = false;
  group.add(marshalGroup);

  tagKind(group, 'race start');

  // Race Start Grid, Countdown Hold & Per-Race ~50% Front-Runner Catch-Up State
  let raceHeldOnGrid = false;
  let flagDropTarget = 0;
  let flagDropSmooth = 0;
  let raceElapsedSec = 0;
  let playerCrossedStartLine = false;
  let challengerIds = new Set<string>(['car-roadster', 'bike-finlayson', 'race-horse']);
  let challengerSurgeBias = 1.03;

  syncRaceActorVisibility = (mode: TrialMode) => {
    const isRace = mode === 'race';
    marshalGroup.visible = isRace;
    for (let i = 0; i < raceAnimals.length; i++) {
      const ra = raceAnimals[i];
      ra.group.visible = isRace;
      obstacles[ra.obsIndex].radius = isRace ? ra.radius : 0;
    }
    if (!isRace) {
      raceHeldOnGrid = false;
      playerCrossedStartLine = false;
      for (let i = 0; i < beerBarrels.length; i++) {
        beerBarrels[i].active = false;
        beerBarrels[i].group.visible = false;
        obstacles[beerBarrels[i].obsIndex].radius = 0;
      }
    }
  };
  syncRaceActorVisibility(currentTrialMode);

  const getPlayerRaceProgress = (px: number, pz: number, playerLap: number) => {
    const proj = projectToCircuitLoop(px, pz);
    let relDist = proj.dist - 48;
    const preStartLap1 = playerLap <= 1 && !playerCrossedStartLine && relDist < 0 && relDist > -45;
    const finishCircleNewLap = playerLap >= 2 && relDist < 0 && relDist > -14;
    if (relDist < 0 && !preStartLap1 && !finishCircleNewLap) {
      relDist += TOTAL_CIRCUIT_LEN;
    }
    const cumDist = (playerLap - 1) * TOTAL_CIRCUIT_LEN + relDist;
    const normProg = Math.max(0, relDist) / TOTAL_CIRCUIT_LEN;
    return { proj, relDist, cumDist, normProg };
  };

  const computeRaceStandings = (px: number, pz: number, playerLap: number): RaceStandingEntry[] => {
    const { cumDist: playerCumulative } = getPlayerRaceProgress(px, pz, playerLap);

    const raw: {
      id: string;
      name: string;
      category: RaceEntrantCategory;
      cumDist: number;
      isPlayer: boolean;
      x: number;
      z: number;
    }[] = [
      {
        id: 'player',
        name: 'You (1914 Ford Model T)',
        category: 'player',
        cumDist: playerCumulative,
        isPlayer: true,
        x: px,
        z: pz,
      },
    ];

    for (let i = 0; i < movingCars.length; i++) {
      const mc = movingCars[i];
      raw.push({
        id: mc.id,
        name: mc.name,
        category: 'car',
        cumDist: mc.totalDist - 48,
        isPlayer: false,
        x: mc.x,
        z: mc.z,
      });
    }

    if (currentTrialMode === 'race') {
      for (let i = 0; i < movingCyclists.length; i++) {
        const cyc = movingCyclists[i];
        raw.push({
          id: cyc.id,
          name: cyc.name,
          category: 'bicycle',
          cumDist: cyc.totalDist - 48,
          isPlayer: false,
          x: cyc.x,
          z: cyc.z,
        });
      }
      for (let i = 0; i < raceAnimals.length; i++) {
        const ra = raceAnimals[i];
        raw.push({
          id: ra.id,
          name: ra.name,
          category: 'animal',
          cumDist: ra.totalDist - 48,
          isPlayer: false,
          x: ra.x,
          z: ra.z,
        });
      }
    }

    raw.sort((a, b) => b.cumDist - a.cumDist);
    const leaderDist = raw[0]?.cumDist ?? 0;
    return raw.map((entry, idx) => ({
      id: entry.id,
      name: entry.name,
      category: entry.category,
      rank: idx + 1,
      gapMeters: Math.max(0, Math.round(leaderDist - entry.cumDist)),
      isPlayer: entry.isPlayer,
      x: entry.x,
      z: entry.z,
    }));
  };

  const stageRaceGridInternal = () => {
    raceHeldOnGrid = true;
    flagDropTarget = 0;
    flagDropSmooth = 0;
    raceElapsedSec = 0;
    playerCrossedStartLine = false;

    // Roll 3 final-sprint challengers per race (1 car, 1 cyclist, 1 speedy animal)
    // and a pace bias centered so a front-running player faces ~50% winning odds.
    const carPick = movingCars[Math.floor(simRng.next() * movingCars.length)].id;
    const midPool = [movingCyclists[0].id, movingCyclists[1].id];
    const midPick = midPool[Math.floor(simRng.next() * midPool.length)];
    const animalPick = raceAnimals[Math.floor(simRng.next() * raceAnimals.length)].id;
    challengerIds = new Set<string>([carPick, midPick, animalPick]);
    challengerSurgeBias = 0.96 + simRng.next() * 0.13; // ~0.96..1.09 (~50% beat-the-player split)

    // Clear any grain dray away from the start grid zone
    for (let i = 0; i < movingDrays.length; i++) {
      const md = movingDrays[i];
      if (md.progress < 90 || md.progress > TOTAL_CIRCUIT_LEN - 25) {
        md.progress = 185 + i * 95;
      }
    }

    // Reset all rolling oak casks
    for (let i = 0; i < beerBarrels.length; i++) {
      beerBarrels[i].active = false;
      beerBarrels[i].group.visible = false;
      obstacles[beerBarrels[i].obsIndex].radius = 0;
    }

    // Stage Row 3: 3 Rival Touring Cars
    const obsOffsetInit = movingDrays.length + parkedCarSpecs.length;
    for (let i = 0; i < movingCars.length; i++) {
      const mc = movingCars[i];
      mc.progress = mc.gridProgress;
      mc.totalDist = mc.gridProgress;
      mc.curLaneOffset = mc.gridLane;
      mc.curSpeedMps = 0;
      mc.isYielding = false;
      mc.lowSpeedSec = 0;
      mc.stalledFrames = 0;
      mc.maxStalledFrames = 0;
      const pos = sampleCircuitLoop(mc.progress, mc.curLaneOffset);
      mc.x = pos.x;
      mc.z = pos.z;
      mc.yaw = pos.yaw;
      const cPose = computeCarGrounding(pos.x, pos.z, pos.yaw);
      mc.group.rotation.order = 'YXZ';
      mc.group.position.set(pos.x, cPose.y, pos.z);
      mc.group.rotation.set(cPose.rotX, pos.yaw, cPose.rotZ);
      obstacles[obsOffsetInit + i].x = pos.x;
      obstacles[obsOffsetInit + i].z = pos.z;
      obstacles[obsOffsetInit + i].vx = 0;
      obstacles[obsOffsetInit + i].vz = 0;
    }

    // Reset North Otago Brewery Dray onto its northern freight shuttle (clear of start grid)
    breweryDray.shuttleDist = 28;
    breweryDray.curSpeedMps = breweryDray.speedMps;
    breweryDray.dropCooldown = 3.2;
    {
      const vPos = raceBreweryShuttle.sample(breweryDray.shuttleDist);
      breweryDray.x = vPos.x;
      breweryDray.z = vPos.z;
      breweryDray.yaw = vPos.yaw;
      const bPose = computeDrayGrounding(vPos.x, vPos.z, vPos.yaw, 1.82);
      breweryDray.group.rotation.order = 'YXZ';
      breweryDray.group.position.set(vPos.x, bPose.y, vPos.z);
      breweryDray.group.rotation.set(bPose.rotX, vPos.yaw, bPose.rotZ);
      obstacles[breweryObsIndex].x = vPos.x;
      obstacles[breweryObsIndex].z = vPos.z;
      obstacles[breweryObsIndex].vx = 0;
      obstacles[breweryObsIndex].vz = 0;
    }

    // Stage Row 1 Flanks: 2 Edwardian Bicycles
    const cycOffsetInit = obsOffsetInit + movingCars.length;
    for (let i = 0; i < movingCyclists.length; i++) {
      const cyc = movingCyclists[i];
      cyc.progress = cyc.gridProgress;
      cyc.totalDist = cyc.gridProgress;
      cyc.curLaneOffset = cyc.gridLane;
      cyc.curSpeedMps = 0;
      cyc.hitTimer = 0;
      cyc.isYielding = false;
      cyc.lowSpeedSec = 0;
      cyc.stalledFrames = 0;
      cyc.maxStalledFrames = 0;
      const pos = sampleCircuitLoop(cyc.progress, cyc.curLaneOffset);
      cyc.x = pos.x;
      cyc.z = pos.z;
      cyc.yaw = pos.yaw;
      cyc.group.position.set(pos.x, getRenderedGroundHeight(pos.x, pos.z), pos.z);
      cyc.group.rotation.set(0, pos.yaw, 0);
      obstacles[cycOffsetInit + i].x = pos.x;
      obstacles[cycOffsetInit + i].z = pos.z;
      obstacles[cycOffsetInit + i].vx = 0;
      obstacles[cycOffsetInit + i].vz = 0;
    }

    // Stage Row 1 & Row 2: 5 Articulated Racing Animals (Horse, Sheep, Dog, Goose, Cat)
    for (let i = 0; i < raceAnimals.length; i++) {
      const ra = raceAnimals[i];
      ra.progress = ra.gridProgress;
      ra.totalDist = ra.gridProgress;
      ra.curLaneOffset = ra.gridLane;
      ra.curSpeedMps = 0;
      ra.hitTimer = 0;
      ra.isYielding = false;
      ra.lowSpeedSec = 0;
      ra.stalledFrames = 0;
      ra.maxStalledFrames = 0;
      const pos = sampleCircuitLoop(ra.progress, ra.curLaneOffset);
      ra.x = pos.x;
      ra.z = pos.z;
      ra.yaw = pos.yaw;
      ra.group.position.set(pos.x, getRenderedGroundHeight(pos.x, pos.z), pos.z);
      ra.group.rotation.set(0, pos.yaw, 0);
      ra.group.visible = true;
      obstacles[ra.obsIndex].x = pos.x;
      obstacles[ra.obsIndex].z = pos.z;
      obstacles[ra.obsIndex].radius = ra.radius;
      obstacles[ra.obsIndex].vx = 0;
      obstacles[ra.obsIndex].vz = 0;
    }

    marshalGroup.visible = true;
  };

  /**
   * C-123: no figure stands inside the car. Runs after every actor has moved this frame: any person or
   * animal whose body would overlap the car's body (carFootprint.ts) is placed just outside it, on the
   * nearest side, and its sim record follows so the collision step agrees with the picture. Figures
   * parented inside another group (blockade crowds, the bandstand band) sit behind solid colliders and
   * are left alone.
   */
  /** A spot is free when no wall, post or tree guard stands there (terrain.ts, propColliders.ts). */
  const figureSpotIsFree = (x: number, z: number, r: number): boolean => {
    const walls = getActiveWorldColliders(currentTrialMode);
    for (let i = 0; i < walls.length; i++) {
      const b = walls[i];
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return false;
    }
    const near = getStaticPropCollidersNear(x, z, r + 0.6);
    for (let i = 0; i < near.length; i++) {
      const c = near[i];
      if (Math.hypot(c.x - x, c.z - z) < c.radius + r) return false;
    }
    return true;
  };
  /** U-063: the last landing spot chosen for the knocked-down piper (QA telemetry). */
  let lastPiperFall: FallSpot | null = null;
  /**
   * Keep-out leaves a figure a few centimetres outside the contact radius (a walker 0.46 m against 0.42 m), so
   * how far the car comes between two looks at it decides whether it brushes someone aside or hits them. It
   * looks every 1/60 s, not every tick: a person is hit from about 5 mph, as it has always played.
   */
  const keepOutCar: CarPose = { x: 0, z: 0, yaw: 0 };
  let sinceKeepOut60 = 1;
  const applyCarKeepOut = (car: CarPose) => {
    for (let i = 0; i < standingFigures.length; i++) {
      const f = standingFigures[i];
      const g = f.group;
      if (g.parent !== group || !g.visible) continue;
      const gx = g.position.x;
      const gz = g.position.z;
      if (Math.abs(gx - car.x) > 3 || Math.abs(gz - car.z) > 3) continue;
      const k = keepFigureOutsideCar(gx, gz, f.radius, car, undefined, undefined, figureSpotIsFree);
      if (!k.moved) continue;
      g.position.set(k.x, getRenderedGroundHeight(k.x, k.z) + (g.position.y - getRenderedGroundHeight(gx, gz)), k.z);
      if (f.actor) {
        f.actor.x = k.x;
        f.actor.z = k.z;
      }
    }
  };

  // C-097: what the street sound follows. The race horse's legs run on the clock, so it brings no phase of its own.
  const sounding = (kind: StreetEmitter['kind'], load?: number) =>
    <T extends { group: THREE.Group; x: number; z: number; curSpeedMps: number }>(who: T) =>
      ({ who, e: { key: who, kind, x: who.x, z: who.z, speedMps: 0, load } as StreetEmitter });
  const soundings = [
    ...movingDrays.map(sounding('cart')),
    sounding('cart', 1.25)(breweryDray),
    ...movingCyclists.map(sounding('bicycle')),
    ...raceAnimals.filter((ra) => ra.species === 'horse').map(sounding('horse')),
  ];
  const streetEmitters = (): StreetEmitter[] => {
    const out: StreetEmitter[] = [];
    for (const { who, e } of soundings) {
      if (!who.group.visible) continue;
      e.x = who.x;
      e.z = who.z;
      e.speedMps = who.curSpeedMps;
      if (e.kind === 'cart') e.phase = pivotPhaseOf(who);
      out.push(e);
    }
    return out;
  };

  return {
    group,
    beginFrame: () => {
      kiwiState.justEscaped = false;
      grudgeShoutFrame = false;
      barrelHitFrame = false;
      piper.justHit = false;
    },
    update: (
      dt: number,
      elapsed: number,
      windMps: number,
      lightsOn: boolean,
      player?: PlayerTrafficContext
    ) => {
      const per60 = updatesAt60Hz(dt);
      const crossings = player?.crossings ?? [];
      const anyCrossingClosed = crossings.some((c) => c.closed);
      keeper.update(
        dt,
        elapsed,
        crossings.some((c) => c.id === 'thames' && c.closed),
        player?.nightFactor ?? 0,
        getRenderedGroundHeight
      );
      obstacles[keeperObsIndex].x = keeper.x;
      obstacles[keeperObsIndex].z = keeper.z;
      // Animate cheering, conversing & watching citizens (plus solid collision recoil recovery)
      for (let i = 0; i < spectators.length; i++) {
        const sp = spectators[i];
        if (sp.stumbleTimer > 0) {
          sp.stumbleTimer = Math.max(0, sp.stumbleTimer - dt);
        }
        sp.knockX += sp.knockVx * dt;
        sp.knockZ += sp.knockVz * dt;
        sp.knockVx = THREE.MathUtils.damp(sp.knockVx, 0, 5.5, dt);
        sp.knockVz = THREE.MathUtils.damp(sp.knockVz, 0, 5.5, dt);
        if (sp.stumbleTimer <= 0) {
          sp.knockX = THREE.MathUtils.damp(sp.knockX, 0, 2.5, dt);
          sp.knockZ = THREE.MathUtils.damp(sp.knockZ, 0, 2.5, dt);
        }
        if (sp.collidable) {
          sp.x = sp.baseX + sp.knockX;
          sp.z = sp.baseZ + sp.knockZ;
          const sy = getRenderedGroundHeight(sp.x, sp.z);
          sp.group.position.set(sp.x, sy, sp.z);
          sp.group.rotation.z = THREE.MathUtils.damp(
            sp.group.rotation.z,
            sp.stumbleTimer > 0 ? Math.sin(elapsed * 16 + sp.phase) * 0.25 : 0,
            8,
            dt
          );
        }

        if (sp.stumbleTimer > 0) {
          sp.arms[0].rotation.x = -1.8 + Math.sin(elapsed * 12 + sp.phase) * 0.45;
          sp.arms[1].rotation.x = -1.6 + Math.cos(elapsed * 12 + sp.phase) * 0.45;
          sp.elbows[0].rotation.x = -0.35;
          sp.elbows[1].rotation.x = -0.35;
        } else if (sp.mode === 'cheering') {
          sp.arms[0].rotation.x = -2.0 + Math.sin(elapsed * 4.8 + sp.phase) * 0.42;
          sp.elbows[0].rotation.x = -0.35 + Math.cos(elapsed * 4.8 + sp.phase) * 0.18;
          sp.arms[1].rotation.x = -0.35 + Math.cos(elapsed * 3.2 + sp.phase) * 0.18;
          sp.elbows[1].rotation.x = -0.25;
          sp.head.rotation.y = Math.sin(elapsed * 1.8 + sp.phase) * 0.16;
        } else if (sp.mode === 'discussing') {
          sp.arms[0].rotation.x = -0.65 + Math.sin(elapsed * 3.8 + sp.phase) * 0.25;
          sp.arms[0].rotation.z = -0.18 + Math.cos(elapsed * 2.6 + sp.phase) * 0.12;
          sp.elbows[0].rotation.x = -0.68 + Math.sin(elapsed * 3.8 + sp.phase) * 0.15;
          sp.arms[1].rotation.x = -0.35 + Math.cos(elapsed * 2.9 + sp.phase) * 0.2;
          sp.elbows[1].rotation.x = -0.45;
          sp.head.rotation.x = Math.sin(elapsed * 2.4 + sp.phase) * 0.14;
          sp.head.rotation.y = Math.sin(elapsed * 1.5 + sp.phase * 1.3) * 0.28;
        } else {
          sp.arms[0].rotation.x = Math.sin(elapsed * 1.4 + sp.phase) * 0.08;
          sp.elbows[0].rotation.x = -0.15;
          sp.arms[1].rotation.x = -Math.sin(elapsed * 1.4 + sp.phase) * 0.08;
          sp.elbows[1].rotation.x = -0.15;
          sp.head.rotation.y = Math.sin(elapsed * 0.9 + sp.phase) * 0.24;
        }
      }

      const pX = player?.x ?? -9999;
      const pZ = player?.z ?? -9999;
      const pYaw = player?.yaw ?? 0;
      const pSpeed = player?.speedMps ?? 0;
      const badDrive = player?.badDrivingIntensity ?? 0;
      const hornFired = player?.hornJustFired ?? false;
      const nightFactor = player?.nightFactor ?? 0;
      const playerLap = player?.lapCount ?? 1;
      if (player?.trialMode && player.trialMode !== currentTrialMode) {
        applyTrialModeToBlockades(player.trialMode);
      }
      const activeColliders = getActiveWorldColliders(currentTrialMode);

      // Compute player circuit progress, lateral lane offset & late-race front-runner pressure
      const playerProg = player
        ? getPlayerRaceProgress(pX, pZ, playerLap)
        : { proj: { dist: 0, laneOffset: 0 }, relDist: 0, cumDist: 0, normProg: 0 };
      const playerSegDist = playerProg.proj.dist;
      const playerLaneOffset = THREE.MathUtils.clamp(playerProg.proj.laneOffset, -4.3, 4.3);
      const rawRelFromLine = playerSegDist - 48;
      if (
        currentTrialMode === 'race' &&
        !raceHeldOnGrid &&
        player &&
        (playerLap >= 2 || (rawRelFromLine >= 0 && rawRelFromLine < TOTAL_CIRCUIT_LEN * 0.5))
      ) {
        playerCrossedStartLine = true;
      }
      const playerNormProg = playerProg.normProg;
      const playerCumDist = playerProg.cumDist;
      if (currentTrialMode === 'race' && !raceHeldOnGrid) {
        raceElapsedSec += dt;
      }
      // Check if player is leading (1st or 2nd) past 56% of the lap to unleash the ~50% win-odds final sprint
      let aheadCount = 0;
      if (currentTrialMode === 'race') {
        for (let i = 0; i < movingCars.length; i++) if (movingCars[i].totalDist - 48 > playerCumDist) aheadCount++;
        for (let i = 0; i < movingCyclists.length; i++) if (movingCyclists[i].totalDist - 48 > playerCumDist) aheadCount++;
        for (let i = 0; i < raceAnimals.length; i++) if (raceAnimals[i].totalDist - 48 > playerCumDist) aheadCount++;
      }
      const playerRankApprox = aheadCount + 1;
      lateRacePressureActive =
        currentTrialMode === 'race' &&
        !raceHeldOnGrid &&
        raceElapsedSec > 6 &&
        (playerLap >= 2 || playerNormProg > 0.56) &&
        playerRankApprox <= 3;

      // Animate Edwardian Race Marshal starting flag
      if (marshalGroup.visible) {
        flagDropSmooth = THREE.MathUtils.damp(flagDropSmooth, flagDropTarget, 9.5, dt);
        const wave = raceHeldOnGrid ? Math.sin(elapsed * 9.5) * 0.14 : Math.sin(elapsed * 4.2) * 0.06;
        raceMarshalRig.rightArm.rotation.x = THREE.MathUtils.lerp(-2.55, -0.42, flagDropSmooth) + wave;
        raceMarshalRig.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.18, -0.45, flagDropSmooth);
        raceMarshalRig.leftArm.rotation.x = -0.35 + Math.cos(elapsed * 3.1) * 0.08;
        raceMarshalRig.headPivot.rotation.y = Math.sin(elapsed * 1.6) * 0.18;
        marshalFlagPivot.rotation.z = wave * 1.4;
      }

      // Nocturnal Kiwi (Pre-Race night only, paused during Arthur's guided tour): spawns ahead & always dodges
      if (currentTrialMode === 'pre-race' && !arthurTourSuppressGrudge && nightFactor > 0.35 && player) {
        if (!kiwiState.active) {
          kiwiState.respawnCooldown -= dt;
          if (kiwiState.respawnCooldown <= 0) {
            const fwdX = Math.sin(pYaw);
            const fwdZ = Math.cos(pYaw);
            const sideSign = simRng.next() < 0.5 ? 1 : -1;
            const spawnX = THREE.MathUtils.clamp(pX + fwdX * 24 + -fwdZ * sideSign * 1.4, -146, 94);
            const spawnZ = THREE.MathUtils.clamp(pZ + fwdZ * 24 + fwdX * sideSign * 1.4, -148, 192);
            const sample = getTerrainHeightAndSurface(spawnX, spawnZ);
            if (sample.surface !== 'water') {
              kiwiState.active = true;
              kiwiState.x = spawnX;
              kiwiState.z = spawnZ;
              kiwiState.yaw = Math.atan2(-fwdZ * sideSign, fwdX * sideSign);
              kiwiState.dodgeTimer = 0;
              kiwiGroup.visible = true;
            } else {
              kiwiState.respawnCooldown = 1.5;
            }
          }
        } else {
          const distKiwi = Math.hypot(pX - kiwiState.x, pZ - kiwiState.z);
          if (kiwiState.dodgeTimer > 0) {
            kiwiState.dodgeTimer -= dt;
            kiwiState.x += kiwiState.dodgeVx * dt;
            kiwiState.z += kiwiState.dodgeVz * dt;
            const ky = getRenderedGroundHeight(kiwiState.x, kiwiState.z);
            const hop = Math.abs(Math.sin(elapsed * 22)) * 0.24;
            kiwiGroup.position.set(kiwiState.x, ky + hop, kiwiState.z);
            kiwiGroup.rotation.y = kiwiState.yaw;
            kiwiLegs[0].rotation.x = Math.sin(elapsed * 24) * 0.7;
            kiwiLegs[1].rotation.x = -Math.sin(elapsed * 24) * 0.7;
            if (kiwiState.dodgeTimer <= 0) {
              kiwiState.active = false;
              kiwiGroup.visible = false;
              kiwiState.respawnCooldown = 14;
            }
          } else {
            // Scurries & pecks slowly until headlights sweep dangerously close
            const fwdX = Math.sin(pYaw);
            const fwdZ = Math.cos(pYaw);
            const toKiwiX = (kiwiState.x - pX) / (distKiwi || 1);
            const toKiwiZ = (kiwiState.z - pZ) / (distKiwi || 1);
            const aimedAtKiwi = toKiwiX * fwdX + toKiwiZ * fwdZ > 0.35;
            const threatened =
              distKiwi < 9.5 ||
              (distKiwi < 14.5 && pSpeed > 2.4 && aimedAtKiwi) ||
              (distKiwi < 16 && hornFired);
            if (threatened) {
              // Impossible last-second sideways escape!
              const latSign = (toKiwiX * -fwdZ + toKiwiZ * fwdX) >= 0 ? 1 : -1;
              const escX = -fwdZ * latSign + toKiwiX * 0.35;
              const escZ = fwdX * latSign + toKiwiZ * 0.35;
              const eLen = Math.hypot(escX, escZ) || 1;
              kiwiState.dodgeVx = (escX / eLen) * 14.5;
              kiwiState.dodgeVz = (escZ / eLen) * 14.5;
              kiwiState.yaw = Math.atan2(kiwiState.dodgeVx, kiwiState.dodgeVz);
              kiwiState.dodgeTimer = 0.82;
              kiwiState.justEscaped = true;
              kiwiGrudgeActive = true;
              savePersistedKiwiGrudge(true);
              grudgeShoutCooldown = Math.min(grudgeShoutCooldown, 2.2);
            } else if (distKiwi > 56) {
              kiwiState.active = false;
              kiwiGroup.visible = false;
              kiwiState.respawnCooldown = 2.0;
            } else {
              kiwiState.x += Math.sin(kiwiState.yaw) * 0.7 * dt;
              kiwiState.z += Math.cos(kiwiState.yaw) * 0.7 * dt;
              const ky = getRenderedGroundHeight(kiwiState.x, kiwiState.z);
              kiwiGroup.position.set(kiwiState.x, ky + Math.abs(Math.sin(elapsed * 8)) * 0.02, kiwiState.z);
              kiwiGroup.rotation.y = kiwiState.yaw;
              kiwiHead.rotation.x = 0.25 + Math.max(0, Math.sin(elapsed * 5.2)) * 0.38;
              kiwiLegs[0].rotation.x = Math.sin(elapsed * 8) * 0.35;
              kiwiLegs[1].rotation.x = -Math.sin(elapsed * 8) * 0.35;
            }
          }
        }
      } else if (kiwiState.active) {
        kiwiState.active = false;
        kiwiGroup.visible = false;
      }

      // Kiwi grudge: passers-by shout after the car now and then; Constable Finch clears it (C-089: no weapons)
      if (kiwiGrudgeActive && !arthurTourSuppressGrudge && player) {
        grudgeShoutCooldown -= dt;
        if (grudgeShoutCooldown <= 0 && pSpeed > 0.6) {
          grudgeShoutCooldown = 4.8 + simRng.next() * 3.2;
          const side = simRng.next() < 0.5 ? 1 : -1;
          const fwdX = Math.sin(pYaw);
          const fwdZ = Math.cos(pYaw);
          grudgeShoutFrame = true;
          grudgeShoutFrameX = pX + fwdX * (2 + simRng.next() * 4) - fwdZ * side * (3 + simRng.next() * 2);
          grudgeShoutFrameZ = pZ + fwdZ * (2 + simRng.next() * 4) + fwdX * side * (3 + simRng.next() * 2);
        }
      }

      // Animate strolling footpath pedestrians (with startle evasion, crowd sidestepping & bounce recovery)
      for (let i = 0; i < walkers.length; i++) {
        const w = walkers[i];
        const segX = w.x2 - w.x1;
        const segZ = w.z2 - w.z1;
        const segLen = Math.hypot(segX, segZ) || 1;
        const fwdUX = (segX / segLen) * w.dir;
        const fwdUZ = (segZ / segLen) * w.dir;
        const rightUX = fwdUZ;
        const rightUZ = -fwdUX;

        const baseX = w.x1 + segX * w.progress;
        const baseZ = w.z1 + segZ * w.progress;
        const curX = baseX + rightUX * w.latOffset + w.knockX;
        const curZ = baseZ + rightUZ * w.latOffset + w.knockZ;
        const distCar = Math.hypot(pX - curX, pZ - curZ);

        if (w.stumbleTimer > 0) {
          w.stumbleTimer = Math.max(0, w.stumbleTimer - dt);
        }
        w.knockX += w.knockVx * dt;
        w.knockZ += w.knockVz * dt;
        w.knockVx = THREE.MathUtils.damp(w.knockVx, 0, 5.5, dt);
        w.knockVz = THREE.MathUtils.damp(w.knockVz, 0, 5.5, dt);
        if (w.stumbleTimer <= 0) {
          w.knockX = THREE.MathUtils.damp(w.knockX, 0, 2.5, dt);
          w.knockZ = THREE.MathUtils.damp(w.knockZ, 0, 2.5, dt);
        }

        if (distCar < 11.5 && (pSpeed > 5.0 || badDrive > 0.25 || hornFired)) {
          w.evadeTimer = Math.max(w.evadeTimer, 1.8);
        } else {
          w.evadeTimer = Math.max(0, w.evadeTimer - dt);
        }

        // U-054: a chaser keeps its own position. It starts from its footpath place, stops at the car's
        // side instead of running into it, and when the grudge ends (or the car gets away) it walks
        // back to the footpath instead of jumping there.
        const activeGrudge = kiwiGrudgeActive && !arthurTourSuppressGrudge;
        const realDist = Math.hypot(pX - w.x, pZ - w.z);
        if (activeGrudge && w.chaseMode !== 1 && realDist < 28 && distCar > 2.3) {
          w.chaseMode = 1;
        } else if (w.chaseMode === 1 && (!activeGrudge || realDist > 34)) {
          w.chaseMode = 2;
        }

        // Gentle footpath sidestep around stationary crowds, market barrow & opposing walkers
        let desiredLat = 0;
        for (let s = 0; s < spectators.length; s++) {
          const sp = spectators[s];
          if (!sp.collidable) continue;
          const relX = sp.x - curX;
          const relZ = sp.z - curZ;
          const fwdD = relX * fwdUX + relZ * fwdUZ;
          const latD = relX * rightUX + relZ * rightUZ;
          if (fwdD > -0.3 && fwdD < 2.2 && Math.abs(latD) < 0.85) {
            desiredLat = latD >= 0 ? -0.68 : 0.68;
            break;
          }
        }
        if (desiredLat === 0) {
          for (let j = 0; j < walkers.length; j++) {
            if (j === i) continue;
            const ow = walkers[j];
            const relX = ow.x - curX;
            const relZ = ow.z - curZ;
            const fwdD = relX * fwdUX + relZ * fwdUZ;
            const latD = relX * rightUX + relZ * rightUZ;
            if (fwdD > 0 && fwdD < 2.0 && Math.abs(latD) < 0.72) {
              desiredLat = latD >= 0 ? -0.58 : 0.58;
              break;
            }
          }
        }
        w.latOffset = THREE.MathUtils.damp(w.latOffset, THREE.MathUtils.clamp(desiredLat, -0.78, 0.78), 4.5, dt);

        if (w.chaseMode !== 0) {
          let wx = w.x;
          let wz = w.z;
          let faceX = pX - wx;
          let faceZ = pZ - wz;
          if (w.stumbleTimer > 0) {
            // Knocked: stagger along the knock, from where they actually are.
            wx += w.knockVx * dt;
            wz += w.knockVz * dt;
          } else if (w.chaseMode === 1) {
            const chaseSpd = Math.min(4.6, 3.0 + realDist * 0.08);
            const st = stepChaserTowardCar(wx, wz, pX, pZ, pYaw, chaseSpd, dt);
            wx = st.x;
            wz = st.z;
          } else {
            const back = stepWalkerToward(wx, wz, curX, curZ, Math.max(1.4, w.speed), dt);
            faceX = curX - wx;
            faceZ = curZ - wz;
            wx = back.x;
            wz = back.z;
            if (back.arrived) w.chaseMode = 0;
          }
          if (w.chaseMode !== 0) {
            const kept = keepOutsideCar(wx, wz, pX, pZ, pYaw);
            wx = kept.x;
            wz = kept.z;
          }
          const movedM = Math.hypot(wx - w.x, wz - w.z);
          w.x = wx;
          w.z = wz;
          const wy = getRenderedGroundHeight(wx, wz);
          const running = movedM > 0.6 * dt;
          const phase = running
            ? pivotGaitPhase(w, movedM, dt, PIVOT_GAITS.humanRun, w.group.scale.x, w.phase)
            : elapsed * 6 + w.phase;
          const stride = running ? Math.sin(phase) * PIVOT_GAITS.humanRun.amp : 0;
          w.group.position.set(wx, wy + (running ? Math.abs(Math.sin(phase)) * 0.015 : 0), wz);
          w.group.rotation.y = Math.atan2(faceX, faceZ);
          w.group.rotation.z = w.stumbleTimer > 0 ? Math.sin(elapsed * 15 + w.phase) * 0.22 : 0;
          w.leftLeg.rotation.x = stride;
          w.rightLeg.rotation.x = -stride;
          w.leftKnee.rotation.x = running ? Math.max(0, -Math.cos(phase)) * 0.6 : 0;
          w.rightKnee.rotation.x = running ? Math.max(0, Math.cos(phase)) * 0.6 : 0;
          if (w.chaseMode === 2) {
            w.leftArm.rotation.x = -stride * 0.65;
            w.rightArm.rotation.x = stride * 0.65;
            w.leftElbow.rotation.x = -0.25;
            w.rightElbow.rotation.x = -0.25;
          } else {
            // Running at the car, or standing at its side shaking a fist.
            w.leftArm.rotation.x = -2.0 + Math.sin(phase) * 0.45;
            w.rightArm.rotation.x = -1.6 - Math.sin(phase) * 0.45;
            w.leftElbow.rotation.x = -0.35;
            w.rightElbow.rotation.x = -0.35;
          }
        } else if (w.evadeTimer > 0 || w.stumbleTimer > 0) {
          const wx = baseX + rightUX * w.latOffset + w.knockX;
          const wz = baseZ + rightUZ * w.latOffset + w.knockZ;
          w.x = wx;
          w.z = wz;
          const wy = getRenderedGroundHeight(wx, wz);
          w.group.position.set(wx, wy + Math.abs(Math.sin(elapsed * 9 + w.phase)) * 0.015, wz);
          w.group.rotation.y = Math.atan2(pX - wx, pZ - wz);
          w.group.rotation.z = w.stumbleTimer > 0 ? Math.sin(elapsed * 15 + w.phase) * 0.22 : 0;
          w.leftLeg.rotation.x = THREE.MathUtils.damp(w.leftLeg.rotation.x, 0, 12, dt);
          w.rightLeg.rotation.x = THREE.MathUtils.damp(w.rightLeg.rotation.x, 0, 12, dt);
          w.leftKnee.rotation.x = THREE.MathUtils.damp(w.leftKnee.rotation.x, 0, 12, dt);
          w.rightKnee.rotation.x = THREE.MathUtils.damp(w.rightKnee.rotation.x, 0, 12, dt);
          w.leftArm.rotation.x = -1.9 + Math.sin(elapsed * 8 + w.phase) * 0.35;
          w.rightArm.rotation.x = -1.7 + Math.cos(elapsed * 8 + w.phase) * 0.35;
          w.leftElbow.rotation.x = -0.45;
          w.rightElbow.rotation.x = -0.45;
        } else {
          const unsteady = w.gait === 'unsteady';
          const trainHold = crossingHoldSpeed(crossings, w.x, w.z, roadDirZ(fwdUZ), w.speed, 0.3);
          const paused =
            (unsteady && Math.sin(elapsed * 0.55 + w.phase) > 0.62) || (trainHold !== null && trainHold < 0.5);
          if (!paused) {
            w.progress += (w.speed / segLen) * dt * w.dir;
          }
          if (w.progress >= 1) {
            w.progress = 1;
            w.dir = -1;
          } else if (w.progress <= 0) {
            w.progress = 0;
            w.dir = 1;
          }
          const wx = w.x1 + segX * w.progress + rightUX * w.latOffset + w.knockX;
          const wz = w.z1 + segZ * w.progress + rightUZ * w.latOffset + w.knockZ;
          const walkedM = paused ? 0 : w.speed * dt;
          w.x = wx;
          w.z = wz;
          const wy = getRenderedGroundHeight(wx, wz);
          const sway = unsteady ? Math.sin(elapsed * 1.7 + w.phase) : 0;
          w.group.position.set(wx, wy + Math.abs(sway) * 0.015, wz);
          w.group.rotation.y = Math.atan2(segX * w.dir, segZ * w.dir);
          w.group.rotation.z = sway * 0.16;

          // P-14: legs advance by distance walked (gait.ts), so the planted foot keeps pace with the ground.
          const gait = unsteady ? PIVOT_GAITS.humanUnsteady : PIVOT_GAITS.human;
          const phase = pivotGaitPhase(w, walkedM, dt, gait, w.group.scale.x, w.phase);
          const stride = Math.sin(phase) * gait.amp;
          w.leftLeg.rotation.x = stride;
          w.rightLeg.rotation.x = -stride;
          w.leftKnee.rotation.x = Math.max(0, -Math.cos(phase)) * (unsteady ? 0.3 : 0.48);
          w.rightKnee.rotation.x = Math.max(0, Math.cos(phase)) * (unsteady ? 0.3 : 0.48);
          w.leftArm.rotation.x = -stride * 0.65;
          w.rightArm.rotation.x = stride * 0.65;
          w.leftElbow.rotation.x = -0.25 - Math.max(0, -stride) * 0.25;
          w.rightElbow.rotation.x = -0.25 - Math.max(0, stride) * 0.25;
        }
      }

      // Animate horses (toss head & snort if startled by crash or horn)
      let peakHorseStartle = 0;
      for (let i = 0; i < idleAnimals.length; i++) {
        const an = idleAnimals[i];
        const hd = Math.hypot(pX - an.x, pZ - an.z);
        if (hd < 17 && (badDrive > 0.35 || hornFired)) {
          an.startleTimer = Math.max(an.startleTimer, 2.2);
        } else {
          an.startleTimer = Math.max(0, an.startleTimer - dt);
        }
        const fig = an.skinned?.figure;
        if (an.startleTimer > 0) {
          an.head.rotation.x = -0.32 + Math.sin(elapsed * 11 + an.phase) * 0.22;
          an.tail.rotation.z = Math.sin(elapsed * 12 + an.phase) * 0.45;
          if (hd < 24) {
            peakHorseStartle = Math.max(peakHorseStartle, Math.min(1, an.startleTimer / 1.5) * (1 - hd / 24));
          }
          fig?.play('idle', 0.25);
        } else if (fig) {
          // Skinned horse: grazes, lifting its head to look about for a few seconds in every 20.
          const lookUp = (elapsed + an.phase * 3) % 20 > 14;
          fig.play(lookUp ? 'idle' : 'graze', 0.9);
          an.head.rotation.x = Math.sin(elapsed * 1.3 + an.phase) * 0.06;
          an.tail.rotation.z = Math.sin(elapsed * 3.8 + an.phase) * 0.24;
        } else {
          an.head.rotation.x = 0.22 + Math.sin(elapsed * 1.3 + an.phase) * 0.14;
          an.tail.rotation.z = Math.sin(elapsed * 3.8 + an.phase) * 0.24;
        }
        fig?.update(dt);
      }
      latestHorseStartle = peakHorseStartle;

      // Animate farm collies: bark at the car, and chasers dash after/alongside it
      let peakBark = 0;
      let peakDogX = 0;
      let peakDogZ = 0;
      let chasingCount = 0;

      for (let i = 0; i < dogs.length; i++) {
        const dg = dogs[i];
        const distToCar = Math.hypot(pX - dg.x, pZ - dg.z);
        const distHomeToCar = Math.hypot(pX - dg.homeX, pZ - dg.homeZ);

        const grudgeLive = kiwiGrudgeActive && !arthurTourSuppressGrudge;
        const provokedByMotion = distToCar < 25 && pSpeed > 1.3;
        const provokedByBadDriving = distToCar < 36 && badDrive > 0.12;
        const provokedByHorn = distToCar < 32 && hornFired;
        const provokedByGrudge = grudgeLive && distToCar < 38;
        const wantsBark = provokedByMotion || provokedByBadDriving || provokedByHorn || provokedByGrudge;

        const targetBark = wantsBark
          ? Math.min(1, 0.45 + (1 - Math.min(1, distToCar / 30)) * 0.55 + badDrive * 0.45 + (grudgeLive ? 0.35 : 0))
          : 0;
        dg.barkLevel = THREE.MathUtils.damp(dg.barkLevel, targetBark, targetBark > dg.barkLevel ? 10 : 3.2, dt);

        // Decide whether this collie chases the car
        const withinTerritory =
          grudgeLive ? distHomeToCar < 68 : distHomeToCar < 46 && Math.hypot(dg.x - dg.homeX, dg.z - dg.homeZ) < 48;
        const startChaseTrigger =
          dg.canChase &&
          (grudgeLive ? distToCar < 34 : distHomeToCar < 28 && (pSpeed > 2.2 || badDrive > 0.15 || hornFired));

        if (startChaseTrigger) {
          dg.isChasing = true;
        } else if (!withinTerritory || (!wantsBark && distToCar > 26)) {
          dg.isChasing = false;
        }

        let targetX = dg.homeX;
        let targetZ = dg.homeZ;
        let desiredSpeed = 0;

        if (dg.isChasing) {
          chasingCount += 1;
          // Target alongside & slightly behind the Model T so the dog runs visibly near the flanks
          const fwdX = Math.sin(pYaw);
          const fwdZ = Math.cos(pYaw);
          const rightX = Math.cos(pYaw);
          const rightZ = -Math.sin(pYaw);
          targetX = pX - fwdX * 2.1 + rightX * dg.flankSign * 2.1;
          targetZ = pZ - fwdZ * 2.1 + rightZ * dg.flankSign * 2.1;
          const distTarget = Math.hypot(targetX - dg.x, targetZ - dg.z);
          desiredSpeed = distTarget > 0.9 ? Math.min(9.4, Math.max(4.8, pSpeed + 1.8)) : pSpeed * 0.85;
        } else {
          const distHome = Math.hypot(dg.homeX - dg.x, dg.homeZ - dg.z);
          if (distHome > 0.35) {
            desiredSpeed = 3.8;
          }
        }

        dg.speed = THREE.MathUtils.damp(dg.speed, desiredSpeed, 7.5, dt);

        if (dg.speed > 0.2) {
          const toX = targetX - dg.x;
          const toZ = targetZ - dg.z;
          const distT = Math.hypot(toX, toZ) || 1;
          let stepX = (toX / distT) * dg.speed * dt;
          let stepZ = (toZ / distT) * dg.speed * dt;

          let nextX = dg.x + stepX;
          let nextZ = dg.z + stepZ;

          // Keep chasing dog outside building footprints & clear of clipping inside car center
          const carDx = nextX - pX;
          const carDz = nextZ - pZ;
          const carD = Math.hypot(carDx, carDz);
          if (carD < 1.85 && carD > 0.001) {
            nextX = pX + (carDx / carD) * 1.85;
            nextZ = pZ + (carDz / carD) * 1.85;
          }
          for (let c = 0; c < activeColliders.length; c++) {
            const box = activeColliders[c];
            if (
              nextX > box.minX - 0.5 &&
              nextX < box.maxX + 0.5 &&
              nextZ > box.minZ - 0.5 &&
              nextZ < box.maxZ + 0.5
            ) {
              // Slide along outside of collider
              const dxMin = Math.abs(nextX - (box.minX - 0.5));
              const dxMax = Math.abs(box.maxX + 0.5 - nextX);
              const dzMin = Math.abs(nextZ - (box.minZ - 0.5));
              const dzMax = Math.abs(box.maxZ + 0.5 - nextZ);
              const m = Math.min(dxMin, dxMax, dzMin, dzMax);
              if (m === dxMin) nextX = box.minX - 0.5;
              else if (m === dxMax) nextX = box.maxX + 0.5;
              else if (m === dzMin) nextZ = box.minZ - 0.5;
              else nextZ = box.maxZ + 0.5;
            }
          }

          const moveYaw = Math.atan2(nextX - dg.x, nextZ - dg.z);
          if (Math.hypot(nextX - dg.x, nextZ - dg.z) > 0.005 * per60) {
            dg.yaw += shortestAngleDiff(dg.yaw, moveYaw) * Math.min(1, dt * 11);
          }
          dg.x = nextX;
          dg.z = nextZ;
          stepX = 0;
          stepZ = 0;
          void stepX;
          void stepZ;
        } else if (dg.barkLevel > 0.15) {
          // Turn toward the car to bark at the driver
          const faceYaw = Math.atan2(pX - dg.x, pZ - dg.z);
          dg.yaw += shortestAngleDiff(dg.yaw, faceYaw) * Math.min(1, dt * 9);
        } else {
          dg.yaw += shortestAngleDiff(dg.yaw, dg.homeYaw) * Math.min(1, dt * 4);
        }

        const groundY = getRenderedGroundHeight(dg.x, dg.z);
        const hopY =
          dg.speed > 0.5
            ? Math.abs(Math.sin(elapsed * 14 + dg.phase)) * 0.08
            : dg.barkLevel > 0.25
              ? Math.max(0, Math.sin(elapsed * 11 + dg.phase)) * 0.07 * dg.barkLevel
              : 0;
        dg.group.position.set(dg.x, groundY + hopY, dg.z);
        dg.group.rotation.y = dg.yaw;

        // Stride / gallop animation with knee flexion
        if (dg.speed > 0.4) {
          const gallop = Math.sin(pivotGaitPhase(dg, dg.speed * dt, dt, PIVOT_GAITS.dog, dg.group.scale.x, dg.phase)) * PIVOT_GAITS.dog.amp;
          dg.legs[0].rotation.x = gallop;
          dg.legs[1].rotation.x = gallop * 0.85;
          dg.legs[2].rotation.x = -gallop;
          dg.legs[3].rotation.x = -gallop * 0.85;
          dg.knees[0].rotation.x = Math.max(0, -gallop) * 0.55;
          dg.knees[1].rotation.x = Math.max(0, -gallop) * 0.5;
          dg.knees[2].rotation.x = Math.max(0, gallop) * 0.55;
          dg.knees[3].rotation.x = Math.max(0, gallop) * 0.5;
        } else {
          for (let l = 0; l < 4; l++) {
            dg.legs[l].rotation.x = THREE.MathUtils.damp(dg.legs[l].rotation.x, 0, 10, dt);
            dg.knees[l].rotation.x = THREE.MathUtils.damp(dg.knees[l].rotation.x, 0, 10, dt);
          }
        }

        // Snappy bark head-toss & furious tail wag
        if (dg.barkLevel > 0.12) {
          const barkPulse = Math.max(0, Math.sin(elapsed * 13 + dg.phase));
          dg.head.rotation.x = -0.22 - barkPulse * 0.28 * dg.barkLevel;
          dg.head.rotation.y = Math.sin(elapsed * 3.5 + dg.phase) * 0.12;
          dg.tail.rotation.z = Math.sin(elapsed * 18 + dg.phase) * 0.55;
        } else {
          dg.head.rotation.x = THREE.MathUtils.damp(dg.head.rotation.x, 0, 8, dt);
          dg.head.rotation.y = Math.sin(elapsed * 2.2 + dg.phase) * 0.26;
          dg.tail.rotation.z = Math.sin(elapsed * 9.5 + dg.phase) * 0.35;
        }

        if (dg.barkLevel > 0.08 && distToCar < 38) {
          const prox = Math.max(0, 1 - Math.max(0, distToCar - 4) / 34);
          const contrib = dg.barkLevel * prox;
          if (contrib > peakBark) {
            peakBark = contrib;
            peakDogX = dg.x;
            peakDogZ = dg.z;
          }
        }
      }

      // Trigger sheep panic & herd contagion when driving badly, fast, on grass, or honking nearby
      for (let i = 0; i < sheepList.length; i++) {
        const sh = sheepList[i];
        const distToCar = Math.hypot(pX - sh.x, pZ - sh.z);
        const badNear = distToCar < 34 && badDrive > 0.08;
        const hornNear = distToCar < 35 && hornFired;
        const fastNear = distToCar < 28 && pSpeed > 6.0;
        const grassNear = distToCar < 28 && player?.surface === 'grass' && pSpeed > 1.8;
        const tooClose = distToCar < 13.5;

        if (badNear || hornNear || fastNear || grassNear || tooClose) {
          sh.panicTimer = Math.max(sh.panicTimer, 4.4);
        }
      }
      // Herd contagion: if one sheep panics, nearby flockmates also bolt
      for (let i = 0; i < sheepList.length; i++) {
        if (sheepList[i].panicTimer > 3.2) {
          for (let j = 0; j < sheepList.length; j++) {
            if (i === j) continue;
            const herdDist = Math.hypot(sheepList[i].x - sheepList[j].x, sheepList[i].z - sheepList[j].z);
            if (herdDist < 12) {
              sheepList[j].panicTimer = Math.max(sheepList[j].panicTimer, 3.8);
            }
          }
        }
      }

      let peakSheepPanic = 0;
      let peakSheepX = 18;
      let peakSheepZ = 100;
      for (let i = 0; i < sheepList.length; i++) {
        const sh = sheepList[i];
        if (sh.panicTimer > 0) {
          sh.panicTimer = Math.max(0, sh.panicTimer - dt);
        }

        const distToCar = Math.hypot(pX - sh.x, pZ - sh.z);
        if (sh.panicTimer > 0) {
          const awayX = sh.x - pX;
          const awayZ = sh.z - pZ;
          const awayAngle = Math.atan2(awayX, awayZ) + sh.scatterBias;
          let dirX = Math.sin(awayAngle);
          let dirZ = Math.cos(awayAngle);

          if (sh.x < sh.minX + 2.5) dirX += 0.9;
          if (sh.x > sh.maxX - 2.5) dirX -= 0.9;
          if (sh.z < sh.minZ + 2.5) dirZ += 0.9;
          if (sh.z > sh.maxZ - 2.5) dirZ -= 0.9;
          const dLen = Math.hypot(dirX, dirZ) || 1;
          dirX /= dLen;
          dirZ /= dLen;

          const fleeSpeed = sh.panicTimer > 1.2 ? 5.3 : 3.2;
          sh.vx = THREE.MathUtils.damp(sh.vx, dirX * fleeSpeed, 6, dt);
          sh.vz = THREE.MathUtils.damp(sh.vz, dirZ * fleeSpeed, 6, dt);
        } else {
          const homeDx = sh.homeX - sh.x;
          const homeDz = sh.homeZ - sh.z;
          const homeDist = Math.hypot(homeDx, homeDz);
          if (homeDist > 5.0) {
            sh.vx = THREE.MathUtils.damp(sh.vx, (homeDx / homeDist) * 1.1, 3, dt);
            sh.vz = THREE.MathUtils.damp(sh.vz, (homeDz / homeDist) * 1.1, 3, dt);
          } else {
            sh.vx = THREE.MathUtils.damp(sh.vx, 0, 5, dt);
            sh.vz = THREE.MathUtils.damp(sh.vz, 0, 5, dt);
          }
        }

        sh.x = THREE.MathUtils.clamp(sh.x + sh.vx * dt, sh.minX, sh.maxX);
        sh.z = THREE.MathUtils.clamp(sh.z + sh.vz * dt, sh.minZ, sh.maxZ);
        const speedMag = Math.hypot(sh.vx, sh.vz);
        if (speedMag > 0.25) {
          const moveYaw = Math.atan2(sh.vx, sh.vz);
          sh.yaw += shortestAngleDiff(sh.yaw, moveYaw) * Math.min(1, dt * 8);
        }

        const sy = getRenderedGroundHeight(sh.x, sh.z);
        const hopY = sh.panicTimer > 0 && speedMag > 1.0 ? Math.abs(Math.sin(elapsed * 12 + sh.phase)) * 0.13 : 0;
        sh.group.position.set(sh.x, sy + hopY, sh.z);
        sh.group.rotation.y = sh.yaw;

        if (speedMag > 0.35) {
          const boundStride =
            Math.sin(pivotGaitPhase(sh, speedMag * dt, dt, PIVOT_GAITS.sheep, sh.group.scale.x, sh.phase)) * PIVOT_GAITS.sheep.amp;
          sh.legs[0].rotation.x = boundStride;
          sh.legs[1].rotation.x = boundStride * 0.9;
          sh.legs[2].rotation.x = -boundStride;
          sh.legs[3].rotation.x = -boundStride * 0.9;
          sh.knees[0].rotation.x = Math.max(0, -boundStride) * 0.45;
          sh.knees[1].rotation.x = Math.max(0, -boundStride) * 0.42;
          sh.knees[2].rotation.x = Math.max(0, boundStride) * 0.45;
          sh.knees[3].rotation.x = Math.max(0, boundStride) * 0.42;
          sh.head.rotation.x = -0.14 + Math.sin(elapsed * 10 + sh.phase) * 0.12;
          sh.tail.rotation.x = Math.sin(elapsed * 14 + sh.phase) * 0.28;
        } else {
          for (let l = 0; l < 4; l++) {
            sh.legs[l].rotation.x = THREE.MathUtils.damp(sh.legs[l].rotation.x, 0, 8, dt);
            sh.knees[l].rotation.x = THREE.MathUtils.damp(sh.knees[l].rotation.x, 0, 8, dt);
          }
          sh.head.rotation.x = 0.45 + Math.sin(elapsed * 1.9 + sh.phase) * 0.18;
        }

        if (sh.panicTimer > 0 && distToCar < 46) {
          const prox = Math.max(0, 1 - Math.max(0, distToCar - 6) / 40);
          const panicNorm = Math.min(1, sh.panicTimer / 2.2) * prox;
          if (panicNorm > peakSheepPanic) {
            peakSheepPanic = panicNorm;
            peakSheepX = sh.x;
            peakSheepZ = sh.z;
          }
        }
      }

      latestDogBarkIntensity = peakBark;
      latestDogX = peakDogX;
      latestDogZ = peakDogZ;
      latestChasingDogCount = chasingCount;
      latestSheepPanicIntensity = peakSheepPanic;
      latestSheepX = peakSheepX;
      latestSheepZ = peakSheepZ;

      // Apply any bounce knockback velocity to farm collies before normal steering
      for (let i = 0; i < dogs.length; i++) {
        const dg = dogs[i];
        if (dg.hitTimer > 0) dg.hitTimer = Math.max(0, dg.hitTimer - dt);
        if (Math.abs(dg.vx) > 0.01 || Math.abs(dg.vz) > 0.01) {
          dg.x += dg.vx * dt;
          dg.z += dg.vz * dt;
          dg.vx = THREE.MathUtils.damp(dg.vx, 0, 5.5, dt);
          dg.vz = THREE.MathUtils.damp(dg.vz, 0, 5.5, dt);
          const gy = getRenderedGroundHeight(dg.x, dg.z);
          dg.group.position.set(dg.x, gy, dg.z);
        }
      }

      // Frenet circuit-coordinate AI lookahead avoidance with stable hysteresis & smooth lane-change rate caps
      const piperProj = piper.state !== 'down' ? projectToCircuitLoop(piper.x, piper.z) : null;
      // C-065: the brewery dray meets the circuit's traffic head on in the strip west of the memorial (lane > 0).
      const breweryGoesNorth = () => currentTrialMode === 'race' && breweryDray.x < TROOPERS_MEMORIAL.x && Math.cos(breweryDray.yaw) < -0.2;
      const breweryPassingNorth = () => breweryGoesNorth() && breweryDray.z < BREWERY_WAIT_Z - 1 && breweryDray.z > -146;
      /** Nobody is in the west strip or too near it to change over to the other side. */
      const westStripFree = () => {
        const comingThrough = (progress: number, lane: number) => {
          const ahead = islandAhead(progress, TROOPERS_MEMORIAL.id);
          return lane > 0 && ahead < 24 && ahead > -9;
        };
        return !(
          [...movingDrays, ...movingCars, ...movingCyclists, ...raceAnimals].some((m) => comingThrough(m.progress, m.curLaneOffset)) ||
          (player && Math.abs(playerLaneOffset) < 8 && comingThrough(playerSegDist, playerLaneOffset))
        );
      };
      const computeAiAvoidance = (
        myProgress: number,
        curLane: number,
        baseLane: number,
        baseSpeed: number,
        myRadius: number,
        lookAhead: number,
        maxLaneHalf: number,
        selfType: 'dray' | 'car' | 'cyclist' | 'van' | 'animal',
        selfIdx: number,
        selfLowSpeedSec = 0
      ): { targetLane: number; targetSpeed: number } => {
        const me: CircuitDriver = {
          progress: myProgress,
          curLane,
          baseLane,
          baseSpeed,
          radius: myRadius,
          lookAhead,
          maxLaneHalf,
          idx: selfIdx,
          lowSpeedSec: selfLowSpeedSec,
        };
        const users: RoadUserAhead[] = [];
        const considerFrenetObstacle = (
          dist: number,
          lane: number,
          r: number,
          speed: number,
          isPlayer = false,
          isYielding = false,
          isStatic = false
        ) => noteRoadUser(users, me, dist, lane, r, speed, isPlayer, isYielding, isStatic);

        for (let k = 0; k < parkedCarFrenet.length; k++) {
          considerFrenetObstacle(parkedCarFrenet[k].dist, parkedCarFrenet[k].lane, parkedCarFrenet[k].radius, 0, false, false, true);
        }
        for (let k = 0; k < roadObsFrenet.length; k++) {
          considerFrenetObstacle(roadObsFrenet[k].dist, roadObsFrenet[k].lane, roadObsFrenet[k].radius, 0, false, false, true);
        }
        for (let k = 0; k < movingDrays.length; k++) {
          if (selfType === 'dray' && k === selfIdx) continue;
          considerFrenetObstacle(
            movingDrays[k].progress,
            movingDrays[k].curLaneOffset,
            1.75,
            movingDrays[k].curSpeedMps,
            false,
            movingDrays[k].isYielding
          );
        }
        for (let k = 0; k < movingCars.length; k++) {
          if (selfType === 'car' && k === selfIdx) continue;
          considerFrenetObstacle(
            movingCars[k].progress,
            movingCars[k].curLaneOffset,
            1.55,
            movingCars[k].curSpeedMps,
            false,
            movingCars[k].isYielding
          );
        }
        const drayProj = projectToCircuitLoop(breweryDray.x, breweryDray.z);
        if (Math.abs(drayProj.laneOffset) < 6.8) {
          considerFrenetObstacle(drayProj.dist, drayProj.laneOffset, 1.75, breweryDray.curSpeedMps);
        }
        for (let k = 0; k < movingCyclists.length; k++) {
          if (selfType === 'cyclist' && k === selfIdx) continue;
          considerFrenetObstacle(
            movingCyclists[k].progress,
            movingCyclists[k].curLaneOffset,
            0.68,
            movingCyclists[k].curSpeedMps,
            false,
            movingCyclists[k].isYielding
          );
        }
        if (currentTrialMode === 'race') {
          for (let k = 0; k < raceAnimals.length; k++) {
            if (selfType === 'animal' && k === selfIdx) continue;
            considerFrenetObstacle(
              raceAnimals[k].progress,
              raceAnimals[k].curLaneOffset,
              raceAnimals[k].radius,
              raceAnimals[k].curSpeedMps,
              false,
              raceAnimals[k].isYielding
            );
          }
        }
        if (player) {
          considerFrenetObstacle(playerSegDist, playerLaneOffset, 1.55, Math.max(0, pSpeed), true);
        }
        if (piperProj) {
          considerFrenetObstacle(piperProj.dist, piperProj.laneOffset, 0.55, 0.6);
        }

        const plan = chooseLaneAndSpeed(me, users, breweryPassingNorth() ? 1 : 0);
        if (!anyCrossingClosed) return plan;
        // C-026: wait at the closed level crossing, behind whoever is already waiting in this lane.
        const here = sampleCircuitLoop(myProgress, curLane);
        const nose = selfType === 'dray' ? 3.4 : selfType === 'car' ? 2.0 : 1.1;
        const speedNow = (selfType === 'dray' ? movingDrays : selfType === 'car' ? movingCars : selfType === 'cyclist' ? movingCyclists : raceAnimals)[selfIdx].curSpeedMps;
        const hold = crossingHoldSpeed(crossings, here.x, here.z, roadDirZ(here.fz), speedNow, nose);
        return hold === null ? plan : holdBehindQueue(me, users, plan, hold, nose);
      };

      // Animate moving horse-drawn grain dray with lookahead collision avoidance
      for (let i = 0; i < movingDrays.length; i++) {
        const md = movingDrays[i];
        const shove = obstacles[i].shove;
        if (shove) settleShove(md, shove);
        const avoid = computeAiAvoidance(
          md.progress,
          md.curLaneOffset,
          md.baseLaneOffset,
          md.speedMps,
          1.75,
          14.5,
          4.3,
          'dray',
          i,
          md.lowSpeedSec
        );
        md.curSpeedMps = afterBlow(shove, md.curSpeedMps, THREE.MathUtils.damp(md.curSpeedMps, avoid.targetSpeed, 4.5, dt), dt);
        md.isYielding = md.curSpeedMps < Math.max(0.6, md.speedMps * 0.28);
        md.lowSpeedSec = md.curSpeedMps < 0.55 ? md.lowSpeedSec + dt : 0;
        const prevX = md.x;
        const prevZ = md.z;
        const step = advanceAlongCircuit(
          md.progress,
          md.curLaneOffset,
          avoid.targetLane,
          md.yaw,
          md.curSpeedMps,
          1.35,
          3.0,
          dt
        );
        md.progress = step.nextProgress;
        md.curLaneOffset = step.nextLane;
        md.x = step.x;
        md.z = step.z;
        md.yaw = step.yaw;
        const dPose = computeDrayGrounding(md.x, md.z, md.yaw);
        md.group.position.set(md.x, dPose.y, md.z);
        md.group.rotation.y = md.yaw;
        md.group.rotation.x = dPose.rotX;
        md.group.rotation.z = dPose.rotZ;
        // P-14: the horse's legs advance by distance (gait.ts); they come to rest only as it stops.
        const trotPhase = pivotGaitPhase(md, md.curSpeedMps * dt, dt, PIVOT_GAITS.draughtHorse, 1, i);
        const trot = Math.sin(trotPhase) * PIVOT_GAITS.draughtHorse.amp * Math.min(1, md.curSpeedMps / 0.35);
        md.horseLegs[0].rotation.x = trot;
        md.horseLegs[1].rotation.x = -trot;
        md.horseLegs[2].rotation.x = -trot;
        md.horseLegs[3].rotation.x = trot;
        md.horseKnees[0].rotation.x = Math.max(0, -trot) * 0.42;
        md.horseKnees[1].rotation.x = Math.max(0, trot) * 0.42;
        md.horseKnees[2].rotation.x = Math.max(0, trot) * 0.42;
        md.horseKnees[3].rotation.x = Math.max(0, -trot) * 0.42;
        md.head.rotation.x = 0.1 + Math.sin(elapsed * 3.2) * 0.12;
        md.tail.rotation.z = Math.sin(elapsed * 4.5) * 0.22;
        for (let w = 0; w < md.cartWheels.length; w++) {
          md.cartWheels[w].rotation.x += (md.curSpeedMps / 0.56) * dt;
        }
        obstacles[i].x = md.x;
        obstacles[i].z = md.z;
        obstacles[i].vx = (md.x - prevX) / Math.max(0.001, dt);
        obstacles[i].vz = (md.z - prevZ) / Math.max(0.001, dt);
      }

      // Animate moving vintage cars around the rounded 6-corner circuit (grid-held during 3-2-1, surging late-race)
      const obsOffset = movingDrays.length + parkedCarSpecs.length;
      const holdRaceField = currentTrialMode === 'race' && raceHeldOnGrid;
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        if (holdRaceField) {
          mc.curSpeedMps = 0;
          mc.isYielding = false;
          mc.lowSpeedSec = 0;
          if (currentTrialMode === 'race') {
            mc.stalledFrames += per60;
            if (mc.stalledFrames > mc.maxStalledFrames) mc.maxStalledFrames = mc.stalledFrames;
          }
          const cPose = computeCarGrounding(mc.x, mc.z, mc.yaw);
          mc.group.rotation.order = 'YXZ';
          mc.group.position.set(mc.x, cPose.y + Math.sin(elapsed * 32 + i) * 0.004, mc.z);
          mc.group.rotation.y = mc.yaw;
          mc.group.rotation.x = cPose.rotX;
          mc.group.rotation.z = cPose.rotZ;
          obstacles[obsOffset + i].x = mc.x;
          obstacles[obsOffset + i].z = mc.z;
          obstacles[obsOffset + i].vx = 0;
          obstacles[obsOffset + i].vz = 0;
          continue;
        }
        const shove = obstacles[obsOffset + i].shove;
        if (shove) settleShove(mc, shove);
        let desiredCruise = mc.speedMps;
        if (currentTrialMode === 'race') {
          const rivalCum = mc.totalDist - 48;
          const gapBehind = playerCumDist - rivalCum;
          const isChallenger = challengerIds.has(mc.id);
          if (lateRacePressureActive && isChallenger) {
            const refPace = Math.max(pSpeed, 8.9);
            if (gapBehind > 8) {
              desiredCruise = THREE.MathUtils.clamp(
                refPace * (challengerSurgeBias + 0.14) + Math.min(2.5, gapBehind * 0.045),
                9.2,
                14.1
              );
            } else if (gapBehind > -12) {
              desiredCruise = THREE.MathUtils.clamp(refPace * challengerSurgeBias + 0.45, 8.6, 13.3);
            } else {
              desiredCruise = THREE.MathUtils.clamp(refPace * 0.98, 7.8, 11.4);
            }
          } else if (lateRacePressureActive) {
            desiredCruise = THREE.MathUtils.clamp(
              mc.speedMps * 1.14 + (gapBehind > 16 ? 1.8 : 0),
              7.8,
              11.8
            );
          } else {
            // Gentle pack rubber-banding so rivals stay competitive without running away early
            if (gapBehind > 55) desiredCruise += 2.2;
            else if (gapBehind < -48) desiredCruise *= 0.86;
          }
        }
        const avoid = computeAiAvoidance(
          mc.progress,
          mc.curLaneOffset,
          mc.baseLaneOffset,
          desiredCruise,
          1.55,
          16.5,
          4.6,
          'car',
          i,
          mc.lowSpeedSec
        );
        mc.curSpeedMps = afterBlow(shove, mc.curSpeedMps, THREE.MathUtils.damp(mc.curSpeedMps, avoid.targetSpeed, 5.2, dt), dt);
        mc.isYielding = mc.curSpeedMps < Math.max(0.6, desiredCruise * 0.25);
        mc.lowSpeedSec = mc.curSpeedMps < 0.55 ? mc.lowSpeedSec + dt : 0;
        if (currentTrialMode === 'race') {
          if (mc.curSpeedMps * 2.23694 < 0.5) {
            mc.stalledFrames += per60;
            if (mc.stalledFrames > mc.maxStalledFrames) mc.maxStalledFrames = mc.stalledFrames;
          } else {
            mc.stalledFrames = 0;
          }
        }
        const prevX = mc.x;
        const prevZ = mc.z;
        const step = advanceAlongCircuit(
          mc.progress,
          mc.curLaneOffset,
          avoid.targetLane,
          mc.yaw,
          mc.curSpeedMps,
          1.7,
          2.6,
          dt
        );
        mc.progress = step.nextProgress;
        mc.totalDist += mc.curSpeedMps * dt;
        mc.curLaneOffset = step.nextLane;
        mc.x = step.x;
        mc.z = step.z;
        mc.yaw = step.yaw;
        const cPose = computeCarGrounding(mc.x, mc.z, mc.yaw);
        mc.group.position.set(mc.x, cPose.y, mc.z);
        mc.group.rotation.order = 'YXZ';
        mc.group.rotation.y = mc.yaw;
        mc.group.rotation.x = cPose.rotX;
        mc.group.rotation.z = cPose.rotZ;

        const spinDelta = (mc.curSpeedMps / 0.38) * dt;
        for (let w = 0; w < mc.wheels.length; w++) {
          mc.wheels[w].rotation.x += spinDelta;
        }
        for (let b = 0; b < mc.headlightBulbs.length; b++) {
          const mat = mc.headlightBulbs[b].material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = lightsOn ? 2.2 : 0.25;
        }
        obstacles[obsOffset + i].x = mc.x;
        obstacles[obsOffset + i].z = mc.z;
        obstacles[obsOffset + i].vx = (mc.x - prevX) / Math.max(0.001, dt);
        obstacles[obsOffset + i].vz = (mc.z - prevZ) / Math.max(0.001, dt);
      }

      // Animate 1914 Edwardian cyclists with lookahead swerve/braking, racing sprints & impact wobble
      const cycOffset = obsOffset + movingCars.length;
      for (let i = 0; i < movingCyclists.length; i++) {
        const cyc = movingCyclists[i];
        if (cyc.hitTimer > 0) cyc.hitTimer = Math.max(0, cyc.hitTimer - dt);
        if (holdRaceField) {
          cyc.curSpeedMps = 0;
          cyc.isYielding = false;
          cyc.lowSpeedSec = 0;
          if (currentTrialMode === 'race') {
            cyc.stalledFrames += per60;
            if (cyc.stalledFrames > cyc.maxStalledFrames) cyc.maxStalledFrames = cyc.stalledFrames;
          }
          const cy = getRenderedGroundHeight(cyc.x, cyc.z);
          cyc.group.position.set(cyc.x, cy, cyc.z);
          cyc.group.rotation.z = Math.sin(elapsed * 2.4 + cyc.phase) * 0.03;
          obstacles[cycOffset + i].x = cyc.x;
          obstacles[cycOffset + i].z = cyc.z;
          obstacles[cycOffset + i].vx = 0;
          obstacles[cycOffset + i].vz = 0;
          continue;
        }
        let baseCycSpeed = currentTrialMode === 'race' ? cyc.speedMps * 1.56 : cyc.speedMps;
        if (currentTrialMode === 'race') {
          const gapBehind = playerCumDist - (cyc.totalDist - 48);
          if (lateRacePressureActive && challengerIds.has(cyc.id)) {
            const refPace = Math.max(pSpeed, 8.7);
            baseCycSpeed =
              gapBehind > 8
                ? THREE.MathUtils.clamp(refPace * (challengerSurgeBias + 0.12) + 1.4, 8.8, 13.6)
                : THREE.MathUtils.clamp(refPace * challengerSurgeBias + 0.35, 8.2, 12.8);
          } else if (lateRacePressureActive) {
            baseCycSpeed = THREE.MathUtils.clamp(baseCycSpeed * 1.24, 6.8, 11.2);
          } else if (gapBehind > 60) {
            baseCycSpeed += 2.1;
          } else if (gapBehind < -45) {
            baseCycSpeed *= 0.86;
          }
        }
        const avoid = computeAiAvoidance(
          cyc.progress,
          cyc.curLaneOffset,
          cyc.baseLaneOffset,
          baseCycSpeed,
          0.68,
          10.5,
          5.2,
          'cyclist',
          i,
          cyc.lowSpeedSec
        );
        const desiredSpeed = cyc.hitTimer > 0 ? Math.min(avoid.targetSpeed, cyc.speedMps * 0.35) : avoid.targetSpeed;
        cyc.curSpeedMps = THREE.MathUtils.damp(cyc.curSpeedMps, desiredSpeed, 5.5, dt);
        cyc.isYielding = cyc.curSpeedMps < Math.max(0.6, desiredSpeed * 0.25);
        cyc.lowSpeedSec = cyc.curSpeedMps < 0.55 ? cyc.lowSpeedSec + dt : 0;
        if (currentTrialMode === 'race') {
          if (cyc.curSpeedMps * 2.23694 < 0.5) {
            cyc.stalledFrames += per60;
            if (cyc.stalledFrames > cyc.maxStalledFrames) cyc.maxStalledFrames = cyc.stalledFrames;
          } else {
            cyc.stalledFrames = 0;
          }
        }
        const prevX = cyc.x;
        const prevZ = cyc.z;
        const step = advanceAlongCircuit(
          cyc.progress,
          cyc.curLaneOffset,
          avoid.targetLane,
          cyc.yaw,
          cyc.curSpeedMps,
          1.7,
          3.2,
          dt
        );
        cyc.progress = step.nextProgress;
        cyc.totalDist += cyc.curSpeedMps * dt;
        cyc.curLaneOffset = step.nextLane;
        cyc.x = step.x;
        cyc.z = step.z;
        cyc.yaw = step.yaw;
        const cy = getRenderedGroundHeight(cyc.x, cyc.z);
        cyc.group.position.set(cyc.x, cy, cyc.z);
        cyc.group.rotation.y = cyc.yaw;
        cyc.group.rotation.z = cyc.hitTimer > 0 ? Math.sin(elapsed * 18 + cyc.phase) * 0.28 : 0;
        for (let w = 0; w < cyc.wheels.length; w++) {
          cyc.wheels[w].rotation.x += (cyc.curSpeedMps / 0.32) * dt;
        }
        const pedalPhase = elapsed * cyc.curSpeedMps * 1.7 + cyc.phase;
        cyc.crank.rotation.x = pedalPhase;
        cyc.pedals[0].rotation.x = -pedalPhase;
        cyc.pedals[1].rotation.x = -pedalPhase;
        const leftPedalY = BIKE_BB_Y - BIKE_PEDAL_R * Math.sin(pedalPhase);
        const leftPedalZ = BIKE_BB_Z + BIKE_PEDAL_R * Math.cos(pedalPhase);
        const rightPedalY = BIKE_BB_Y + BIKE_PEDAL_R * Math.sin(pedalPhase);
        const rightPedalZ = BIKE_BB_Z - BIKE_PEDAL_R * Math.cos(pedalPhase);
        poseSagittalLimb(
          cyc.leftLeg, cyc.leftKnee,
          RIDER_HIP_Y, RIDER_HIP_Z,
          riderLocalY(leftPedalY), riderLocalZ(leftPedalZ),
          0.42, 0.46, true,
        );
        poseSagittalLimb(
          cyc.rightLeg, cyc.rightKnee,
          RIDER_HIP_Y, RIDER_HIP_Z,
          riderLocalY(rightPedalY), riderLocalZ(rightPedalZ),
          0.42, 0.46, true,
        );
        obstacles[cycOffset + i].x = cyc.x;
        obstacles[cycOffset + i].z = cyc.z;
        obstacles[cycOffset + i].vx = (cyc.x - prevX) / Math.max(0.001, dt);
        obstacles[cycOffset + i].vz = (cyc.z - prevZ) / Math.max(0.001, dt);
      }

      // Animate 1914 North Otago Brewery Horse-Drawn Dray (Thames North <-> Station Yards / northern freight exit)
      {
        const shuttle = activeBreweryShuttle();
        const prevVX = breweryDray.x;
        const prevVZ = breweryDray.z;
        const aheadInPath = Math.hypot(pX - breweryDray.x, pZ - breweryDray.z);
        const yieldForPlayer = aheadInPath < 8.5 && Math.sin(breweryDray.yaw) * (pX - breweryDray.x) + Math.cos(breweryDray.yaw) * (pZ - breweryDray.z) > 1.2;
        const drayDirZ = roadDirZ(Math.cos(breweryDray.yaw));
        const crossingHold = crossingHoldSpeed(crossings, breweryDray.x, breweryDray.z, drayDirZ, breweryDray.curSpeedMps, 3.4);
        let desiredDraySpd = yieldForPlayer ? 1.15 : breweryDray.speedMps;
        // Held at the crossing, the dray joins the queue: behind the others and behind the player's car.
        if (crossingHold !== null) {
          playerAsQueue[0].x = pX;
          playerAsQueue[0].z = pZ;
          const me = obstacles[breweryObsIndex];
          const behind = (list: Parameters<typeof roadQueueSpeed>[0]) =>
            roadQueueSpeed(list, me, breweryDray.x, breweryDray.z, drayDirZ, 3.4, 1.4);
          desiredDraySpd = Math.min(desiredDraySpd, crossingHold, behind(obstacles), behind(playerAsQueue));
        }
        if (breweryGoesNorth() && !breweryPassingNorth() && breweryDray.z < BREWERY_WAIT_Z + 14 && !westStripFree()) {
          desiredDraySpd = Math.min(desiredDraySpd, Math.sqrt(3.2 * Math.max(0, breweryDray.z - BREWERY_WAIT_Z)));
        }
        breweryDray.curSpeedMps = THREE.MathUtils.damp(breweryDray.curSpeedMps, desiredDraySpd, 4.5, dt);
        breweryDray.shuttleDist = (breweryDray.shuttleDist + breweryDray.curSpeedMps * dt) % shuttle.totalLen;
        const dPos = shuttle.sample(breweryDray.shuttleDist);
        breweryDray.x = dPos.x;
        breweryDray.z = dPos.z;
        breweryDray.yaw = dPos.yaw;

        const bPose = computeDrayGrounding(breweryDray.x, breweryDray.z, breweryDray.yaw, 1.82);
        const trotPhase = pivotGaitPhase(breweryDray, breweryDray.curSpeedMps * dt, dt, PIVOT_GAITS.draughtHorse, 1, 1.3);
        const trot = Math.sin(trotPhase) * PIVOT_GAITS.draughtHorse.amp * Math.min(1, breweryDray.curSpeedMps / 0.35);
        breweryDray.group.rotation.order = 'YXZ';
        breweryDray.group.position.set(breweryDray.x, bPose.y, breweryDray.z);
        breweryDray.group.rotation.y = breweryDray.yaw;
        breweryDray.group.rotation.x = bPose.rotX;
        breweryDray.group.rotation.z = bPose.rotZ;
        breweryDray.horseLegs[0].rotation.x = trot;
        breweryDray.horseLegs[1].rotation.x = -trot;
        breweryDray.horseLegs[2].rotation.x = -trot;
        breweryDray.horseLegs[3].rotation.x = trot;
        breweryDray.horseKnees[0].rotation.x = Math.max(0, -trot) * 0.42;
        breweryDray.horseKnees[1].rotation.x = Math.max(0, trot) * 0.42;
        breweryDray.horseKnees[2].rotation.x = Math.max(0, trot) * 0.42;
        breweryDray.horseKnees[3].rotation.x = Math.max(0, -trot) * 0.42;
        breweryDray.head.rotation.x = 0.1 + Math.sin(elapsed * 3.1) * 0.11;
        breweryDray.tail.rotation.z = Math.sin(elapsed * 4.4) * 0.2;
        for (let w = 0; w < breweryDray.cartWheels.length; w++) {
          breweryDray.cartWheels[w].rotation.x += (breweryDray.curSpeedMps / 0.56) * dt;
        }
        obstacles[breweryObsIndex].x = breweryDray.x;
        obstacles[breweryObsIndex].z = breweryDray.z;
        obstacles[breweryObsIndex].vx = (breweryDray.x - prevVX) / Math.max(0.001, dt);
        obstacles[breweryObsIndex].vz = (breweryDray.z - prevVZ) / Math.max(0.001, dt);

        // In Race mode when the player approaches the outward freight dray on Severn/Thames North, an unlashed oak cask can bounce off!
        if (currentTrialMode === 'race' && !holdRaceField && player) {
          breweryDray.dropCooldown -= dt;
          const distVanPlayer = Math.hypot(breweryDray.x - pX, breweryDray.z - pZ);
          if (breweryDray.dropCooldown <= 0 && distVanPlayer > 9 && distVanPlayer < 36) {
            breweryDray.dropCooldown = 3.2 + simRng.next() * 1.4;
            const slot = beerBarrels.find((b) => !b.active);
            if (slot) {
              const sinV = Math.sin(breweryDray.yaw);
              const cosV = Math.cos(breweryDray.yaw);
              const bx = breweryDray.x - sinV * 2.55;
              const bz = breweryDray.z - cosV * 2.55;
              const groundH = getRenderedGroundHeight(bx, bz);
              const toPlayerX = pX - bx;
              const toPlayerZ = pZ - bz;
              const toDist = Math.hypot(toPlayerX, toPlayerZ) || 1;
              const rollSpeed = 2.4 + simRng.next() * 0.8;
              slot.active = true;
              slot.age = 0;
              slot.x = bx;
              slot.z = bz;
              slot.y = groundH + 0.96;
              slot.vy = 1.05;
              slot.vx = (toPlayerX / toDist) * rollSpeed * 0.55 - sinV * 1.45;
              slot.vz = (toPlayerZ / toDist) * rollSpeed * 0.55 - cosV * 1.45;
              slot.yaw = breweryDray.yaw + (simRng.next() - 0.5) * 0.35;
              slot.group.position.set(slot.x, slot.y, slot.z);
              slot.group.rotation.y = slot.yaw;
              slot.group.visible = true;
              obstacles[slot.obsIndex].x = slot.x;
              obstacles[slot.obsIndex].z = slot.z;
              obstacles[slot.obsIndex].radius = 0.52;
            }
          }
        }
      }

        // Animate the 5 dedicated Race-Mode Articulated Animal Competitors (Horse, Sheep, Dog, Goose, Cat)
        if (currentTrialMode === 'race') {
          for (let i = 0; i < raceAnimals.length; i++) {
            const ra = raceAnimals[i];
            if (ra.hitTimer > 0) ra.hitTimer = Math.max(0, ra.hitTimer - dt);
            if (holdRaceField) {
              ra.curSpeedMps = 0;
              ra.isYielding = false;
              ra.lowSpeedSec = 0;
              ra.stalledFrames += per60;
              if (ra.stalledFrames > ra.maxStalledFrames) ra.maxStalledFrames = ra.stalledFrames;
              const ry = getRenderedGroundHeight(ra.x, ra.z);
              const idleBob = ra.species === 'goose' ? Math.abs(Math.sin(elapsed * 5.2 + ra.phase)) * 0.015 : 0;
              ra.group.position.set(ra.x, ry + idleBob, ra.z);
              ra.group.rotation.set(0, ra.yaw, 0);
              if (ra.headPivot) ra.headPivot.rotation.x = 0.08 + Math.sin(elapsed * 3.8 + ra.phase) * 0.14;
              if (ra.tailPivot) ra.tailPivot.rotation.z = Math.sin(elapsed * 6.5 + ra.phase) * 0.25;
              if (ra.leftWing && ra.rightWing) {
                const flap = Math.sin(elapsed * 8.5 + ra.phase) * 0.35;
                ra.leftWing.rotation.z = 0.25 + flap;
                ra.rightWing.rotation.z = -0.25 - flap;
              }
              if (ra.legPivots && ra.species === 'horse') {
                ra.legPivots[0].rotation.x = Math.max(0, Math.sin(elapsed * 4.5)) * 0.32;
              }
              obstacles[ra.obsIndex].x = ra.x;
              obstacles[ra.obsIndex].z = ra.z;
              obstacles[ra.obsIndex].vx = 0;
              obstacles[ra.obsIndex].vz = 0;
              continue;
            }

            const gapBehind = playerCumDist - (ra.totalDist - 48);
            const isChallenger = challengerIds.has(ra.id);
            let targetSpeed = ra.speedMps;

            if (lateRacePressureActive && isChallenger) {
              const refPace = Math.max(pSpeed, 8.7);
              targetSpeed =
                gapBehind > 8
                  ? THREE.MathUtils.clamp(
                      refPace * (challengerSurgeBias + 0.13) + Math.min(2.2, gapBehind * 0.04),
                      8.6,
                      13.6
                    )
                  : THREE.MathUtils.clamp(refPace * challengerSurgeBias + 0.35, 8.2, 12.8);
            } else if (lateRacePressureActive) {
              targetSpeed = THREE.MathUtils.clamp(
                ra.speedMps * 1.2 + (gapBehind > 22 ? 2.0 : 0),
                7.2,
                11.4
              );
            } else {
              if (gapBehind > 50) targetSpeed += 2.4;
              else if (gapBehind > 22) targetSpeed += 1.0;
              else if (gapBehind < -42) targetSpeed *= 0.84;
            }

            if (ra.hitTimer > 0) targetSpeed *= 0.42;

            const desiredLane = THREE.MathUtils.clamp(
              ra.baseLaneOffset + Math.sin(elapsed * 0.52 + ra.phase) * 0.75,
              -4.6,
              4.6
            );
            const raAvoid = computeAiAvoidance(
              ra.progress,
              ra.curLaneOffset,
              desiredLane,
              targetSpeed,
              ra.radius,
              9.5,
              5.2,
              'animal',
              i,
              ra.lowSpeedSec
            );
            ra.curSpeedMps = THREE.MathUtils.damp(ra.curSpeedMps, raAvoid.targetSpeed, 4.6, dt);
            ra.isYielding = ra.curSpeedMps < Math.max(0.6, targetSpeed * 0.25);
            ra.lowSpeedSec = ra.curSpeedMps < 0.55 ? ra.lowSpeedSec + dt : 0;
            if (ra.curSpeedMps * 2.23694 < 0.5) {
              ra.stalledFrames += per60;
              if (ra.stalledFrames > ra.maxStalledFrames) ra.maxStalledFrames = ra.stalledFrames;
            } else {
              ra.stalledFrames = 0;
            }
            const prevAX = ra.x;
            const prevAZ = ra.z;
            const aStep = advanceAlongCircuit(
              ra.progress,
              ra.curLaneOffset,
              raAvoid.targetLane,
              ra.yaw,
              ra.curSpeedMps,
              1.6,
              2.4,
              dt
            );
            ra.progress = aStep.nextProgress;
            ra.totalDist += ra.curSpeedMps * dt;
            ra.curLaneOffset = aStep.nextLane;
            ra.x = aStep.x;
            ra.z = aStep.z;
            ra.yaw = aStep.yaw;
            const ay = getRenderedGroundHeight(ra.x, ra.z);

            const freq = ra.species === 'horse' ? 9.5 : ra.species === 'goose' ? 14.5 : 13.5;
            const stridePhase = elapsed * freq + ra.phase;
            const hop =
              ra.species === 'horse'
                ? Math.abs(Math.sin(stridePhase)) * 0.08
                : ra.species === 'sheep'
                  ? Math.abs(Math.sin(stridePhase)) * 0.09
                  : ra.species === 'dog'
                    ? Math.abs(Math.sin(stridePhase)) * 0.075
                    : ra.species === 'cat'
                      ? Math.abs(Math.sin(stridePhase)) * 0.055
                      : Math.abs(Math.sin(stridePhase)) * 0.045;

            ra.group.position.set(ra.x, ay + hop, ra.z);
            ra.group.rotation.y = ra.yaw;
            ra.group.rotation.z =
              ra.hitTimer > 0
                ? Math.sin(elapsed * 20 + ra.phase) * 0.34
                : ra.species === 'goose'
                  ? Math.sin(stridePhase) * 0.14
                  : 0;
            ra.group.rotation.x =
              ra.species === 'cat' || ra.species === 'dog'
                ? Math.sin(stridePhase) * 0.08
                : 0;

            if (ra.legPivots && ra.legPivots.length >= 4) {
              const amp = ra.species === 'horse' ? 0.68 : 0.62;
              const frontSwing = Math.sin(stridePhase) * amp;
              const rearSwing = Math.sin(stridePhase + Math.PI * 0.72) * amp;
              ra.legPivots[0].rotation.x = frontSwing;
              ra.legPivots[1].rotation.x = -frontSwing * 0.9;
              ra.legPivots[2].rotation.x = rearSwing;
              ra.legPivots[3].rotation.x = -rearSwing * 0.9;
              if (ra.kneePivots && ra.kneePivots.length >= 4) {
                ra.kneePivots[0].rotation.x = Math.max(0, -frontSwing) * 0.55;
                ra.kneePivots[1].rotation.x = Math.max(0, frontSwing) * 0.55;
                ra.kneePivots[2].rotation.x = Math.max(0, -rearSwing) * 0.55;
                ra.kneePivots[3].rotation.x = Math.max(0, rearSwing) * 0.55;
              }
            }
            if (ra.headPivot) {
              ra.headPivot.rotation.x = 0.12 + Math.sin(stridePhase) * 0.16;
            }
            if (ra.tailPivot) {
              ra.tailPivot.rotation.z = Math.sin(stridePhase * 1.1) * 0.32;
            }
            if (ra.leftWing && ra.rightWing) {
              const flap = Math.sin(elapsed * 18 + ra.phase) * 0.72;
              ra.leftWing.rotation.z = 0.55 + flap;
              ra.rightWing.rotation.z = -0.55 - flap;
            }
            if (ra.neck) {
              ra.neck.rotation.x = 0.32 + Math.sin(elapsed * 12 + ra.phase) * 0.08;
            }

            obstacles[ra.obsIndex].x = ra.x;
            obstacles[ra.obsIndex].z = ra.z;
            obstacles[ra.obsIndex].vx = (ra.x - prevAX) / Math.max(0.001, dt);
            obstacles[ra.obsIndex].vz = (ra.z - prevAZ) / Math.max(0.001, dt);
          }
        }

        for (let i = 0; i < beerBarrels.length; i++) {
          const b = beerBarrels[i];
          if (!b.active) continue;
          b.age += dt;
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.vx = THREE.MathUtils.damp(b.vx, 0, 0.45, dt);
          b.vz = THREE.MathUtils.damp(b.vz, 0, 0.45, dt);
          b.vy -= 14.5 * dt;
          b.y += b.vy * dt;
          const groundH = getRenderedGroundHeight(b.x, b.z) + 0.35;
          if (b.y < groundH) {
            b.y = groundH;
            b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * 0.45 : 0;
          }
          const rollSpd = Math.hypot(b.vx, b.vz);
          b.rollMesh.rotation.x += (rollSpd / 0.35) * dt;
          b.group.position.set(b.x, b.y, b.z);
          obstacles[b.obsIndex].x = b.x;
          obstacles[b.obsIndex].z = b.z;
          obstacles[b.obsIndex].vx = b.vx;
          obstacles[b.obsIndex].vz = b.vz;

          const distB = player ? Math.hypot(b.x - pX, b.z - pZ) : 0;
          if (b.age > 11.5 || (!lateRacePressureActive && b.age > 3.5) || distB > 55) {
            b.active = false;
            b.group.visible = false;
            obstacles[b.obsIndex].radius = 0;
            obstacles[b.obsIndex].x = -9999;
            obstacles[b.obsIndex].z = -9999;
          }
        }

      // Persistent smooth physical separation among AI vehicles & static road hazards
      // Updates progress & curLaneOffset directly so next frame never snaps back into overlap.
      const shiftCircuitActor = (
        actor: {
          progress: number;
          curLaneOffset: number;
          curSpeedMps: number;
          x: number;
          z: number;
          yaw: number;
          group: THREE.Group;
        },
        obsSlotIdx: number,
        dx: number,
        dz: number,
        groundKind: 'dray' | 'car' | 'cyclist'
      ) => {
        const frame = sampleCircuitLoop(actor.progress, actor.curLaneOffset);
        const dLong = THREE.MathUtils.clamp(dx * frame.fx + dz * frame.fz, -0.18 * per60, 0.18 * per60);
        const dLat = THREE.MathUtils.clamp(dx * frame.nx + dz * frame.nz, -0.1 * per60, 0.1 * per60);
        actor.progress = (actor.progress + dLong + TOTAL_CIRCUIT_LEN) % TOTAL_CIRCUIT_LEN;
        actor.curLaneOffset = laneBesideIsland(
          actor.progress,
          THREE.MathUtils.clamp(actor.curLaneOffset + dLat, -5.6, 5.6),
          groundKind === 'cyclist' ? 0.4 : 1
        );
        actor.curSpeedMps = Math.max(1.4, actor.curSpeedMps * Math.pow(0.92, per60));
        const shifted = sampleCircuitLoop(actor.progress, actor.curLaneOffset);
        actor.x = shifted.x;
        actor.z = shifted.z;
        if (groundKind === 'dray') {
          const gPose = computeDrayGrounding(actor.x, actor.z, actor.yaw);
          actor.group.position.set(actor.x, gPose.y, actor.z);
          actor.group.rotation.x = gPose.rotX;
          actor.group.rotation.z = gPose.rotZ;
        } else if (groundKind === 'car') {
          const gPose = computeCarGrounding(actor.x, actor.z, actor.yaw);
          actor.group.position.set(actor.x, gPose.y, actor.z);
          actor.group.rotation.x = gPose.rotX;
          actor.group.rotation.z = gPose.rotZ;
        } else {
          actor.group.position.set(actor.x, getRenderedGroundHeight(actor.x, actor.z), actor.z);
        }
        obstacles[obsSlotIdx].x = actor.x;
        obstacles[obsSlotIdx].z = actor.z;
      };

      const roadBodies: {
        x: number;
        z: number;
        r: number;
        mobile: boolean;
        /** C-098: just struck, so the contact world has it in hand; shifted here as well, it would be put back into the car. */
        held?: boolean;
        applyShift?: (dx: number, dz: number) => { x: number; z: number };
      }[] = [];
      const struck = (slot: number): boolean => (obstacles[slot].shove?.shakenSec ?? 0) > 0;
      for (let i = 0; i < movingDrays.length; i++) {
        const md = movingDrays[i];
        roadBodies.push({
          x: md.x,
          z: md.z,
          r: 1.75,
          mobile: true,
          held: struck(i),
          applyShift: (dx, dz) => {
            shiftCircuitActor(md, i, dx, dz, 'dray');
            return { x: md.x, z: md.z };
          },
        });
      }
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        roadBodies.push({
          x: mc.x,
          z: mc.z,
          r: 1.55,
          mobile: true,
          held: struck(obsOffset + i),
          applyShift: (dx, dz) => {
            shiftCircuitActor(mc, obsOffset + i, dx, dz, 'car');
            return { x: mc.x, z: mc.z };
          },
        });
      }
      roadBodies.push({
        x: breweryDray.x,
        z: breweryDray.z,
        r: 1.75,
        mobile: false,
      });
      for (let i = 0; i < movingCyclists.length; i++) {
        const cyc = movingCyclists[i];
        roadBodies.push({
          x: cyc.x,
          z: cyc.z,
          r: 0.68,
          mobile: true,
          applyShift: (dx, dz) => {
            shiftCircuitActor(cyc, cycOffset + i, dx, dz, 'cyclist');
            return { x: cyc.x, z: cyc.z };
          },
        });
      }
      for (let i = 0; i < parkedCarSpecs.length; i++) {
        roadBodies.push({ x: parkedCarSpecs[i].x, z: parkedCarSpecs[i].z, r: 1.55, mobile: false });
      }
      for (let i = 0; i < ROAD_OBSTRUCTIONS.length; i++) {
        roadBodies.push({ x: ROAD_OBSTRUCTIONS[i].x, z: ROAD_OBSTRUCTIONS[i].z, r: ROAD_OBSTRUCTIONS[i].radius, mobile: false });
      }
      for (let a = 0; a < roadBodies.length; a++) {
        const bA = roadBodies[a];
        if (!bA.mobile) continue;
        for (let b = a + 1; b < roadBodies.length; b++) {
          const bB = roadBodies[b];
          const dx = bA.x - bB.x;
          const dz = bA.z - bB.z;
          const minR = bA.r + bB.r;
          const dSq = dx * dx + dz * dz;
          if (dSq < minR * minR) {
            const d = Math.sqrt(dSq) || 0.001;
            const pen = minR - d;
            const nx = dx / d;
            const nz = dz / d;
            if (bB.mobile) {
              const resA = bA.held ? null : bA.applyShift?.(nx * pen * 0.5, nz * pen * 0.5);
              const resB = bB.held ? null : bB.applyShift?.(-nx * pen * 0.5, -nz * pen * 0.5);
              if (resA) {
                bA.x = resA.x;
                bA.z = resA.z;
              }
              if (resB) {
                bB.x = resB.x;
                bB.z = resB.z;
              }
            } else if (!bA.held) {
              const resA = bA.applyShift?.(nx * pen, nz * pen);
              if (resA) {
                bA.x = resA.x;
                bA.z = resA.z;
              }
            }
          }
        }
      }

      // Cats bolt along the kerb. Geese waddle the same way, then run from the car.
      for (let i = 0; i < streetCats.length; i++) {
        const cat = streetCats[i];
        const distCar = Math.hypot(pX - cat.x, pZ - cat.z);
        if (distCar < 8 && pSpeed > 0.7) cat.flee = Math.max(cat.flee, 1.5);
        else cat.flee = Math.max(0, cat.flee - dt);
        if (Math.abs(cat.vx) > 0.02 || Math.abs(cat.vz) > 0.02) {
          cat.x = Math.min(cat.maxX, Math.max(cat.minX, cat.x + cat.vx * dt));
          cat.z = Math.min(cat.maxZ, Math.max(cat.minZ, cat.z + cat.vz * dt));
          cat.vx = THREE.MathUtils.damp(cat.vx, 0, 5.5, dt);
          cat.vz = THREE.MathUtils.damp(cat.vz, 0, 5.5, dt);
        }
        let dirX = 0;
        let dirZ = 0;
        let spd = 0;
        let moved = 0;
        if (cat.flee > 0) {
          dirX = cat.x - pX;
          dirZ = cat.z - pZ;
          spd = 3.3;
        } else if (!cat.sit) {
          const tx = (cat.minX + cat.maxX) * 0.5 + Math.sin(elapsed * 0.45 + cat.phase) * (cat.maxX - cat.minX) * 0.35;
          const tz = (cat.minZ + cat.maxZ) * 0.5 + Math.cos(elapsed * 0.38 + cat.phase) * (cat.maxZ - cat.minZ) * 0.35;
          dirX = tx - cat.x;
          dirZ = tz - cat.z;
          spd = 0.38;
        }
        const len = Math.hypot(dirX, dirZ);
        if (spd > 0.05 && len > 0.05) {
          const nx = Math.min(cat.maxX, Math.max(cat.minX, cat.x + (dirX / len) * spd * dt));
          const nz = Math.min(cat.maxZ, Math.max(cat.minZ, cat.z + (dirZ / len) * spd * dt));
          moved = dt > 0 ? Math.hypot(nx - cat.x, nz - cat.z) / dt : 0;
          cat.x = nx;
          cat.z = nz;
          const face = Math.atan2(dirX, dirZ);
          cat.yaw += shortestAngleDiff(cat.yaw, face) * Math.min(1, dt * 8);
        }
        // Diagonal-pair walk/trot gait: stride rate follows ground speed, legs at rest when still.
        const gaitAmp = moved > 0.05 ? PIVOT_GAITS.cat.amp : 0;
        const gaitPhase = pivotGaitPhase(cat, moved * dt, dt, PIVOT_GAITS.cat, cat.group.scale.x, cat.phase);
        const swingA = Math.sin(gaitPhase) * gaitAmp;
        cat.legs[0].rotation.x = swingA;
        cat.legs[3].rotation.x = swingA;
        cat.legs[1].rotation.x = -swingA;
        cat.legs[2].rotation.x = -swingA;
        const cy = getRenderedGroundHeight(cat.x, cat.z);
        cat.group.position.set(cat.x, cy, cat.z);
        cat.group.rotation.y = cat.yaw;
        cat.tail.rotation.y = Math.sin(elapsed * (cat.flee > 0 ? 16 : 4) + cat.phase) * (cat.flee > 0 ? 0.8 : 0.35);
      }

      for (let i = 0; i < streetGeese.length; i++) {
        const goose = streetGeese[i];
        const distCar = Math.hypot(pX - goose.x, pZ - goose.z);
        if (distCar < 13 && (pSpeed > 1.4 || badDrive > 0.2 || hornFired)) goose.flee = Math.max(goose.flee, 2.2);
        else goose.flee = Math.max(0, goose.flee - dt);
        if (Math.abs(goose.vx) > 0.02 || Math.abs(goose.vz) > 0.02) {
          goose.x = Math.min(goose.maxX, Math.max(goose.minX, goose.x + goose.vx * dt));
          goose.z = Math.min(goose.maxZ, Math.max(goose.minZ, goose.z + goose.vz * dt));
          goose.vx = THREE.MathUtils.damp(goose.vx, 0, 5.5, dt);
          goose.vz = THREE.MathUtils.damp(goose.vz, 0, 5.5, dt);
        }
        const midX = (goose.minX + goose.maxX) * 0.5;
        const midZ = (goose.minZ + goose.maxZ) * 0.5;
        let dirX: number;
        let dirZ: number;
        let spd: number;
        if (goose.flee > 0) {
          dirX = goose.x - pX + (goose.x - midX) * 0.35;
          dirZ = midZ - goose.z;
          spd = 2.6;
        } else {
          dirX = midX + Math.sin(elapsed * 0.33 + goose.phase) * (goose.maxX - goose.minX) * 0.38 - goose.x;
          dirZ = midZ + Math.cos(elapsed * 0.27 + goose.phase) * (goose.maxZ - goose.minZ) * 0.38 - goose.z;
          spd = 0.42;
        }
        const len = Math.hypot(dirX, dirZ) || 1;
        goose.x = Math.min(goose.maxX, Math.max(goose.minX, goose.x + (dirX / len) * spd * dt));
        goose.z = Math.min(goose.maxZ, Math.max(goose.minZ, goose.z + (dirZ / len) * spd * dt));
        const face = Math.atan2(dirX, dirZ);
        goose.yaw += shortestAngleDiff(goose.yaw, face) * Math.min(1, dt * 6);
        const gy = getRenderedGroundHeight(goose.x, goose.z);
        const step = Math.abs(Math.sin(elapsed * (goose.flee > 0 ? 14 : 6) + goose.phase));
        goose.group.position.set(goose.x, gy + (spd > 0.8 ? step * 0.04 : 0), goose.z);
        goose.group.rotation.y = goose.yaw;
        goose.group.rotation.z = Math.sin(elapsed * 6 + goose.phase) * (spd > 0.8 ? 0.12 : 0.05);
        goose.neck.rotation.x = goose.flee > 0 ? 0.38 : Math.sin(elapsed * 2.2 + goose.phase) * 0.16;
        const flap = goose.flee > 0 ? Math.sin(elapsed * 18 + goose.phase) * 0.5 : 0.05;
        goose.leftWing.rotation.z = flap;
        goose.rightWing.rotation.z = -flap;
      }

      // The beat constable gives chase when the car is driven recklessly nearby.
      for (let i = 0; i < beatConstables.length; i++) {
        const cop = beatConstables[i];
        if (cop.stumbleTimer > 0) cop.stumbleTimer = Math.max(0, cop.stumbleTimer - dt);
        if (Math.abs(cop.knockVx) > 0.02 || Math.abs(cop.knockVz) > 0.02) {
          cop.x += cop.knockVx * dt;
          cop.z += cop.knockVz * dt;
          cop.knockVx = THREE.MathUtils.damp(cop.knockVx, 0, 5.5, dt);
          cop.knockVz = THREE.MathUtils.damp(cop.knockVz, 0, 5.5, dt);
        }
        const distCar = Math.hypot(pX - cop.x, pZ - cop.z);
        const distHome = Math.hypot(pX - cop.homeX, pZ - cop.homeZ);
        const grudgeLive = kiwiGrudgeActive && !arthurTourSuppressGrudge;
        const reckless =
          !arthurTourSuppressGrudge &&
          ((grudgeLive && distCar < 38) ||
            (distHome < 70 &&
              (badDrive > 0.42 || hornFired || (currentTrialMode !== 'race' && pSpeed > 9 && distCar < 26))));
        if (arthurTourSuppressGrudge) {
          cop.chasing = false;
          cop.chaseLeft = 0;
        } else if (reckless) {
          cop.chasing = true;
          cop.chaseLeft = grudgeLive ? 5.0 : 3.4;
        } else {
          cop.chaseLeft = Math.max(0, cop.chaseLeft - dt);
          if (cop.chaseLeft <= 0 || (!grudgeLive && distHome > 78)) cop.chasing = false;
        }

        let targetX = cop.homeX + Math.sin(elapsed * 0.32 + cop.phase) * 8;
        let targetZ = cop.homeZ;
        let desired = 1.05;
        if (cop.chasing) {
          const fwdX = Math.sin(pYaw);
          const fwdZ = Math.cos(pYaw);
          targetX = pX - fwdX * 2.35;
          targetZ = grudgeLive ? pZ - fwdZ * 2.35 : Math.min(-3.8, pZ - fwdZ * 2.35);
          desired = distCar > 2.5 ? 5.6 : 0;
        }
        cop.speed = THREE.MathUtils.damp(cop.speed, cop.stumbleTimer > 0 ? 0 : desired, 6, dt);
        if (cop.speed > 0.15) {
          const toX = targetX - cop.x;
          const toZ = targetZ - cop.z;
          const distT = Math.hypot(toX, toZ) || 1;
          let nextX = cop.x + (toX / distT) * cop.speed * dt;
          let nextZ = cop.z + (toZ / distT) * cop.speed * dt;
          if (!grudgeLive) {
            nextZ = Math.min(-3.8, nextZ);
          }
          const carDx = nextX - pX;
          const carDz = nextZ - pZ;
          const carD = Math.hypot(carDx, carDz);
          if (carD < 2.15 && carD > 0.001) {
            nextX = pX + (carDx / carD) * 2.15;
            nextZ = grudgeLive ? pZ + (carDz / carD) * 2.15 : Math.min(-3.8, pZ + (carDz / carD) * 2.15);
          }
          for (let c = 0; c < activeColliders.length; c++) {
            const box = activeColliders[c];
            const pad = 0.45;
            if (nextX > box.minX - pad && nextX < box.maxX + pad && nextZ > box.minZ - pad && nextZ < box.maxZ + pad) {
              const dxMin = Math.abs(nextX - (box.minX - pad));
              const dxMax = Math.abs(box.maxX + pad - nextX);
              const dzMin = Math.abs(nextZ - (box.minZ - pad));
              const dzMax = Math.abs(box.maxZ + pad - nextZ);
              const m = Math.min(dxMin, dxMax, dzMin, dzMax);
              if (m === dxMin) nextX = box.minX - pad;
              else if (m === dxMax) nextX = box.maxX + pad;
              else if (m === dzMin) nextZ = box.minZ - pad;
              else nextZ = box.maxZ + pad;
            }
          }
          const moveYaw = Math.atan2(nextX - cop.x, nextZ - cop.z);
          if (Math.hypot(nextX - cop.x, nextZ - cop.z) > 0.004 * per60) {
            cop.yaw += shortestAngleDiff(cop.yaw, moveYaw) * Math.min(1, dt * 9);
          }
          cop.x = nextX;
          cop.z = nextZ;
        } else if (cop.chasing) {
          const faceYaw = Math.atan2(pX - cop.x, pZ - cop.z);
          cop.yaw += shortestAngleDiff(cop.yaw, faceYaw) * Math.min(1, dt * 8);
        }
        const copY = getRenderedGroundHeight(cop.x, cop.z);
        cop.group.position.set(cop.x, copY, cop.z);
        cop.group.rotation.y = cop.yaw;
        cop.group.rotation.z = cop.stumbleTimer > 0 ? Math.sin(elapsed * 16) * 0.24 : 0;
        const running = cop.speed > 2.2;
        const phase = elapsed * (running ? 11 : 4.2) + cop.phase;
        const stride = Math.sin(phase) * (running ? 0.7 : cop.speed > 0.3 ? 0.4 : 0);
        cop.leftLeg.rotation.x = stride;
        cop.rightLeg.rotation.x = -stride;
        cop.leftKnee.rotation.x = Math.max(0, -Math.cos(phase)) * (running ? 0.55 : 0.35);
        cop.rightKnee.rotation.x = Math.max(0, Math.cos(phase)) * (running ? 0.55 : 0.35);
        if (cop.chasing && distCar < 5) {
          cop.rightArm.rotation.x = -2.05 + Math.sin(elapsed * 10) * 0.28;
          cop.rightElbow.rotation.x = -0.3;
          cop.leftArm.rotation.x = -0.4;
          cop.leftElbow.rotation.x = -0.5;
        } else {
          cop.leftArm.rotation.x = -stride * 0.7;
          cop.rightArm.rotation.x = stride * 0.7;
          cop.leftElbow.rotation.x = -0.28;
          cop.rightElbow.rotation.x = -0.28;
        }
        cop.head.rotation.y = cop.chasing ? 0 : Math.sin(elapsed * 1.1) * 0.3;
      }

      // Animate Constable Finch watching Thames North speed trap with pocket watch (or waving in Race mode)
      const distTrap = Math.hypot(pX - SPEED_TRAP_ZONE.constableX, pZ - SPEED_TRAP_ZONE.constableZ);
      const fastAlert = currentTrialMode !== 'race' && distTrap < 24 && pSpeed > 9.6;
      const raceCheerWave = currentTrialMode === 'race' && distTrap < 26;
      constableFinch.rightArm.rotation.x = fastAlert
        ? -2.1 + Math.sin(elapsed * 9) * 0.25
        : raceCheerWave
          ? -2.35 + Math.sin(elapsed * 6.2) * 0.32
          : -0.75;
      constableFinch.rightElbow.rotation.x = fastAlert || raceCheerWave ? -0.35 : -0.65;
      constableFinch.leftArm.rotation.x = -0.65;
      constableFinch.leftElbow.rotation.x = -0.75;
      constableFinch.headPivot.rotation.y = fastAlert ? 0 : Math.sin(elapsed * 1.2) * 0.25;
      if (distTrap < 28) {
        constableFinch.group.rotation.y = Math.atan2(pX - SPEED_TRAP_ZONE.constableX, pZ - SPEED_TRAP_ZONE.constableZ);
      } else {
        constableFinch.group.rotation.y = -Math.PI / 2;
      }

      // Coastal seagulls wheeling above harbour
      const windDrift = windMps * 0.04;
      for (let i = 0; i < seagulls.length; i++) {
        const sg = seagulls[i];
        const angle = elapsed * (sg.speed + windDrift * 0.2) + sg.phase;
        const gx = sg.centerX + Math.cos(angle) * sg.orbitR;
        const gz = sg.centerZ + Math.sin(angle) * sg.orbitR;
        const gy = sg.baseY + Math.sin(elapsed * 1.4 + sg.phase) * 0.9;
        sg.group.position.set(gx, gy, gz);
        sg.group.rotation.y = -angle;
        const flap = Math.sin(elapsed * 7.5 + sg.phase) * 0.45;
        sg.leftWing.rotation.z = flap;
        sg.rightWing.rotation.z = -flap;
      }

      // Animate Scottish Bagpiper ("Angus MacLeod"): plays pipes, bolts fast on approach, still hittable
      const distPiperCar = Math.hypot(pX - piper.x, pZ - piper.z);

      if (piper.state === 'down') {
        piper.downTimer -= dt;
        piper.panicLevel = 0;
        piperBodyPivot.rotation.x = THREE.MathUtils.damp(piperBodyPivot.rotation.x, -Math.PI * 0.47, 14, dt);
        piperBodyPivot.rotation.z = THREE.MathUtils.damp(piperBodyPivot.rotation.z, 0.24, 14, dt);
        piperBodyPivot.position.y = THREE.MathUtils.damp(piperBodyPivot.position.y, 0.18, 12, dt);

        if (piper.downTimer <= 0) {
          piper.state = 'fleeing';
          piper.panicTimer = 2.4;
          piper.dodgeSeed = -piper.dodgeSeed;
          if (distPiperCar < 2.8) {
            // U-063: stand up 3 m from the car on a spot no prop or wall occupies.
            const up = chooseRecoverySpot({ x: pX, z: pZ, yaw: pYaw }, piper.x, piper.z, figureSpotIsFree);
            piper.x = up.x;
            piper.z = up.z;
          }
        }
      } else {
        // Recover upright posture cleanly
        piperBodyPivot.rotation.x = THREE.MathUtils.damp(piperBodyPivot.rotation.x, piper.state === 'fleeing' ? 0.22 : 0, 12, dt);
        piperBodyPivot.rotation.z = THREE.MathUtils.damp(piperBodyPivot.rotation.z, 0, 12, dt);
        piperBodyPivot.position.y = THREE.MathUtils.damp(piperBodyPivot.position.y, 0, 12, dt);

        // Check collision / run-over hit across car center and front/rear bumpers
        const fwdCarX = Math.sin(pYaw);
        const fwdCarZ = Math.cos(pYaw);
        const distFrontBumper = Math.hypot(pX + fwdCarX * 1.25 - piper.x, pZ + fwdCarZ * 1.25 - piper.z);
        const distRearBumper = Math.hypot(pX - fwdCarX * 1.25 - piper.x, pZ - fwdCarZ * 1.25 - piper.z);
        const piperHit = pSpeed > 0.75 && (distPiperCar < 1.95 || distFrontBumper < 1.32 || distRearBumper < 1.25);
        if (piperHit) {
          piper.state = 'down';
          piper.downTimer = 6.5;
          piper.panicTimer = 0;
          piper.panicLevel = 0;
          piper.vx = 0;
          piper.vz = 0;
          piper.justHit = true;
          piper.noFlee = false;

          // U-063: thrown away from the car onto his back, on a spot where his whole lying body is
          // clear of crates, posts, walls and the car (piperLanding.ts).
          const fall = chooseFallSpot({ x: pX, z: pZ, yaw: pYaw }, piper.x, piper.z, figureSpotIsFree);
          piper.x = fall.x;
          piper.z = fall.z;
          piper.yaw = fall.yaw;
          lastPiperFall = fall;
        } else {
          // Determine whether the Model T is trying to run him over or rushing near him
          const toPiperX = (piper.x - pX) / (distPiperCar || 1);
          const toPiperZ = (piper.z - pZ) / (distPiperCar || 1);
          const aimedAtPiper = toPiperX * fwdCarX + toPiperZ * fwdCarZ > 0.25;
          const threatClose =
            !piper.noFlee &&
            (distPiperCar < 12.5 ||
              (distPiperCar < 24 && pSpeed > 2.2 && aimedAtPiper) ||
              (distPiperCar < 25 && hornFired));

          if (threatClose) {
            if (piper.state !== 'fleeing') {
              piper.dodgeSeed = simRng.next() < 0.5 ? 1 : -1;
            }
            piper.state = 'fleeing';
            piper.panicTimer = Math.max(piper.panicTimer, 2.5);
          } else if (piper.panicTimer > 0) {
            piper.panicTimer = Math.max(0, piper.panicTimer - dt);
            if (piper.panicTimer <= 0 && distPiperCar > 22) {
              piper.state = 'playing';
            }
          }

          if (piper.state === 'fleeing') {
            const awayX = piper.x - pX;
            const awayZ = piper.z - pZ;
            const awayLen = Math.hypot(awayX, awayZ) || 1;
            const perpX = -awayZ / awayLen;
            const perpZ = awayX / awayLen;
            // Dodge sideways slightly while sprinting fast enough to chase down
            const dodgeWeight = distPiperCar < 10 ? 0.30 * piper.dodgeSeed : 0.14 * piper.dodgeSeed;
            let desX = awayX / awayLen + perpX * dodgeWeight;
            let desZ = awayZ / awayLen + perpZ * dodgeWeight;
            const desLen = Math.hypot(desX, desZ) || 1;
            desX /= desLen;
            desZ /= desLen;

            const fleeSpeed = distPiperCar < 10 ? 5.2 : 4.5;
            piper.vx = THREE.MathUtils.damp(piper.vx, desX * fleeSpeed, 9.5, dt);
            piper.vz = THREE.MathUtils.damp(piper.vz, desZ * fleeSpeed, 9.5, dt);
            piper.panicLevel = Math.max(0.35, Math.min(1, 1.15 - distPiperCar / 26));
          } else if (piper.noFlee) {
            // QA deterministic target mode: hold lane while playing pipes until struck
            piper.vx = 0;
            piper.vz = 0;
            piper.panicLevel = THREE.MathUtils.damp(piper.panicLevel, 0, 5, dt);
          } else {
            // Calm Harbour St patrol while playing bagpipes
            if (piper.x > 34) piper.patrolDir = -1;
            else if (piper.x < -34) piper.patrolDir = 1;
            const targetZ = 4.2;
            const dzHome = THREE.MathUtils.clamp((targetZ - piper.z) * 0.8, -0.9, 0.9);
            piper.vx = THREE.MathUtils.damp(piper.vx, piper.patrolDir * 1.25, 4, dt);
            piper.vz = THREE.MathUtils.damp(piper.vz, dzHome, 4, dt);
            piper.panicLevel = THREE.MathUtils.damp(piper.panicLevel, 0, 5, dt);
          }

          let nextPx = THREE.MathUtils.clamp(piper.x + piper.vx * dt, -158, 102);
          let nextPz = THREE.MathUtils.clamp(piper.z + piper.vz * dt, -152, 200);

          // Keep bagpiper out of buildings, blockades & crates
          for (let c = 0; c < activeColliders.length; c++) {
            const box = activeColliders[c];
            if (
              nextPx > box.minX - 0.65 &&
              nextPx < box.maxX + 0.65 &&
              nextPz > box.minZ - 0.65 &&
              nextPz < box.maxZ + 0.65
            ) {
              const dxMin = Math.abs(nextPx - (box.minX - 0.65));
              const dxMax = Math.abs(box.maxX + 0.65 - nextPx);
              const dzMin = Math.abs(nextPz - (box.minZ - 0.65));
              const dzMax = Math.abs(box.maxZ + 0.65 - nextPz);
              const m = Math.min(dxMin, dxMax, dzMin, dzMax);
              if (m === dxMin) {
                nextPx = box.minX - 0.65;
                piper.vz += (piper.z >= (box.minZ + box.maxZ) * 0.5 ? 1 : -1) * 1.8 * per60;
              } else if (m === dxMax) {
                nextPx = box.maxX + 0.65;
                piper.vz += (piper.z >= (box.minZ + box.maxZ) * 0.5 ? 1 : -1) * 1.8 * per60;
              } else if (m === dzMin) {
                nextPz = box.minZ - 0.65;
                piper.vx += (piper.x >= (box.minX + box.maxX) * 0.5 ? 1 : -1) * 1.8 * per60;
              } else {
                nextPz = box.maxZ + 0.65;
                piper.vx += (piper.x >= (box.minX + box.maxX) * 0.5 ? 1 : -1) * 1.8 * per60;
              }
            }
          }
          for (let o = 0; o < ROAD_OBSTRUCTIONS.length; o++) {
            const obs = ROAD_OBSTRUCTIONS[o];
            const odx = nextPx - obs.x;
            const odz = nextPz - obs.z;
            const minR = obs.radius + 0.45;
            const dSq = odx * odx + odz * odz;
            if (dSq < minR * minR) {
              const d = Math.sqrt(dSq) || 0.01;
              nextPx = obs.x + (odx / d) * minR;
              nextPz = obs.z + (odz / d) * minR;
            }
          }

          const moveMag = Math.hypot(nextPx - piper.x, nextPz - piper.z);
          if (moveMag > 0.004 * per60) {
            const moveYaw = Math.atan2(nextPx - piper.x, nextPz - piper.z);
            piper.yaw += shortestAngleDiff(piper.yaw, moveYaw) * Math.min(1, dt * 12);
          }
          piper.x = nextPx;
          piper.z = nextPz;

          const pSpeedMag = Math.hypot(piper.vx, piper.vz);
          const strideRate = piper.state === 'fleeing' ? 17.5 : 5.2;
          const strideAmp = piper.state === 'fleeing' ? 0.88 : 0.36;
          const stridePhase = elapsed * strideRate;
          const stride = pSpeedMag > 0.2 ? Math.sin(stridePhase) * strideAmp : 0;
          piperLegs[0].rotation.x = stride;
          piperLegs[1].rotation.x = -stride;
          piperKnees[0].rotation.x = pSpeedMag > 0.2 ? Math.max(0, -Math.cos(stridePhase)) * (piper.state === 'fleeing' ? 0.95 : 0.42) : 0;
          piperKnees[1].rotation.x = pSpeedMag > 0.2 ? Math.max(0, Math.cos(stridePhase)) * (piper.state === 'fleeing' ? 0.95 : 0.42) : 0;

          if (piper.state === 'fleeing') {
            pipesGroup.rotation.z = Math.sin(elapsed * 22) * 0.16;
            pipesGroup.rotation.x = Math.cos(elapsed * 18) * 0.12;
            piperHead.rotation.y = Math.sin(elapsed * 12) * 0.42;
            piperArms[0].rotation.x = -0.36 + Math.sin(elapsed * 18) * 0.25;
            piperArms[1].rotation.x = -0.4 + Math.cos(elapsed * 18) * 0.25;
            piperElbows[0].rotation.x = -0.68 + Math.sin(elapsed * 18) * 0.15;
            piperElbows[1].rotation.x = -0.76 + Math.cos(elapsed * 18) * 0.15;
          } else {
            pipesGroup.rotation.z = Math.sin(elapsed * 2.4) * 0.04;
            pipesGroup.rotation.x = 0;
            piperHead.rotation.y = Math.sin(elapsed * 1.4) * 0.15;
            piperArms[0].rotation.x = -0.34 + Math.sin(elapsed * 4.5) * 0.05;
            piperArms[1].rotation.x = -0.38 + Math.cos(elapsed * 4.5) * 0.06;
            piperElbows[0].rotation.x = -0.68;
            piperElbows[1].rotation.x = -0.76;
          }
        }
      }

      const py = getRenderedGroundHeight(piper.x, piper.z);
      const runHop =
        piper.state === 'fleeing'
          ? Math.abs(Math.sin(elapsed * 17.5)) * 0.016
          : piper.state === 'playing'
            ? Math.abs(Math.sin(elapsed * 5.2)) * 0.012
            : 0;
      piperGroup.position.set(piper.x, py + runHop, piper.z);
      piperGroup.rotation.y = piper.yaw;

      sinceKeepOut60 += per60;
      if (player) {
        if (dt === 0 || sinceKeepOut60 > 0.99) {
          sinceKeepOut60 = 0;
          keepOutCar.x = player.x;
          keepOutCar.z = player.z;
          keepOutCar.yaw = player.yaw;
        }
        applyCarKeepOut(keepOutCar);
      }

      // Sync dynamic actor obstacle positions for the next frame's collision resolution
      // C-123: idle horses move with their blockade dray (open in Pre-Race, closed in Race); their
      // obstacles used to stay at the closed pose, an invisible horse in the open street.
      for (let i = 0; i < idleAnimals.length; i++) {
        obstacles[horseObsOffset + i].x = idleAnimals[i].x;
        obstacles[horseObsOffset + i].z = idleAnimals[i].z;
      }
      for (let i = 0; i < dogs.length; i++) {
        obstacles[dogObsOffset + i].x = dogs[i].x;
        obstacles[dogObsOffset + i].z = dogs[i].z;
      }
      for (let i = 0; i < sheepList.length; i++) {
        obstacles[sheepObsOffset + i].x = sheepList[i].x;
        obstacles[sheepObsOffset + i].z = sheepList[i].z;
        obstacles[sheepObsOffset + i].vx = sheepList[i].vx;
        obstacles[sheepObsOffset + i].vz = sheepList[i].vz;
      }
      for (let i = 0; i < streetCats.length; i++) {
        obstacles[catObsOffset + i].x = streetCats[i].x;
        obstacles[catObsOffset + i].z = streetCats[i].z;
      }
      for (let i = 0; i < streetGeese.length; i++) {
        obstacles[gooseObsOffset + i].x = streetGeese[i].x;
        obstacles[gooseObsOffset + i].z = streetGeese[i].z;
      }
      for (let i = 0; i < walkers.length; i++) {
        obstacles[walkerObsOffset + i].x = walkers[i].x;
        obstacles[walkerObsOffset + i].z = walkers[i].z;
      }
      let specCursor = 0;
      for (let i = 0; i < spectators.length; i++) {
        if (!spectators[i].collidable) continue;
        const obs = obstacles[specObsIndices[specCursor++]];
        obs.x = spectators[i].x;
        obs.z = spectators[i].z;
      }
      for (let i = 0; i < beatConstables.length; i++) {
        obstacles[copObsOffset + i].x = beatConstables[i].x;
        obstacles[copObsOffset + i].z = beatConstables[i].z;
      }
      obstacles[piperObsIndex].x = piper.x;
      obstacles[piperObsIndex].z = piper.z;
      obstacles[piperObsIndex].radius = piper.state === 'down' ? 0 : 0.45;
      for (let i = 0; i < boxedObstacles.length; i++) {
        const b = boxedObstacles[i];
        if (b.obs.shove) applyShove(b, b.obs.shove);
        b.obs.yaw = headingOf(b.group);
      }
    },
    setShovable: (on) => {
      for (const b of boxedObstacles) if (b.obs.kind !== 'animal') b.obs.shove = on ? noShove() : undefined;
    },
    clearShoves: () => {
      for (const b of boxedObstacles) if (b.obs.shove) Object.assign(b.obs.shove, noShove());
    },
    getObstacles: () => obstacles,
    notifyActorCollision: (obs, pushDirX, pushDirZ, inboundSpeed) => {
      const idx = obs.actorIdx ?? -1;
      const bounceSpd = Math.min(8.0, Math.max(3.2, inboundSpeed * 1.15));
      if (obs.actorType === 'piper') {
        if (piper.state !== 'down') {
          piper.state = 'down';
          piper.downTimer = 6.5;
          piper.panicTimer = 0;
          piper.panicLevel = 0;
          piper.vx = 0;
          piper.vz = 0;
          piper.justHit = true;
          piper.noFlee = false;
          piper.x += pushDirX * 1.45;
          piper.z += pushDirZ * 1.45;
          obstacles[piperObsIndex].radius = 0;
        }
      } else if (obs.actorType === 'walker' && idx >= 0 && idx < walkers.length) {
        const w = walkers[idx];
        w.knockVx = pushDirX * bounceSpd;
        w.knockVz = pushDirZ * bounceSpd;
        w.stumbleTimer = 1.6;
        w.evadeTimer = Math.max(w.evadeTimer, 1.8);
      } else if (obs.actorType === 'spectator' && idx >= 0 && idx < spectators.length) {
        const sp = spectators[idx];
        sp.knockVx = pushDirX * bounceSpd * 0.85;
        sp.knockVz = pushDirZ * bounceSpd * 0.85;
        sp.stumbleTimer = 1.6;
      } else if (obs.actorType === 'constable' && idx >= 0 && idx < beatConstables.length) {
        const cop = beatConstables[idx];
        cop.knockVx = pushDirX * bounceSpd * 0.75;
        cop.knockVz = pushDirZ * bounceSpd * 0.75;
        cop.stumbleTimer = 1.1;
        cop.chasing = true;
        cop.chaseLeft = 4.5;
      } else if (obs.actorType === 'cyclist' && idx >= 0 && idx < movingCyclists.length) {
        const cyc = movingCyclists[idx];
        cyc.hitTimer = 1.4;
        cyc.curSpeedMps = Math.max(1.2, cyc.curSpeedMps * 0.4);
      } else if (obs.actorType === 'sheep' && idx >= 0 && idx < sheepList.length) {
        const sh = sheepList[idx];
        sh.vx = pushDirX * bounceSpd;
        sh.vz = pushDirZ * bounceSpd;
        sh.panicTimer = 4.8;
      } else if (obs.actorType === 'dog' && idx >= 0 && idx < dogs.length) {
        const dg = dogs[idx];
        dg.vx = pushDirX * bounceSpd;
        dg.vz = pushDirZ * bounceSpd;
        dg.hitTimer = 1.2;
      } else if (obs.actorType === 'cat' && idx >= 0 && idx < streetCats.length) {
        const cat = streetCats[idx];
        cat.vx = pushDirX * bounceSpd;
        cat.vz = pushDirZ * bounceSpd;
        cat.flee = 2.6;
      } else if (obs.actorType === 'goose' && idx >= 0 && idx < streetGeese.length) {
        const goose = streetGeese[idx];
        goose.vx = pushDirX * bounceSpd;
        goose.vz = pushDirZ * bounceSpd;
        goose.flee = 2.8;
      } else if (obs.actorType === 'horse' && idx >= 0 && idx < idleAnimals.length) {
        idleAnimals[idx].startleTimer = 2.6;
      } else if (obs.actorType === 'race-animal' && idx >= 0 && idx < raceAnimals.length) {
        const ra = raceAnimals[idx];
        ra.hitTimer = 1.4;
        ra.curSpeedMps = Math.max(1.4, ra.curSpeedMps * 0.38);
      } else if (obs.actorType === 'car' && idx >= 0 && idx < movingCars.length) {
        const mc = movingCars[idx];
        mc.curSpeedMps = Math.max(0.6, mc.curSpeedMps * 0.35);
      } else if (obs.actorType === 'barrel' && idx >= 0 && idx < beerBarrels.length) {
        const br = beerBarrels[idx];
        br.vx = pushDirX * bounceSpd * 1.45;
        br.vz = pushDirZ * bounceSpd * 1.45;
        br.vy = 2.6;
        barrelHitFrame = true;
        barrelHitFrameX = br.x;
        barrelHitFrameZ = br.z;
      }
    },
    setTrialMode: (mode: TrialMode) => {
      if (mode !== currentTrialMode) {
        applyTrialModeToBlockades(mode);
        const shuttle = mode === 'race' ? raceBreweryShuttle : preRaceBreweryShuttle;
        breweryDray.shuttleDist = BREWERY_START_M;
        const dPos = shuttle.sample(breweryDray.shuttleDist);
        breweryDray.x = dPos.x;
        breweryDray.z = dPos.z;
        breweryDray.yaw = dPos.yaw;
        const bPose = computeDrayGrounding(dPos.x, dPos.z, dPos.yaw, 1.82);
        breweryDray.group.rotation.order = 'YXZ';
        breweryDray.group.position.set(dPos.x, bPose.y, dPos.z);
        breweryDray.group.rotation.y = dPos.yaw;
        breweryDray.group.rotation.x = bPose.rotX;
        breweryDray.group.rotation.z = bPose.rotZ;
        obstacles[breweryObsIndex].x = dPos.x;
        obstacles[breweryObsIndex].z = dPos.z;
        if (mode === 'race') {
          kiwiGrudgeActive = false;
          kiwiState.active = false;
          kiwiGroup.visible = false;
        } else {
          // Returning to Pre-Race: Oamaru still remembers any uncleared Kiwi grudge
          const stored = loadPersistedKiwiGrudge();
          kiwiGrudgeActive = stored.active;
        }
      }
    },
    stageRaceGrid: () => {
      for (const b of boxedObstacles) if (b.obs.shove) Object.assign(b.obs.shove, noShove());
      applyTrialModeToBlockades('race');
      kiwiGrudgeActive = false;
      kiwiState.active = false;
      kiwiGroup.visible = false;
      stageRaceGridInternal();
    },
    setRaceCountdownHold: (held: boolean, flagDropProgress = held ? 0 : 1) => {
      raceHeldOnGrid = held;
      flagDropTarget = flagDropProgress;
    },
    setArthurTourSuppressGrudge: (suppress: boolean) => {
      arthurTourSuppressGrudge = suppress;
      if (suppress) {
        kiwiState.active = false;
        kiwiGroup.visible = false;
        for (let i = 0; i < beatConstables.length; i++) {
          const cop = beatConstables[i];
          cop.chasing = false;
          cop.chaseLeft = 0;
          cop.knockVx = 0;
          cop.knockVz = 0;
          if (cop.z > -3.8) cop.z = -3.8;
        }
      }
    },
    clearKiwiGrudge: () => {
      kiwiGrudgeActive = false;
      clearPersistedKiwiGrudge();
      for (let i = 0; i < beatConstables.length; i++) {
        beatConstables[i].chasing = false;
        beatConstables[i].chaseLeft = 0;
      }
    },
    captureState: (): TrafficSerializedState => {
      const cars: TrafficActorOverride[] = movingCars.map((mc) => ({
        id: mc.id,
        x: Number(mc.x.toFixed(4)),
        z: Number(mc.z.toFixed(4)),
        yaw: Number(mc.yaw.toFixed(4)),
        speed: Number(mc.curSpeedMps.toFixed(4)),
        laneOffset: Number(mc.curLaneOffset.toFixed(4)),
        progress: Number(mc.progress.toFixed(4)),
        totalDist: Number(mc.totalDist.toFixed(4)),
      }));
      const drays: TrafficActorOverride[] = movingDrays.map((md, idx) => ({
        id: `dray-${idx}`,
        x: Number(md.x.toFixed(4)),
        z: Number(md.z.toFixed(4)),
        yaw: Number(md.yaw.toFixed(4)),
        speed: Number(md.curSpeedMps.toFixed(4)),
        laneOffset: Number(md.curLaneOffset.toFixed(4)),
        progress: Number(md.progress.toFixed(4)),
      }));
      const cyclists: TrafficActorOverride[] = movingCyclists.map((cyc) => ({
        id: cyc.id,
        x: Number(cyc.x.toFixed(4)),
        z: Number(cyc.z.toFixed(4)),
        yaw: Number(cyc.yaw.toFixed(4)),
        speed: Number(cyc.curSpeedMps.toFixed(4)),
        laneOffset: Number(cyc.curLaneOffset.toFixed(4)),
        progress: Number(cyc.progress.toFixed(4)),
        totalDist: Number(cyc.totalDist.toFixed(4)),
      }));
      const raceAnimalsState: TrafficActorOverride[] | undefined =
        currentTrialMode === 'race'
          ? raceAnimals.map((ra) => ({
              id: ra.id,
              x: Number(ra.x.toFixed(4)),
              z: Number(ra.z.toFixed(4)),
              yaw: Number(ra.yaw.toFixed(4)),
              speed: Number(ra.curSpeedMps.toFixed(4)),
              laneOffset: Number(ra.curLaneOffset.toFixed(4)),
              progress: Number(ra.progress.toFixed(4)),
              totalDist: Number(ra.totalDist.toFixed(4)),
            }))
          : undefined;
      return {
        trialMode: currentTrialMode,
        kiwiGrudgeActive,
        arthurTourSuppressGrudge,
        raceHeldOnGrid,
        flagDropTarget: Number(flagDropTarget.toFixed(4)),
        flagDropSmooth: Number(flagDropSmooth.toFixed(4)),
        raceElapsedSec: Number(raceElapsedSec.toFixed(4)),
        playerCrossedStartLine,
        challengerIds: Array.from(challengerIds),
        challengerSurgeBias: Number(challengerSurgeBias.toFixed(4)),
        piper: {
          x: Number(piper.x.toFixed(4)),
          z: Number(piper.z.toFixed(4)),
          yaw: Number(piper.yaw.toFixed(4)),
          state: piper.state,
          panicTimer: Number(piper.panicTimer.toFixed(4)),
          downTimer: Number(piper.downTimer.toFixed(4)),
        },
        breweryDray: {
          shuttleDist: Number(breweryDray.shuttleDist.toFixed(4)),
          x: Number(breweryDray.x.toFixed(4)),
          z: Number(breweryDray.z.toFixed(4)),
          yaw: Number(breweryDray.yaw.toFixed(4)),
          curSpeedMps: Number(breweryDray.curSpeedMps.toFixed(4)),
          dropCooldown: Number(breweryDray.dropCooldown.toFixed(4)),
        },
        cars,
        drays,
        cyclists,
        ...(raceAnimalsState ? { raceAnimals: raceAnimalsState } : {}),
      };
    },
    applyState: (saved, options) => {
      const shouldReset = options?.resetActors ?? true;
      const keepClear = options?.keepClear ?? [];
      const mode = saved.trialMode;
      applyTrialModeToBlockades(mode);

      if (shouldReset) {
        sinceKeepOut60 = 1; // look at the car afresh on the next tick
        latestDogBarkIntensity = 0;
        latestChasingDogCount = 0;
        latestSheepPanicIntensity = 0;
        latestHorseStartle = 0;

        for (let i = 0; i < walkers.length; i++) {
          const w = walkers[i];
          const initProg = (i * 0.23) % 1;
          w.progress = initProg;
          w.dir = i % 2 === 0 ? 1 : -1;
          w.evadeTimer = 0;
          w.latOffset = 0;
          w.knockX = 0;
          w.knockZ = 0;
          w.knockVx = 0;
          w.knockVz = 0;
          w.stumbleTimer = 0;
          w.chaseMode = 0;
          w.x = w.x1 + (w.x2 - w.x1) * initProg;
          w.z = w.z1 + (w.z2 - w.z1) * initProg;
          const wy = getRenderedGroundHeight(w.x, w.z);
          w.group.position.set(w.x, wy, w.z);
          w.group.rotation.set(0, Math.atan2((w.x2 - w.x1) * w.dir, (w.z2 - w.z1) * w.dir), 0);
          obstacles[walkerObsOffset + i].x = w.x;
          obstacles[walkerObsOffset + i].z = w.z;
        }

        let specObsCursor = 0;
        for (let i = 0; i < spectators.length; i++) {
          const sp = spectators[i];
          sp.knockX = 0;
          sp.knockZ = 0;
          sp.knockVx = 0;
          sp.knockVz = 0;
          sp.stumbleTimer = 0;
          if (sp.collidable) {
            sp.x = sp.baseX;
            sp.z = sp.baseZ;
            sp.group.position.set(sp.x, getRenderedGroundHeight(sp.x, sp.z), sp.z);
            sp.group.rotation.z = 0;
            const obs = obstacles[specObsIndices[specObsCursor++]];
            if (obs) {
              obs.x = sp.x;
              obs.z = sp.z;
            }
          }
        }

        for (let i = 0; i < beatConstables.length; i++) {
          const cop = beatConstables[i];
          cop.x = cop.homeX;
          cop.z = cop.homeZ;
          cop.yaw = 0;
          cop.speed = 0;
          cop.chasing = false;
          cop.chaseLeft = 0;
          cop.knockVx = 0;
          cop.knockVz = 0;
          cop.stumbleTimer = 0;
          cop.group.position.set(cop.x, getRenderedGroundHeight(cop.x, cop.z), cop.z);
          cop.group.rotation.set(0, 0, 0);
          obstacles[copObsOffset + i].x = cop.x;
          obstacles[copObsOffset + i].z = cop.z;
        }

        for (let i = 0; i < dogs.length; i++) {
          const dg = dogs[i];
          dg.x = dg.homeX;
          dg.z = dg.homeZ;
          dg.yaw = dg.homeYaw;
          dg.speed = 0;
          dg.isChasing = false;
          dg.barkLevel = 0;
          dg.vx = 0;
          dg.vz = 0;
          dg.hitTimer = 0;
          dg.group.position.set(dg.x, getRenderedGroundHeight(dg.x, dg.z), dg.z);
          dg.group.rotation.set(0, dg.yaw, 0);
          obstacles[dogObsOffset + i].x = dg.x;
          obstacles[dogObsOffset + i].z = dg.z;
        }

        for (let i = 0; i < sheepList.length; i++) {
          const sh = sheepList[i];
          sh.x = sh.homeX;
          sh.z = sh.homeZ;
          sh.yaw = sheepSpecs[i].yaw;
          sh.vx = 0;
          sh.vz = 0;
          sh.panicTimer = 0;
          sh.group.position.set(sh.x, getRenderedGroundHeight(sh.x, sh.z), sh.z);
          sh.group.rotation.set(0, sh.yaw, 0);
          obstacles[sheepObsOffset + i].x = sh.x;
          obstacles[sheepObsOffset + i].z = sh.z;
          obstacles[sheepObsOffset + i].vx = 0;
          obstacles[sheepObsOffset + i].vz = 0;
        }

        for (let i = 0; i < streetCats.length; i++) {
          const cat = streetCats[i];
          cat.x = cat.homeX;
          cat.z = cat.homeZ;
          cat.yaw = i % 2 === 0 ? 0 : Math.PI;
          cat.flee = 0;
          cat.vx = 0;
          cat.vz = 0;
          cat.group.position.set(cat.x, getRenderedGroundHeight(cat.x, cat.z), cat.z);
          cat.group.rotation.set(0, cat.yaw, 0);
          obstacles[catObsOffset + i].x = cat.x;
          obstacles[catObsOffset + i].z = cat.z;
        }

        for (let i = 0; i < streetGeese.length; i++) {
          const g = streetGeese[i];
          g.x = gooseSpots[i].x;
          g.z = gooseSpots[i].z;
          g.yaw = 0.4;
          g.flee = 0;
          g.vx = 0;
          g.vz = 0;
          g.group.position.set(g.x, getRenderedGroundHeight(g.x, g.z), g.z);
          g.group.rotation.set(0, g.yaw, 0);
          obstacles[gooseObsOffset + i].x = g.x;
          obstacles[gooseObsOffset + i].z = g.z;
        }

        for (let i = 0; i < idleAnimals.length; i++) {
          idleAnimals[i].startleTimer = 0;
        }

        for (let i = 0; i < movingDrays.length; i++) {
          const md = movingDrays[i];
          const spec = movingDraySpecs[i];
          md.progress = clearCircuitDistance(spec.progress, spec.laneOffset, keepClear, SPAWN_CLEAR_M);
          md.curSpeedMps = spec.speedMps;
          md.curLaneOffset = spec.laneOffset;
          const pos = sampleCircuitLoop(md.progress, md.curLaneOffset);
          md.x = pos.x;
          md.z = pos.z;
          md.yaw = pos.yaw;
          const dPose = computeDrayGrounding(md.x, md.z, md.yaw);
          md.group.rotation.order = 'YXZ';
          md.group.position.set(md.x, dPose.y, md.z);
          md.group.rotation.set(dPose.rotX, md.yaw, dPose.rotZ);
          obstacles[i].x = md.x;
          obstacles[i].z = md.z;
          obstacles[i].vx = 0;
          obstacles[i].vz = 0;
        }

        const carObsOffset = movingDrays.length + parkedCarSpecs.length;
        for (let i = 0; i < movingCars.length; i++) {
          const mc = movingCars[i];
          const spec = movingCarSpecs[i];
          mc.progress = clearCircuitDistance(spec.startProgress, spec.laneOffset, keepClear, SPAWN_CLEAR_M);
          mc.totalDist = spec.startProgress;
          mc.curSpeedMps = spec.speedMps;
          mc.curLaneOffset = spec.laneOffset;
          mc.isYielding = false;
          mc.lowSpeedSec = 0;
          mc.stalledFrames = 0;
          mc.maxStalledFrames = 0;
          const pos = sampleCircuitLoop(mc.progress, mc.curLaneOffset);
          mc.x = pos.x;
          mc.z = pos.z;
          mc.yaw = pos.yaw;
          const cPose = computeCarGrounding(mc.x, mc.z, mc.yaw);
          mc.group.rotation.order = 'YXZ';
          mc.group.position.set(mc.x, cPose.y, mc.z);
          mc.group.rotation.set(cPose.rotX, mc.yaw, cPose.rotZ);
          obstacles[carObsOffset + i].x = mc.x;
          obstacles[carObsOffset + i].z = mc.z;
          obstacles[carObsOffset + i].vx = 0;
          obstacles[carObsOffset + i].vz = 0;
        }

        const cycObsOffset = carObsOffset + movingCars.length;
        for (let i = 0; i < movingCyclists.length; i++) {
          const cyc = movingCyclists[i];
          const spec = cyclistSpecs[i];
          cyc.progress = spec.startProgress;
          cyc.totalDist = spec.startProgress;
          cyc.curSpeedMps = spec.speedMps;
          cyc.curLaneOffset = spec.laneOffset;
          cyc.hitTimer = 0;
          cyc.isYielding = false;
          cyc.lowSpeedSec = 0;
          cyc.stalledFrames = 0;
          cyc.maxStalledFrames = 0;
          const pos = sampleCircuitLoop(cyc.progress, cyc.curLaneOffset);
          cyc.x = pos.x;
          cyc.z = pos.z;
          cyc.yaw = pos.yaw;
          cyc.group.position.set(cyc.x, getRenderedGroundHeight(cyc.x, cyc.z), cyc.z);
          cyc.group.rotation.set(0, cyc.yaw, 0);
          obstacles[cycObsOffset + i].x = cyc.x;
          obstacles[cycObsOffset + i].z = cyc.z;
          obstacles[cycObsOffset + i].vx = 0;
          obstacles[cycObsOffset + i].vz = 0;
        }

        for (let i = 0; i < raceAnimals.length; i++) {
          const ra = raceAnimals[i];
          ra.progress = ra.gridProgress;
          ra.totalDist = ra.gridProgress;
          ra.curLaneOffset = ra.gridLane;
          ra.curSpeedMps = ra.speedMps;
          ra.hitTimer = 0;
          ra.isYielding = false;
          ra.lowSpeedSec = 0;
          ra.stalledFrames = 0;
          ra.maxStalledFrames = 0;
          const pos = sampleCircuitLoop(ra.progress, ra.curLaneOffset);
          ra.x = pos.x;
          ra.z = pos.z;
          ra.yaw = pos.yaw;
          ra.group.position.set(ra.x, getRenderedGroundHeight(ra.x, ra.z), ra.z);
          ra.group.rotation.set(0, ra.yaw, 0);
          obstacles[ra.obsIndex].x = ra.x;
          obstacles[ra.obsIndex].z = ra.z;
          obstacles[ra.obsIndex].vx = 0;
          obstacles[ra.obsIndex].vz = 0;
        }

        const bShuttle = mode === 'race' ? raceBreweryShuttle : preRaceBreweryShuttle;
        breweryDray.shuttleDist = BREWERY_START_M;
        breweryDray.curSpeedMps = breweryDray.speedMps;
        breweryDray.dropCooldown = 2.8;
        const bPos = bShuttle.sample(breweryDray.shuttleDist);
        breweryDray.x = bPos.x;
        breweryDray.z = bPos.z;
        breweryDray.yaw = bPos.yaw;
        const bPose = computeDrayGrounding(bPos.x, bPos.z, bPos.yaw, 1.82);
        breweryDray.group.rotation.order = 'YXZ';
        breweryDray.group.position.set(bPos.x, bPose.y, bPos.z);
        breweryDray.group.rotation.set(bPose.rotX, bPos.yaw, bPose.rotZ);
        obstacles[breweryObsIndex].x = bPos.x;
        obstacles[breweryObsIndex].z = bPos.z;
        obstacles[breweryObsIndex].vx = 0;
        obstacles[breweryObsIndex].vz = 0;

        for (let i = 0; i < beerBarrels.length; i++) {
          beerBarrels[i].active = false;
          beerBarrels[i].group.visible = false;
          obstacles[beerBarrels[i].obsIndex].radius = 0;
        }

        kiwiState.active = false;
        kiwiState.x = -18;
        kiwiState.z = 2.5;
        kiwiState.yaw = Math.PI / 2;
        kiwiState.dodgeTimer = 0;
        kiwiState.dodgeVx = 0;
        kiwiState.dodgeVz = 0;
        kiwiState.respawnCooldown = 3.0;
        kiwiState.justEscaped = false;
        kiwiGroup.visible = false;
        grudgeShoutCooldown = 3.2;
        grudgeShoutFrame = false;
        lateRacePressureActive = false;
        barrelHitFrame = false;

        piper.x = -10;
        piper.z = 4.2;
        piper.yaw = Math.PI / 2;
        piper.vx = 0;
        piper.vz = 0;
        piper.patrolDir = 1;
        piper.state = 'playing';
        piper.panicTimer = 0;
        piper.downTimer = 0;
        piper.panicLevel = 0;
        piper.dodgeSeed = 1;
        piper.justHit = false;
        piper.noFlee = false;
        lastPiperFall = null;
        piperBodyPivot.rotation.set(0, 0, 0);
        piperBodyPivot.position.y = 0;
        piperGroup.position.set(piper.x, getRenderedGroundHeight(piper.x, piper.z), piper.z);
        piperGroup.rotation.y = piper.yaw;
        obstacles[piperObsIndex].x = piper.x;
        obstacles[piperObsIndex].z = piper.z;
        obstacles[piperObsIndex].radius = 0.45;
      }

      kiwiGrudgeActive = saved.kiwiGrudgeActive;
      arthurTourSuppressGrudge = saved.arthurTourSuppressGrudge;
      raceHeldOnGrid = saved.raceHeldOnGrid;
      flagDropTarget = saved.flagDropTarget;
      flagDropSmooth = saved.flagDropSmooth;
      raceElapsedSec = saved.raceElapsedSec;
      playerCrossedStartLine = Boolean(saved.playerCrossedStartLine);
      challengerIds = new Set(saved.challengerIds);
      challengerSurgeBias = saved.challengerSurgeBias;

      if (saved.piper) {
        piper.x = saved.piper.x;
        piper.z = saved.piper.z;
        piper.yaw = saved.piper.yaw;
        piper.state = saved.piper.state;
        piper.panicTimer = saved.piper.panicTimer;
        piper.downTimer = saved.piper.downTimer;
        piper.noFlee = Boolean(saved.piper.noFlee);
        piper.justHit = false;
        piperBodyPivot.rotation.set(piper.state === 'down' ? -Math.PI * 0.47 : 0, 0, piper.state === 'down' ? 0.24 : 0);
        piperBodyPivot.position.y = piper.state === 'down' ? 0.16 : 0;
        piperGroup.position.set(piper.x, getRenderedGroundHeight(piper.x, piper.z), piper.z);
        piperGroup.rotation.y = piper.yaw;
        obstacles[piperObsIndex].x = piper.x;
        obstacles[piperObsIndex].z = piper.z;
        obstacles[piperObsIndex].radius = piper.state === 'down' ? 0 : 0.45;
      }

      if (saved.breweryDray) {
        breweryDray.shuttleDist = saved.breweryDray.shuttleDist;
        breweryDray.x = saved.breweryDray.x;
        breweryDray.z = saved.breweryDray.z;
        breweryDray.yaw = saved.breweryDray.yaw;
        breweryDray.curSpeedMps = saved.breweryDray.curSpeedMps;
        breweryDray.dropCooldown = saved.breweryDray.dropCooldown;
        const bPose = computeDrayGrounding(breweryDray.x, breweryDray.z, breweryDray.yaw, 1.82);
        breweryDray.group.rotation.order = 'YXZ';
        breweryDray.group.position.set(breweryDray.x, bPose.y, breweryDray.z);
        breweryDray.group.rotation.set(bPose.rotX, breweryDray.yaw, bPose.rotZ);
        obstacles[breweryObsIndex].x = breweryDray.x;
        obstacles[breweryObsIndex].z = breweryDray.z;
      }

      const carObsOffset = movingDrays.length + parkedCarSpecs.length;
      if (saved.cars) {
        for (const ov of saved.cars) {
          const idx = movingCars.findIndex((c) => c.id === ov.id);
          if (idx < 0) continue;
          const mc = movingCars[idx];
          if (ov.progress !== undefined) mc.progress = ov.progress;
          if (ov.totalDist !== undefined) mc.totalDist = ov.totalDist;
          else if (ov.progress !== undefined) mc.totalDist = ov.progress;
          if (ov.laneOffset !== undefined) mc.curLaneOffset = ov.laneOffset;
          if (ov.speed !== undefined) mc.curSpeedMps = ov.speed;
          mc.isYielding = false;
          mc.lowSpeedSec = 0;
          mc.stalledFrames = 0;
          mc.maxStalledFrames = 0;
          const sampled = sampleCircuitLoop(mc.progress, mc.curLaneOffset);
          mc.x = ov.x ?? sampled.x;
          mc.z = ov.z ?? sampled.z;
          mc.yaw = ov.yaw ?? sampled.yaw;
          const cPose = computeCarGrounding(mc.x, mc.z, mc.yaw);
          mc.group.rotation.order = 'YXZ';
          mc.group.position.set(mc.x, cPose.y, mc.z);
          mc.group.rotation.set(cPose.rotX, mc.yaw, cPose.rotZ);
          obstacles[carObsOffset + idx].x = mc.x;
          obstacles[carObsOffset + idx].z = mc.z;
        }
      }

      if (saved.drays) {
        for (const ov of saved.drays) {
          const idx = Number(ov.id.replace('dray-', ''));
          if (!Number.isInteger(idx) || idx < 0 || idx >= movingDrays.length) continue;
          const md = movingDrays[idx];
          if (ov.progress !== undefined) md.progress = ov.progress;
          if (ov.laneOffset !== undefined) md.curLaneOffset = ov.laneOffset;
          if (ov.speed !== undefined) md.curSpeedMps = ov.speed;
          md.isYielding = false;
          md.lowSpeedSec = 0;
          const sampled = sampleCircuitLoop(md.progress, md.curLaneOffset);
          md.x = ov.x ?? sampled.x;
          md.z = ov.z ?? sampled.z;
          md.yaw = ov.yaw ?? sampled.yaw;
          const dPose = computeDrayGrounding(md.x, md.z, md.yaw);
          md.group.rotation.order = 'YXZ';
          md.group.position.set(md.x, dPose.y, md.z);
          md.group.rotation.set(dPose.rotX, md.yaw, dPose.rotZ);
          obstacles[idx].x = md.x;
          obstacles[idx].z = md.z;
        }
      }

      const cycObsOffset = carObsOffset + movingCars.length;
      if (saved.cyclists) {
        for (const ov of saved.cyclists) {
          const idx = movingCyclists.findIndex((c) => c.id === ov.id);
          if (idx < 0) continue;
          const cyc = movingCyclists[idx];
          if (ov.progress !== undefined) cyc.progress = ov.progress;
          if (ov.totalDist !== undefined) cyc.totalDist = ov.totalDist;
          else if (ov.progress !== undefined) cyc.totalDist = ov.progress;
          if (ov.laneOffset !== undefined) cyc.curLaneOffset = ov.laneOffset;
          if (ov.speed !== undefined) cyc.curSpeedMps = ov.speed;
          cyc.isYielding = false;
          cyc.lowSpeedSec = 0;
          cyc.stalledFrames = 0;
          cyc.maxStalledFrames = 0;
          const sampled = sampleCircuitLoop(cyc.progress, cyc.curLaneOffset);
          cyc.x = ov.x ?? sampled.x;
          cyc.z = ov.z ?? sampled.z;
          cyc.yaw = ov.yaw ?? sampled.yaw;
          cyc.group.position.set(cyc.x, getRenderedGroundHeight(cyc.x, cyc.z), cyc.z);
          cyc.group.rotation.set(0, cyc.yaw, 0);
          obstacles[cycObsOffset + idx].x = cyc.x;
          obstacles[cycObsOffset + idx].z = cyc.z;
        }
      }

      if (saved.raceAnimals) {
        for (const ov of saved.raceAnimals) {
          const ra = raceAnimals.find((a) => a.id === ov.id);
          if (!ra) continue;
          if (ov.progress !== undefined) ra.progress = ov.progress;
          if (ov.totalDist !== undefined) ra.totalDist = ov.totalDist;
          else if (ov.progress !== undefined) ra.totalDist = ov.progress;
          if (ov.laneOffset !== undefined) ra.curLaneOffset = ov.laneOffset;
          if (ov.speed !== undefined) ra.curSpeedMps = ov.speed;
          ra.isYielding = false;
          ra.lowSpeedSec = 0;
          ra.stalledFrames = 0;
          ra.maxStalledFrames = 0;
          const sampled = sampleCircuitLoop(ra.progress, ra.curLaneOffset);
          ra.x = ov.x ?? sampled.x;
          ra.z = ov.z ?? sampled.z;
          ra.yaw = ov.yaw ?? sampled.yaw;
          ra.group.position.set(ra.x, getRenderedGroundHeight(ra.x, ra.z), ra.z);
          ra.group.rotation.set(0, ra.yaw, 0);
          obstacles[ra.obsIndex].x = ra.x;
          obstacles[ra.obsIndex].z = ra.z;
        }
      }
    },
    getRaceHealth: (): RaceEntrantHealthEntry[] => {
      const out: RaceEntrantHealthEntry[] = [];
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        out.push({
          id: mc.id,
          progress: Number(mc.totalDist.toFixed(3)),
          speed: Number((mc.curSpeedMps * 2.23694).toFixed(3)),
          stalledFrames: Math.round(mc.stalledFrames),
          maxStalledFrames: Math.round(mc.maxStalledFrames),
        });
      }
      for (let i = 0; i < movingCyclists.length; i++) {
        const cyc = movingCyclists[i];
        out.push({
          id: cyc.id,
          progress: Number(cyc.totalDist.toFixed(3)),
          speed: Number((cyc.curSpeedMps * 2.23694).toFixed(3)),
          stalledFrames: Math.round(cyc.stalledFrames),
          maxStalledFrames: Math.round(cyc.maxStalledFrames),
        });
      }
      if (currentTrialMode === 'race') {
        for (let i = 0; i < raceAnimals.length; i++) {
          const ra = raceAnimals[i];
          out.push({
            id: ra.id,
            progress: Number(ra.totalDist.toFixed(3)),
            speed: Number((ra.curSpeedMps * 2.23694).toFixed(3)),
            stalledFrames: Math.round(ra.stalledFrames),
            maxStalledFrames: Math.round(ra.maxStalledFrames),
          });
        }
      }
      return out;
    },
    getRivalMapPoints: () => {
      const pts: { x: number; z: number; category: RaceEntrantCategory }[] = movingCars.map((mc) => ({
        x: mc.x,
        z: mc.z,
        category: 'car',
      }));
      if (currentTrialMode === 'race') {
        for (let i = 0; i < movingCyclists.length; i++) {
          pts.push({ x: movingCyclists[i].x, z: movingCyclists[i].z, category: 'bicycle' });
        }
        for (let i = 0; i < raceAnimals.length; i++) {
          pts.push({ x: raceAnimals[i].x, z: raceAnimals[i].z, category: 'animal' });
        }
      }
      return pts;
    },
    getRivalCarStates: () => movingCars.map((mc) => ({ x: mc.x, z: mc.z, yaw: mc.yaw })),
    getDynamicDebugStates: () => {
      const out: {
        id: string;
        kind: 'car' | 'van' | 'dray' | 'cyclist' | 'animal';
        x: number;
        z: number;
        yaw: number;
        speed: number;
        laneOffset: number;
        progress: number;
      }[] = [];
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        out.push({
          id: mc.id,
          kind: 'car',
          x: mc.x,
          z: mc.z,
          yaw: mc.yaw,
          speed: mc.curSpeedMps,
          laneOffset: mc.curLaneOffset,
          progress: mc.progress,
        });
      }
      out.push({
        id: breweryDray.id,
        kind: 'dray',
        x: breweryDray.x,
        z: breweryDray.z,
        yaw: breweryDray.yaw,
        speed: breweryDray.curSpeedMps,
        laneOffset: 0,
        progress: breweryDray.shuttleDist,
      });
      for (let i = 0; i < movingDrays.length; i++) {
        const md = movingDrays[i];
        out.push({
          id: `dray-${i}`,
          kind: 'dray',
          x: md.x,
          z: md.z,
          yaw: md.yaw,
          speed: md.curSpeedMps,
          laneOffset: md.curLaneOffset,
          progress: md.progress,
        });
      }
      for (let i = 0; i < movingCyclists.length; i++) {
        const cyc = movingCyclists[i];
        out.push({
          id: cyc.id,
          kind: 'cyclist',
          x: cyc.x,
          z: cyc.z,
          yaw: cyc.yaw,
          speed: cyc.curSpeedMps,
          laneOffset: cyc.curLaneOffset,
          progress: cyc.progress,
        });
      }
      if (currentTrialMode === 'race') {
        for (let i = 0; i < raceAnimals.length; i++) {
          const ra = raceAnimals[i];
          out.push({
            id: ra.id,
            kind: 'animal',
            x: ra.x,
            z: ra.z,
            yaw: ra.yaw,
            speed: ra.curSpeedMps,
            laneOffset: ra.curLaneOffset,
            progress: ra.progress,
          });
        }
      }
      return out;
    },
    getPiperMapPoint: () => ({
      x: piper.x,
      z: piper.z,
      down: piper.state === 'down',
      state: piper.state,
      lyingClear:
        piper.state === 'down' ? lyingClearOfProps(piper.x, piper.z, piper.yaw - Math.PI, figureSpotIsFree) : undefined,
      fellInPlace: piper.state === 'down' ? Boolean(lastPiperFall?.inPlace) : undefined,
    }),
    getPeopleAuditPoints: () => {
      const out: Array<{
        id: string;
        category: 'walker' | 'spectator' | 'constable' | 'piper';
        x: number;
        z: number;
      }> = [];
      for (let i = 0; i < walkers.length; i++) {
        out.push({ id: `walker-${i}`, category: 'walker', x: walkers[i].x, z: walkers[i].z });
      }
      for (let i = 0; i < spectators.length; i++) {
        out.push({ id: `spectator-${i}`, category: 'spectator', x: spectators[i].x, z: spectators[i].z });
      }
      out.push({
        id: 'constable-finch',
        category: 'constable',
        x: SPEED_TRAP_ZONE.constableX,
        z: SPEED_TRAP_ZONE.constableZ,
      });
      for (let i = 0; i < beatConstables.length; i++) {
        out.push({ id: `beat-constable-${i}`, category: 'constable', x: beatConstables[i].x, z: beatConstables[i].z });
      }
      out.push({ id: 'angus-piper', category: 'piper', x: piper.x, z: piper.z });
      return out;
    },
    getRacePosition: (px: number, pz: number, playerLap: number): number => {
      const standings = computeRaceStandings(px, pz, playerLap);
      return standings.find((s) => s.isPlayer)?.rank ?? 1;
    },
    getRaceStandings: (px: number, pz: number, playerLap: number): RaceStandingEntry[] => {
      return computeRaceStandings(px, pz, playerLap);
    },
    getSpatialAudioHints: (
      px: number,
      pz: number,
      pYaw = 0,
      trainPos = { x: 50, z: -52 }
    ): SpatialTrafficAudioHints => {
      const rightX = -Math.cos(pYaw);
      const rightZ = Math.sin(pYaw);
      const calcPan = (tx: number, tz: number) => {
        const dx = tx - px;
        const dz = tz - pz;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.5) return 0;
        return Math.max(-0.95, Math.min(0.95, (dx * rightX + dz * rightZ) / Math.max(5, dist)));
      };

      let bestCrowdDist = Infinity;
      let bestDensity = 4;
      let bestLabel = 'Harbour Street';
      let bestCrowdX = px;
      let bestCrowdZ = pz;
      for (let i = 0; i < crowdClusters.length; i++) {
        const cc = crowdClusters[i];
        const d = Math.hypot(px - cc.x, pz - cc.z);
        if (d < bestCrowdDist) {
          bestCrowdDist = d;
          bestDensity = cc.density;
          bestLabel = cc.label;
          bestCrowdX = cc.x;
          bestCrowdZ = cc.z;
        }
      }
      for (let i = 0; i < walkers.length; i++) {
        const wp = walkers[i].group.position;
        const d = Math.hypot(px - wp.x, pz - wp.z);
        if (d < bestCrowdDist) {
          bestCrowdDist = d;
          bestDensity = Math.max(bestDensity, 2);
          bestLabel = 'Footpath';
          bestCrowdX = wp.x;
          bestCrowdZ = wp.z;
        }
      }

      let bestHorseDist = Infinity;
      let bestHorseX = px;
      let bestHorseZ = pz;
      for (let i = 0; i < idleAnimals.length; i++) {
        const an = idleAnimals[i];
        const d = Math.hypot(px - an.x, pz - an.z);
        if (d < bestHorseDist) {
          bestHorseDist = d;
          bestHorseX = an.x;
          bestHorseZ = an.z;
        }
      }
      for (let i = 0; i < movingDrays.length; i++) {
        const md = movingDrays[i];
        const d = Math.hypot(px - md.x, pz - md.z);
        if (d < bestHorseDist) {
          bestHorseDist = d;
          bestHorseX = md.x;
          bestHorseZ = md.z;
        }
      }

      let bestCarDist = Infinity;
      let bestCarX = px;
      let bestCarZ = pz;
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        const d = Math.hypot(px - mc.x, pz - mc.z);
        if (d < bestCarDist) {
          bestCarDist = d;
          bestCarX = mc.x;
          bestCarZ = mc.z;
        }
      }

      const trainDist = Math.hypot(px - trainPos.x, pz - trainPos.z);
      const piperDist = Math.hypot(px - piper.x, pz - piper.z);
      const crowdProximity = Math.max(0, Math.min(1, 1 - (bestCrowdDist - 3) / 26));
      const otherCarProximity = Math.max(0, Math.min(1, 1 - (bestCarDist - 3) / 15));
      const harbourProximity = Math.max(0, Math.min(1, (px - 35) / 70));
      const trainProximity = Math.max(0, Math.min(1, 1 - (trainDist - 8) / 56));
      const piperProximity = Math.max(0, Math.min(1, 1 - (piperDist - 4) / 78));

      return {
        crowdProximity,
        crowdDensity: bestDensity,
        nearestCrowdDist: bestCrowdDist,
        nearestClusterLabel: bestLabel,
        crowdPan: calcPan(bestCrowdX, bestCrowdZ),
        street: streetEmitters(),
        horsePan: calcPan(bestHorseX, bestHorseZ),
        horseStartleIntensity: latestHorseStartle,
        otherCarProximity,
        otherCarPan: calcPan(bestCarX, bestCarZ),
        harbourProximity,
        harbourPan: calcPan(120, pz),
        dogBarkIntensity: latestDogBarkIntensity,
        dogPan: calcPan(latestDogX, latestDogZ),
        chasingDogCount: latestChasingDogCount,
        sheepPanicIntensity: latestSheepPanicIntensity,
        sheepPan: calcPan(latestSheepX, latestSheepZ),
        trainProximity,
        trainPan: calcPan(trainPos.x, trainPos.z),
        piperProximity,
        piperPan: calcPan(piper.x, piper.z),
        piperPanicLevel: piper.panicLevel,
        piperDown: piper.state === 'down',
        piperJustHit: piper.justHit,
        kiwiEscapedJustNow: kiwiState.justEscaped,
        kiwiGrudgeActive,
        kiwiPan: calcPan(kiwiState.x, kiwiState.z),
        grudgeShoutJustNow: grudgeShoutFrame,
        grudgeShoutPan: calcPan(grudgeShoutFrameX, grudgeShoutFrameZ),
        barrelHitJustNow: barrelHitFrame,
        barrelPan: calcPan(barrelHitFrameX, barrelHitFrameZ),
        lateRacePressure: lateRacePressureActive,
      };
    },
    getGroundingAudit: (): GroundingAuditResult => {
      const threshold = 0.02;
      const entries: GroundingSampleEntry[] = [];
      const rayTargets: THREE.Object3D[] = [];
      if (getWalkableMeshes) {
        const worldTargets = getWalkableMeshes();
        for (let i = 0; i < worldTargets.length; i++) {
          rayTargets.push(worldTargets[i]);
        }
      }
      if (bandStandDeckMesh) {
        rayTargets.push(bandStandDeckMesh);
      }
      if (rayTargets.length > 0) {
        for (let i = 0; i < rayTargets.length; i++) {
          rayTargets[i].updateMatrixWorld(true);
        }
      }
      const raycaster = new THREE.Raycaster();
      const rayOrigin = new THREE.Vector3();
      const rayDir = new THREE.Vector3(0, -1, 0);

      const sampleRenderedSurface = (x: number, z: number, actualY: number): { groundY: number; surface: string } => {
        if (rayTargets.length > 0) {
          const fallbackY = getRenderedGroundHeight(x, z);
          rayOrigin.set(x, Math.max(fallbackY, actualY) + 12, z);
          raycaster.set(rayOrigin, rayDir);
          const hits = raycaster.intersectObjects(rayTargets, false);
          if (hits.length > 0) {
            const hit = hits[0];
            const rawLbl = hit.object.userData?.surfaceLabel;
            const surface =
              typeof rawLbl === 'string' && rawLbl.length > 0 && rawLbl !== 'terrain'
                ? rawLbl
                : getTerrainHeightAndSurface(x, z, true).surface;
            return { groundY: hit.point.y, surface };
          }
        }
        return {
          groundY: getRenderedGroundHeight(x, z),
          surface: getTerrainHeightAndSurface(x, z, true).surface,
        };
      };

      const pushSample = (kind: string, id: string, x: number, z: number, actualY: number) => {
        const { groundY, surface } = sampleRenderedSurface(x, z, actualY);
        entries.push({ kind, id, surface, x, z, actualY, groundY, delta: actualY - groundY });
      };

      const checkDrayContacts = (
        kind: string,
        id: string,
        rootX: number,
        rootY: number,
        rootZ: number,
        yaw: number,
        rotX: number,
        rotZ: number,
        horseZ: number
      ) => {
        const contacts: [string, number, number][] = [
          ['hoof', 0, horseZ],
          ['wheel-l', -0.88, -0.88],
          ['wheel-r', 0.88, -0.88],
        ];
        const sinY = Math.sin(yaw);
        const cosY = Math.cos(yaw);
        const cosX = Math.cos(rotX);
        const sinX = Math.sin(rotX);
        const cosZ = Math.cos(rotZ);
        const sinZ = Math.sin(rotZ);
        for (let c = 0; c < contacts.length; c++) {
          const [tag, lx, lz] = contacts[c];
          const x1 = lx * cosZ;
          const y1 = lx * sinZ;
          const y2 = y1 * cosX - lz * sinX;
          const z2 = y1 * sinX + lz * cosX;
          const wx = rootX + x1 * cosY + z2 * sinY;
          const wz = rootZ - x1 * sinY + z2 * cosY;
          const wy = rootY + y2;
          pushSample(kind, `${id}:${tag}`, wx, wz, wy);
        }
      };

      const checkCarContacts = (kind: string, id: string, groupObj: THREE.Group, yaw: number) => {
        const rootX = groupObj.position.x;
        const rootY = groupObj.position.y;
        const rootZ = groupObj.position.z;
        const rotX = groupObj.rotation.x;
        const rotZ = groupObj.rotation.z;
        const sinY = Math.sin(yaw);
        const cosY = Math.cos(yaw);
        const cosX = Math.cos(rotX);
        const sinX = Math.sin(rotX);
        const cosZ = Math.cos(rotZ);
        const sinZ = Math.sin(rotZ);
        const contacts: [string, number, number][] = [
          ['fl', -0.72, 1.18],
          ['fr', 0.72, 1.18],
          ['rl', -0.72, -1.12],
          ['rr', 0.72, -1.12],
        ];
        for (let c = 0; c < contacts.length; c++) {
          const [tag, lx, lz] = contacts[c];
          const x1 = lx * cosZ;
          const y1 = lx * sinZ;
          const y2 = y1 * cosX - lz * sinX;
          const z2 = y1 * sinX + lz * cosX;
          const wx = rootX + x1 * cosY + z2 * sinY;
          const wz = rootZ - x1 * sinY + z2 * cosY;
          const wy = rootY + y2;
          pushSample(kind, `${id}:${tag}`, wx, wz, wy);
        }
      };

      for (let i = 0; i < blockadeControls.length; i++) {
        const bc = blockadeControls[i];
        const isPre = currentTrialMode === 'pre-race';
        if (bc.drayRoot) {
          const wPos = blockadeLocalToWorld(bc.blk, bc.drayRoot.position.x, bc.drayRoot.position.z);
          checkDrayContacts(
            'blockade-dray',
            bc.blk.id,
            wPos.x,
            bc.baseH + bc.drayRoot.position.y,
            wPos.z,
            bc.blk.yaw + bc.drayRoot.rotation.y,
            bc.drayRoot.rotation.x,
            bc.drayRoot.rotation.z,
            1.72
          );
        }
        for (let s = 0; s < bc.specOffsets.length; s++) {
          const so = bc.specOffsets[s];
          const wx = isPre ? so.openWX : so.closedWX;
          const wz = isPre ? so.openWZ : so.closedWZ;
          pushSample(
            'blockade-spectator',
            `${bc.blk.id}-spec-${s}`,
            wx,
            wz,
            bc.baseH + so.sp.group.position.y
          );
        }
      }

      for (let i = 0; i < spectators.length; i++) {
        const sp = spectators[i];
        if (sp.collidable) {
          pushSample('spectator', `spec-${i}`, sp.x, sp.z, sp.group.position.y);
        } else if (bandStandSpectators.has(sp)) {
          pushSample('bandstand-spectator', `band-${i}`, sp.x, sp.z, bandStandGroup.position.y + sp.group.position.y);
        }
      }

      for (let i = 0; i < walkers.length; i++) {
        const w = walkers[i];
        pushSample('walker', `walker-${i}`, w.x, w.z, w.group.position.y);
      }

      pushSample(
        'constable',
        'constable-finch',
        SPEED_TRAP_ZONE.constableX,
        SPEED_TRAP_ZONE.constableZ,
        constableFinch.group.position.y
      );
      for (let i = 0; i < beatConstables.length; i++) {
        const cop = beatConstables[i];
        pushSample('constable', `beat-${i}`, cop.x, cop.z, cop.group.position.y);
      }
      pushSample('piper', 'angus-piper', piper.x, piper.z, piperGroup.position.y);

      for (let i = 0; i < dogs.length; i++) {
        const dg = dogs[i];
        const actualY = dg.speed > 0.5 || dg.barkLevel > 0.25 ? getRenderedGroundHeight(dg.x, dg.z) : dg.group.position.y;
        pushSample('dog', `dog-${i}`, dg.x, dg.z, actualY);
      }
      for (let i = 0; i < sheepList.length; i++) {
        const sh = sheepList[i];
        const speedMag = Math.hypot(sh.vx, sh.vz);
        const actualY = sh.panicTimer > 0 && speedMag > 1.0 ? getRenderedGroundHeight(sh.x, sh.z) : sh.group.position.y;
        pushSample('sheep', `sheep-${i}`, sh.x, sh.z, actualY);
      }
      for (let i = 0; i < looseHorseMeshes.length; i++) {
        const h = looseHorseMeshes[i];
        pushSample('horse', `loose-horse-${i}`, h.x, h.z, h.group.position.y);
      }
      for (let i = 0; i < streetCats.length; i++) {
        const cat = streetCats[i];
        pushSample('cat', `cat-${i}`, cat.x, cat.z, cat.group.position.y);
      }
      for (let i = 0; i < streetGeese.length; i++) {
        const g = streetGeese[i];
        const actualY = g.flee > 0 ? getRenderedGroundHeight(g.x, g.z) : g.group.position.y;
        pushSample('goose', `goose-${i}`, g.x, g.z, actualY);
      }

      for (let i = 0; i < parkedCarMeshes.length; i++) {
        const pc = parkedCarMeshes[i];
        checkCarContacts('parked-car', `parked-car-${i}`, pc.group, pc.yaw);
      }
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        checkCarContacts('moving-car', mc.id, mc.group, mc.yaw);
      }
      for (let i = 0; i < movingDrays.length; i++) {
        const md = movingDrays[i];
        checkDrayContacts(
          'moving-dray',
          `dray-${i}`,
          md.x,
          md.group.position.y,
          md.z,
          md.yaw,
          md.group.rotation.x,
          md.group.rotation.z,
          1.72
        );
      }
      checkDrayContacts(
        'brewery-dray',
        breweryDray.id,
        breweryDray.x,
        breweryDray.group.position.y,
        breweryDray.z,
        breweryDray.yaw,
        breweryDray.group.rotation.x,
        breweryDray.group.rotation.z,
        1.82
      );
      for (let i = 0; i < movingCyclists.length; i++) {
        const cyc = movingCyclists[i];
        pushSample('cyclist', cyc.id, cyc.x, cyc.z, cyc.group.position.y);
      }
      if (currentTrialMode === 'race') {
        pushSample('marshal', 'race-marshal', marshalX, marshalZ, marshalGroup.position.y);
        for (let i = 0; i < raceAnimals.length; i++) {
          const ra = raceAnimals[i];
          const actualY =
            !raceHeldOnGrid && ra.curSpeedMps > 0.4 ? getRenderedGroundHeight(ra.x, ra.z) : ra.group.position.y;
          pushSample('race-animal', ra.id, ra.x, ra.z, actualY);
        }
      }

      let maxAbsDelta = 0;
      let worst: GroundingSampleEntry | null = null;
      const violations: GroundingSampleEntry[] = [];
      const bySurface: Record<string, GroundingSurfaceSummary> = {};
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const absD = Math.abs(e.delta);
        if (absD > maxAbsDelta) {
          maxAbsDelta = absD;
          worst = e;
        }
        if (absD > threshold) {
          violations.push(e);
        }
        let surfStats = bySurface[e.surface];
        if (!surfStats) {
          surfStats = { surface: e.surface, count: 0, maxAbsDelta: 0, worstId: null, violationCount: 0 };
          bySurface[e.surface] = surfStats;
        }
        surfStats.count++;
        if (absD > surfStats.maxAbsDelta) {
          surfStats.maxAbsDelta = absD;
          surfStats.worstId = e.id;
        }
        if (absD > threshold) {
          surfStats.violationCount++;
        }
      }
      return {
        ok: violations.length === 0,
        count: entries.length,
        maxAbsDelta,
        worst,
        violations,
        bySurface,
      };
    },
    getFootprintEntries: (): readonly FootprintAuditEntry[] => trafficFootprintEntries,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
