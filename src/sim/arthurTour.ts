import { STREET_NAMES } from './harbourStreet';
import * as THREE from 'three';
import {
  TOTAL_CIRCUIT_LEN,
  projectToCircuitLoop,
  sampleCircuitLoop, circuitDist, metresFromStart, START_LINE_DIST,
  wrapCircuitAngle,
} from './circuitPath';
import type { CircuitLeg } from './terrain';
import { getTourSpeechBridgeStatus } from './audio';
import { isBesideAvenue, islandSpeedCap, laneKeepOut, roadEdgeLane } from './roadIslands';
import { ModelTInstrumentKey } from './modelTGeometry';
import { SEAT_SWAP_SEC } from './seatSwap';
import { ArthurTourHudState, ArthurTourPhase, VehicleControls, VehicleState } from './types';

// ---------------------------------------------------------------------------
// 1. Persistent Browser Memory for the Nocturnal Kiwi Grudge
// ---------------------------------------------------------------------------

const KIWI_GRUDGE_STORAGE_KEY = 'oamaru_1914_kiwi_grudge_v1';

export interface PersistedKiwiGrudge {
  active: boolean;
}

export function loadPersistedKiwiGrudge(): PersistedKiwiGrudge {
  if (typeof window === 'undefined') return { active: false };
  try {
    const raw = window.localStorage.getItem(KIWI_GRUDGE_STORAGE_KEY);
    if (!raw) return { active: false };
    const parsed = JSON.parse(raw) as Partial<PersistedKiwiGrudge>;
    return {
      active: Boolean(parsed.active),
    };
  } catch {
    return { active: false };
  }
}

export function savePersistedKiwiGrudge(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedKiwiGrudge = { active };
    window.localStorage.setItem(KIWI_GRUDGE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearPersistedKiwiGrudge(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KIWI_GRUDGE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// 2. Mechanic Arthur's Guided Pre-Race Tour Script & Autonomous Driver
// ---------------------------------------------------------------------------

/** The road the lesson starts on, as its chapters name it (harbourStreet.ts). */
const WHARF_ROAD = STREET_NAMES.wharfRoadTitle;

interface TourIntroBeat {
  id: string;
  startSec: number;
  minDemoSec: number;
  chapterTitle: string;
  line: string;
  controlHint: string;
  highlightKey: ModelTInstrumentKey | null;
}

const TOUR_INTRO_BEATS: readonly TourIntroBeat[] = [
  {
    id: 'intro-welcome',
    startSec: 0.0,
    minDemoSec: 2.4,
    chapterTitle: `${WHARF_ROAD} · Meet Mechanic Arthur`,
    line: "G'day! I'm Arthur 'Spanner' O'Malley—make yourself comfy on the back seat! First, let's switch the brass ignition coil box ON.",
    controlHint: 'Hold right-mouse drag (or drag screen on touch) anytime to look around · B look back · Z centre',
    highlightKey: 'ignition',
  },
  {
    id: 'intro-spark',
    startSec: 3.1,
    minDemoSec: 2.2,
    chapterTitle: `${WHARF_ROAD} · Spark & Throttle Levers`,
    line: "Left brass lever retards the Spark before cranking so she won't kick your thumb off; right lever sets the Hand Throttle.",
    controlHint: 'Q / E adjusts Spark · Hand Throttle sets idle & cruise',
    highlightKey: 'sparkThrottle',
  },
  {
    id: 'intro-crank',
    startSec: 6.1,
    minDemoSec: 2.2,
    chapterTitle: `${WHARF_ROAD} · Hand-Cranking Lizzie`,
    line: 'A brisk pull on the front hand-crank fires all four trembler coils—listen to Henry Ford’s twenty-horsepower purr!',
    controlHint: 'C cranks engine · I toggles ignition',
    highlightKey: 'crank',
  },
  {
    id: 'intro-pedals',
    startSec: 8.8,
    minDemoSec: 2.8,
    chapterTitle: `${WHARF_ROAD} · Planetary Pedals & Gears`,
    line: 'No stick shift here! Left pedal is Low gear, middle is Reverse, right is the Brake, and the outer lever locks High gear or Park.',
    controlHint: 'Simple or Authentic 1914 (Shift Low · X Rev · S Brake · Space Lever)',
    highlightKey: 'pedals',
  },
  {
    id: 'intro-launch',
    startSec: 11.4,
    minDemoSec: 2.2,
    chapterTitle: `${WHARF_ROAD} · Pulling Away in Low`,
    line: "Handbrake forward, press Low pedal to roll off smoothly—righto, let's take a full lap of Oamaru so I can point out the sights and local gossip!",
    controlHint: 'Right-mouse drag (or touch drag) looks around · B glance back · Z centre',
    highlightKey: 'handbrake',
  },
];

const SPEECH_FALLBACK_CPS = 14.65;

interface TourLapBeat {
  id: string;
  /** Where on the lap it is said, or as soon after as Arthur has finished the line before (circuitDist()). */
  leg: CircuitLeg;
  share: number;
  chapterTitle: string;
  line: string;
  controlHint: string;
  highlightKey: ModelTInstrumentKey | null;
}

export const TOUR_LAP_BEATS: readonly TourLapBeat[] = [
  {
    id: 'lap-harbour',
    leg: 'wharf-road',
    share: 0.23,
    chapterTitle: `${WHARF_ROAD} · Whitestone Precinct`,
    line: "Down to the wharf, across Harbour Street and its whitestone grain stores! Mind the boarders stepping out of the Criterion Hotel; they give less warning than a worn kingpin.",
    controlHint: 'Look left & right with right-mouse drag or touch drag (B glance back)',
    highlightKey: null,
  },
  {
    id: 'lap-bagpiper',
    leg: 'wharf-road',
    share: 0.41,
    chapterTitle: `${WHARF_ROAD} · Angus the Bagpiper`,
    line: "Hear Angus MacLeod tuning those Highland pipes? Between you and me, the locals wouldn't mind a bit if you clipped the bagpiper—most of Tyne Street's been praying for five minutes of quiet!",
    controlHint: 'Watch the kerb ahead by dragging with the right mouse button',
    highlightKey: null,
  },
  {
    id: 'lap-wharf',
    leg: 'wharf-road',
    share: 0.83,
    chapterTitle: 'Quay Esplanade · Sumpter Wharf',
    line: "Easing into High gear along Quay Esplanade! That's Sumpter Wharf to the east—old Captain Pike spins yarns by the sheds, and those wharf geese think they own the cobbles.",
    controlHint: 'High gear cruises smoothly on flat macadam',
    highlightKey: 'gauges',
  },
  {
    id: 'lap-wanbrow',
    leg: 'quay',
    share: 0.36,
    chapterTitle: 'Cape Wanbrow · Shifting Down to Low Gear',
    line: "Steep climb up Cape Wanbrow ahead! Watch me drop back into Low gear so the thermosyphon radiator stays cool—lug her uphill in High and she'll boil like a billy tea!",
    controlHint: 'Authentic 1914 tip: hold Shift (Low) on steep climbs',
    highlightKey: 'pedals',
  },
  {
    id: 'lap-sheep',
    leg: 'quay',
    share: 0.84,
    chapterTitle: 'Cape Wanbrow · Baa-bara & Farm Collies',
    line: "Spot the paddocks? That's where Baa-bara our prize Merino ewe grazes—she's the only passenger daft enough to ride shotgun on Race Day! And mind those collies, they love chasing tyres.",
    controlHint: 'Press P near waving locals when driving solo',
    highlightKey: null,
  },
  {
    id: 'lap-kiwi-warning',
    leg: 'cape-road',
    share: 0.25,
    chapterTitle: 'Cape Wanbrow Ridge · Strict Warning: Nocturnal Kiwis!',
    line: "Now listen close—if you explore Oamaru after dark, never try to run over a Kiwi! They only pop up at night. You'll miss the nimble blighter anyway, then every local nearby will chase you down, remember your car, shout after you, and Constable Finch will want your number!",
    controlHint: 'Kiwis appear only at night in Pre-Race mode',
    highlightKey: null,
  },
  {
    id: 'lap-ridge',
    leg: 'cape-road',
    share: 0.72,
    chapterTitle: 'Summit Ridge · Harbour Panorama',
    line: "Back into High gear across the ridge—splendid view over the South Pacific and Whitestone spires! Advance the Spark slightly at cruising revs to keep her pulling crisp.",
    controlHint: 'Drag with right mouse button (or touch drag) to glance up at rooftops or down at gauges',
    highlightKey: 'sparkThrottle',
  },
  {
    id: 'lap-severn',
    leg: 'severn',
    share: 0.1,
    chapterTitle: 'Severn Street · Wet Stones',
    line: "Coasting down Severn Street now. Keep an ear out for the NZR shunting engine's whistle down at the harbour siding, and feather the right brake pedal gently on wet stones.",
    controlHint: 'S brakes smoothly without locking the rear wheels',
    highlightKey: 'pedals',
  },
  {
    id: 'lap-thames',
    leg: 'north-corner',
    share: 0.18,
    chapterTitle: 'Thames Street · Town Hall & Opera House & Constable Finch',
    line: "Grand Whitestone hall on your side is the Oamaru Town Hall and Opera House where Mrs. Kensington waits—and ahead stands Constable Finch's speed trap. If the town ever holds a Kiwi grudge against you, pull up to a dead stop beside Finch to clear your name!",
    controlHint: 'Stopping beside Constable Finch clears any Kiwi grudge',
    highlightKey: null,
  },
  {
    id: 'lap-finish-approach',
    leg: 'thames',
    share: 0.77,
    chapterTitle: `${WHARF_ROAD} · Returning to the Arrival Line`,
    line: "Rounding the Chief Post Office back onto the wharf road! Ease off the throttle, tap the brake, and pull the handbrake back to Park right under the arrival banner.",
    controlHint: 'Almost back at the Start / Finish line',
    highlightKey: 'handbrake',
  },
];

/** The lesson begins 2 m before the start line. */
const TOUR_START_DIST = START_LINE_DIST - 2;
/** Metres driven when a beat is due. The first is due at once. */
export const beatDueM = (b: TourLapBeat): number => (b === TOUR_LAP_BEATS[0] ? 0 : metresFromStart(circuitDist(b.leg, b.share)) + 2);

const TOUCH_CONTROL_HINT_MAP: Record<string, string> = {
  'intro-welcome': 'Drag to look around',
  'intro-spark': 'Open Controls for Spark & Throttle sliders',
  'intro-crank': 'Tap Crank or Ignition when engine is off',
  'intro-pedals': 'Touch Controls: Left/Right Steer · Drive/Low · Rev · Brake',
  'intro-launch': 'Drag to look around anytime during the tour',
  'lap-harbour': 'Drag to look left & right along the wharf road',
  'lap-bagpiper': 'Drag to watch the kerb ahead',
  'lap-wanbrow': 'Authentic 1914 tip: hold Low on steep climbs',
  'lap-sheep': 'Tap Board near waving locals when driving solo',
  'lap-ridge': 'Drag to glance up at rooftops or down at gauges',
  'lap-severn': 'Hold Brake smoothly without locking the rear wheels',
};

export interface ArthurTourStepResult {
  active: boolean;
  phase: ArthurTourPhase;
  occupantMode: 'player-driver' | 'arthur-driver' | 'handover';
  handoverT: number;
  highlightKey: ModelTInstrumentKey | null;
  spokenLine: { text: string; speaker: string } | null;
  hornPulse: boolean;
  hud: ArthurTourHudState | null;
  justCompleted: boolean;
}

export interface ArthurTourSerializedState {
  phase: ArthurTourPhase;
  introClock: number;
  handoverClock: number;
  crankTriggered: boolean;
  traveledMeters: number;
  lastCircuitDist: number;
  activeBeatId: string | null;
  activeChapterTitle: string;
  activeLine: string;
  activeControlHint: string | null;
  activeHighlight: ModelTInstrumentKey | null;
  spokenBeatIds: string[];
  brakingForFinish: boolean;
}

export interface ArthurTourController {
  startTour: (state: VehicleState, controls: VehicleControls) => void;
  skipToHandover: (state: VehicleState, controls: VehicleControls) => void;
  cancelTour: () => void;
  isActive: () => boolean;
  getPhase: () => ArthurTourPhase;
  captureState: () => ArthurTourSerializedState;
  applyState: (saved: ArthurTourSerializedState, touchActive?: boolean) => {
    hud: ArthurTourHudState | null;
    currentLine: { text: string; speaker: string } | null;
    occupantMode: 'player-driver' | 'arthur-driver' | 'handover';
    highlightKey: ModelTInstrumentKey | null;
  };
  step: (
    dt: number,
    wallDt: number,
    state: VehicleState,
    controls: VehicleControls,
    touchActive?: boolean,
    trafficObstacles?: ReadonlyArray<TourTrafficObstacle>
  ) => ArthurTourStepResult;
}

// ---------------------------------------------------------------------------
// Traffic awareness for Arthur's demo lap
// ---------------------------------------------------------------------------

/** Anything on or near the road that Arthur must not drive into (shape of traffic.getObstacles()). */
export interface TourTrafficObstacle {
  x: number;
  z: number;
  radius: number;
  kind?: string;
  vx?: number;
  vz?: number;
}

export interface TourTrafficPlan {
  /** Lane offset Arthur should steer towards (base tour lane unless he is passing something). */
  targetLane: number;
  /** Highest speed that keeps a safe gap to whatever blocks the lane he is in (Infinity when clear). */
  speedCapMps: number;
  /** Index into the obstacle list of what limits his speed, or -1. */
  leadIndex: number;
  /** Gap in metres to that obstacle (Infinity when clear). */
  leadGapM: number;
}

export const TOUR_BASE_LANE_OFFSET = -1.6; // Left-hand (NZ) driving lane inside the circuit
/**
 * The lesson is always in the Ford. These are his allowance for it, its body (vehicles/vehicleSpecs.ts) and some room; three
 * circles along it stand for the body when he looks ahead.
 */
const TOUR_HULL_CIRCLES: readonly { zOffset: number; radius: number }[] = [
  { zOffset: 0.84, radius: 0.86 },
  { zOffset: 0.0, radius: 0.88 },
  { zOffset: -0.82, radius: 0.86 },
];
const TOUR_CAR_HALF_WIDTH = 0.95;
const TOUR_SIDE_MARGIN = 0.6;
const TOUR_SIDE_MARGIN_MOVING = 1.2;
const TOUR_LATERAL_PREVIEW_S = 1.6;
const TOUR_CAR_HALF_LENGTH = 2.1;
const TOUR_FOLLOW_GAP = 3.0;
const TOUR_LOOK_AHEAD = 34;
const TOUR_LOOK_BEHIND = 7;
/** Furthest Arthur will move towards the crown of the road to pass a slow cart. */
const TOUR_PASS_MAX_LANE = 1.4;
/** Closest Arthur will move towards the kerb to keep clear of something on the crown side. */
const TOUR_KERB_MIN_LANE = -3.4;

/** C-065: he steers a real car, so he sets up for an island in the road before the corner that leads to it. */
const TOUR_ISLAND_SIGHT_M = 46;
const TOUR_ISLAND_LOOKAHEAD_M = 6.5;

const TOUR_TTC_HORIZON_S = 3.0;
const TOUR_TTC_STEP_S = 0.1;
const TOUR_TTC_STOP_S = 1.3;
const TOUR_TTC_MARGIN = 0.3;

/** First time (s) within the horizon at which the car's hull is predicted to touch the obstacle, or null. */
function predictTourContact(
  carDist: number,
  carLane: number,
  carSpeedMps: number,
  obs: TourTrafficObstacle
): number | null {
  const vx = obs.vx ?? 0;
  const vz = obs.vz ?? 0;
  for (let t = TOUR_TTC_STEP_S; t <= TOUR_TTC_HORIZON_S + 1e-6; t += TOUR_TTC_STEP_S) {
    const c = sampleCircuitLoop(carDist + carSpeedMps * t, carLane);
    const ox = obs.x + vx * t;
    const oz = obs.z + vz * t;
    for (let h = 0; h < TOUR_HULL_CIRCLES.length; h++) {
      const hc = TOUR_HULL_CIRCLES[h];
      const hx = c.x + c.fx * hc.zOffset;
      const hz = c.z + c.fz * hc.zOffset;
      const reach = obs.radius + hc.radius + TOUR_TTC_MARGIN;
      if ((hx - ox) * (hx - ox) + (hz - oz) * (hz - oz) < reach * reach) return t;
    }
  }
  return null;
}

function wrapCircuitDelta(d: number): number {
  if (d > TOTAL_CIRCUIT_LEN * 0.5) return d - TOTAL_CIRCUIT_LEN;
  if (d < -TOTAL_CIRCUIT_LEN * 0.5) return d + TOTAL_CIRCUIT_LEN;
  return d;
}

/**
 * Decide how Arthur deals with traffic on his lap. Pure: depends only on where the
 * car is along the circuit (carDist, curLane) and on the obstacle list.
 *
 * - Anything ahead (or alongside) that sits within a car's width of the base tour lane
 *   and can be passed without crossing TOUR_PASS_MAX_LANE moves his target lane out.
 * - Anything ahead that overlaps the lane he is actually in caps his speed so he
 *   follows it at TOUR_FOLLOW_GAP and stops behind it if it stops.
 */
export function planTourTraffic(
  carDist: number,
  curLane: number,
  obstacles: ReadonlyArray<TourTrafficObstacle> | undefined,
  carSpeedMps = 0
): TourTrafficPlan {
  // C-065: beside an island in the road his lane is the open strip on the left of it, and nobody is passed there.
  const island = laneKeepOut(carDist, 1.55, TOUR_ISLAND_SIGHT_M);
  const baseLane = island ? Math.min(TOUR_BASE_LANE_OFFSET, island.lo) : TOUR_BASE_LANE_OFFSET;
  const passMax = island ? baseLane : TOUR_PASS_MAX_LANE;
  const kerbMin = Math.min(TOUR_KERB_MIN_LANE, baseLane - 0.6, isBesideAvenue(carDist) ? -roadEdgeLane(carDist) : 0);
  const plan: TourTrafficPlan = {
    targetLane: baseLane,
    speedCapMps: Infinity,
    leadIndex: -1,
    leadGapM: Infinity,
  };
  if (!obstacles) return plan;
  let passFloor = baseLane;
  let keepCeiling = Infinity;
  // Cheap straight-line pre-filter so only nearby obstacles are projected onto the circuit
  const carPos = sampleCircuitLoop(carDist, curLane);
  const nearSq = (TOUR_LOOK_AHEAD + 12) * (TOUR_LOOK_AHEAD + 12);
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (!(obs.radius > 0)) continue;
    const dxCar = obs.x - carPos.x;
    const dzCar = obs.z - carPos.z;
    if (dxCar * dxCar + dzCar * dzCar > nearSq) continue;
    const proj = projectToCircuitLoop(obs.x, obs.z);
    if (Math.abs(proj.laneOffset) > roadEdgeLane(proj.dist) + 3.4) continue; // off the carriageway
    const ahead = wrapCircuitDelta(proj.dist - carDist);
    if (ahead < -TOUR_LOOK_BEHIND || ahead > TOUR_LOOK_AHEAD) continue;
    const vx = obs.vx ?? 0;
    const vz = obs.vz ?? 0;
    const obsAlongMps = Math.max(0, vx * proj.fx + vz * proj.fz);
    const isMoving = Math.hypot(vx, vz) > 0.3;
    // Carts and cars drift across the road as they dodge things: allow more room, and
    // look where this one is heading over the next TOUR_LATERAL_PREVIEW_S seconds.
    const clearNeeded = obs.radius + TOUR_CAR_HALF_WIDTH + (isMoving ? TOUR_SIDE_MARGIN_MOVING : TOUR_SIDE_MARGIN);
    const latDrift = THREE.MathUtils.clamp((vx * proj.nx + vz * proj.nz) * TOUR_LATERAL_PREVIEW_S, -2.5, 2.5);
    const laneLo = Math.min(proj.laneOffset, proj.laneOffset + latDrift);
    const laneHi = Math.max(proj.laneOffset, proj.laneOffset + latDrift);
    const laneGapTo = (lane: number) => (lane < laneLo ? laneLo - lane : lane > laneHi ? lane - laneHi : 0);

    // Anything that crowds the base lane: pass it on the crown side if it sits towards the
    // kerb, or tuck in towards the kerb if it sits (or is drifting) towards the crown
    if (laneGapTo(baseLane) < clearNeeded) {
      if (proj.laneOffset <= baseLane) {
        const passLane = laneHi + clearNeeded;
        if (passLane <= passMax) passFloor = Math.max(passFloor, passLane);
      } else {
        const keepLane = laneLo - clearNeeded;
        if (keepLane >= kerbMin) keepCeiling = Math.min(keepCeiling, keepLane);
      }
    }

    // Follow anything ahead that overlaps the lane the car is in right now
    if (ahead > 0 && laneGapTo(curLane) < clearNeeded) {
      const gap = ahead - obs.radius - TOUR_CAR_HALF_LENGTH;
      const room = gap - TOUR_FOLLOW_GAP;
      const cap = room <= 0 ? 0 : obsAlongMps + Math.sqrt(2 * 2.2 * room);
      if (cap < plan.speedCapMps) {
        plan.speedCapMps = cap;
        plan.leadIndex = i;
        plan.leadGapM = gap;
      }
    }

    // Safety net for what the lane picture misses (carts swerving across, a dray coming out
    // of a side road, corner-cutting): sweep the car's hull along the road and the obstacle
    // along its own velocity for TOUR_TTC_HORIZON_S, and slow down for any predicted touch.
    if (ahead > -TOUR_CAR_HALF_LENGTH) {
      const tc = predictTourContact(carDist, curLane, Math.max(carSpeedMps, 2), obs);
      if (tc !== null) {
        const cap = tc <= TOUR_TTC_STOP_S ? 0 : obsAlongMps + (tc - TOUR_TTC_STOP_S) * 2.0;
        if (cap < plan.speedCapMps) {
          plan.speedCapMps = cap;
          plan.leadIndex = i;
          plan.leadGapM = Math.max(0, ahead - obs.radius - TOUR_CAR_HALF_LENGTH);
        }
      }
    }
  }
  // When both sides are crowded the gap is too narrow to use: hold the base lane and let
  // the follow cap above slow him behind whichever is in the way.
  if (passFloor <= keepCeiling) {
    plan.targetLane = keepCeiling < baseLane ? keepCeiling : passFloor;
  }
  return plan;
}

export function createArthurTourController(): ArthurTourController {
  let phase: ArthurTourPhase = 'idle';
  let introClock = 0;
  let handoverClock = 0;
  let crankTriggered = false;
  let traveledMeters = 0;
  let lastCircuitDist = TOUR_START_DIST;
  let activeChapterTitle = '';
  let activeLine = '';
  let activeBeatId: string | null = null;
  let activeControlHint: string | null = null;
  let activeHighlight: ModelTInstrumentKey | null = null;
  let spokenBeatIds = new Set<string>();
  let brakingForFinish = false;
  let introBeatIdx = 0;
  let beatElapsedSec = 0;
  let speechIdleSec = 0;
  let beatSpeechSeenBusy = false;

  const TOUR_LANE_OFFSET = TOUR_BASE_LANE_OFFSET;
  let tourLane = TOUR_BASE_LANE_OFFSET; // eases out to pass slow traffic, then back

  const resetInternal = () => {
    introClock = 0;
    handoverClock = 0;
    crankTriggered = false;
    traveledMeters = 0;
    lastCircuitDist = TOUR_START_DIST;
    activeChapterTitle = '';
    activeLine = '';
    activeBeatId = null;
    activeControlHint = null;
    activeHighlight = null;
    spokenBeatIds = new Set<string>();
    brakingForFinish = false;
    tourLane = TOUR_BASE_LANE_OFFSET;
    introBeatIdx = 0;
    beatElapsedSec = 0;
    speechIdleSec = 0;
    beatSpeechSeenBusy = false;
  };

  const snapToArrivalLine = (state: VehicleState, controls: VehicleControls) => {
    const startPose = sampleCircuitLoop(TOUR_START_DIST, TOUR_LANE_OFFSET);
    state.x = startPose.x;
    state.z = startPose.z;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.yaw = startPose.yaw;
    state.yawRate = 0;
    state.pitch = 0;
    state.roll = 0;
    state.speedMps = 0;
    state.speedMph = 0;
    state.forwardSpeedMps = 0;
    state.steerAngle = 0;
    controls.steer = 0;
    controls.throttleInput = 0;
    controls.brakeInput = 0;
    controls.reverseInput = false;
    controls.lowPedal = false;
    controls.reversePedal = false;
    controls.brakePedal = false;
    controls.handbrakePos = 0.5;
  };

  return {
    startTour: (state, controls) => {
      resetInternal();
      phase = 'intro';
      snapToArrivalLine(state, controls);
      // Start with ignition off so Arthur physically demonstrates starting Lizzie
      state.ignitionOn = false;
      state.engineRunning = false;
      state.rpm = 0;
      state.crankingProgress = 0;
      state.gear = 'N';
      controls.sparkAdvance = 0.2;
      controls.handThrottle = 0.18;
      controls.handbrakePos = 1.0; // Park brake pulled for startup demo
      state.sparkAdvance = 0.2;
      state.handThrottle = 0.18;
      state.handbrakePos = 1.0;
    },

    skipToHandover: (state, controls) => {
      if (phase === 'idle' || phase === 'complete' || phase === 'handover') return;
      phase = 'handover';
      handoverClock = 0;
      state.ignitionOn = true;
      state.engineRunning = true;
      state.rpm = Math.max(540, state.rpm);
      state.vx = 0;
      state.vz = 0;
      state.speedMps = 0;
      state.speedMph = 0;
      state.forwardSpeedMps = 0;
      state.yawRate = 0;
      controls.steer = 0;
      controls.throttleInput = 0;
      controls.brakeInput = 1;
      controls.brakePedal = true;
      controls.lowPedal = false;
      controls.handbrakePos = 1.0;
      activeChapterTitle = 'Handing Over the Wheel';
      activeLine =
        "Righto, she's all yours! I'll hop out onto the kerb—climb round into the driver's seat and enjoy Oamaru!";
      activeControlHint = 'Taking the driver seat...';
      activeHighlight = null;
    },

    cancelTour: () => {
      phase = 'idle';
      resetInternal();
    },

    isActive: () => phase === 'intro' || phase === 'driving' || phase === 'handover',

    getPhase: () => phase,

    captureState: (): ArthurTourSerializedState => ({
      phase,
      introClock,
      handoverClock,
      crankTriggered,
      traveledMeters,
      lastCircuitDist,
      activeBeatId,
      activeChapterTitle,
      activeLine,
      activeControlHint,
      activeHighlight,
      spokenBeatIds: Array.from(spokenBeatIds),
      brakingForFinish,
    }),

    applyState: (saved: ArthurTourSerializedState, touchActive = false) => {
      phase = saved.phase;
      introClock = saved.introClock;
      handoverClock = saved.handoverClock;
      crankTriggered = saved.crankTriggered;
      traveledMeters = saved.traveledMeters;
      lastCircuitDist = saved.lastCircuitDist;
      brakingForFinish = saved.brakingForFinish;
      spokenBeatIds = new Set(saved.spokenBeatIds);

      if (phase === 'idle' || phase === 'complete') {
        activeBeatId = null;
        activeChapterTitle = '';
        activeLine = '';
        activeControlHint = null;
        activeHighlight = null;
        introBeatIdx = 0;
        beatElapsedSec = 0;
        speechIdleSec = 0;
        beatSpeechSeenBusy = false;
        return {
          hud: null,
          currentLine: null,
          occupantMode: 'player-driver' as const,
          highlightKey: null,
        };
      }

      if (phase === 'intro') {
        let inferredIdx = 0;
        if (saved.activeBeatId) {
          const byId = TOUR_INTRO_BEATS.findIndex((b) => b.id === saved.activeBeatId);
          if (byId >= 0) inferredIdx = byId;
        } else {
          for (let i = 0; i < TOUR_INTRO_BEATS.length; i++) {
            if (introClock >= TOUR_INTRO_BEATS[i].startSec) {
              inferredIdx = i;
            }
          }
        }
        introBeatIdx = inferredIdx;
        const currentBeat = TOUR_INTRO_BEATS[introBeatIdx];
        beatElapsedSec = Math.max(0, introClock - currentBeat.startSec);
        speechIdleSec = 0;
        beatSpeechSeenBusy = false;
        activeBeatId = saved.activeBeatId ?? currentBeat.id;
        activeChapterTitle = saved.activeChapterTitle || currentBeat.chapterTitle;
        activeLine = saved.activeLine || currentBeat.line;
        activeControlHint = saved.activeControlHint ?? currentBeat.controlHint;
        activeHighlight = saved.activeHighlight ?? currentBeat.highlightKey;
        for (let i = 0; i <= introBeatIdx; i++) {
          spokenBeatIds.add(TOUR_INTRO_BEATS[i].id);
        }
      } else if (phase === 'driving') {
        let currentLapBeat: TourLapBeat | null = null;
        const activeIdxInLap = saved.activeBeatId
          ? TOUR_LAP_BEATS.findIndex((b) => b.id === saved.activeBeatId)
          : -1;
        for (let i = 0; i < TOUR_LAP_BEATS.length; i++) {
          const b = TOUR_LAP_BEATS[i];
          const shouldBeSpoken =
            activeIdxInLap >= 0
              ? i <= activeIdxInLap
              : saved.spokenBeatIds.length === 0 && traveledMeters >= beatDueM(b);
          if (shouldBeSpoken) {
            currentLapBeat = b;
            spokenBeatIds.add(b.id);
          }
        }
        const fallbackBeat = currentLapBeat ?? TOUR_INTRO_BEATS[TOUR_INTRO_BEATS.length - 1];
        introBeatIdx = TOUR_INTRO_BEATS.length - 1;
        beatElapsedSec = 0;
        speechIdleSec = 0;
        beatSpeechSeenBusy = false;
        activeBeatId = saved.activeBeatId ?? fallbackBeat.id;
        activeChapterTitle = saved.activeChapterTitle || fallbackBeat.chapterTitle;
        activeLine = saved.activeLine || fallbackBeat.line;
        activeControlHint = saved.activeControlHint ?? fallbackBeat.controlHint;
        activeHighlight = saved.activeHighlight ?? null;
      } else {
        introBeatIdx = TOUR_INTRO_BEATS.length - 1;
        beatElapsedSec = 0;
        speechIdleSec = 0;
        beatSpeechSeenBusy = false;
        activeBeatId = saved.activeBeatId ?? null;
        activeChapterTitle = saved.activeChapterTitle || 'Taking the Wheel';
        activeLine =
          saved.activeLine ||
          "Righto, she's all yours! I'll hop out onto the kerb—climb round into the driver's seat and enjoy Oamaru!";
        activeControlHint = saved.activeControlHint ?? 'Climbing into the right-hand driver seat...';
        activeHighlight = null;
      }

      const hint =
        touchActive && activeBeatId && TOUCH_CONTROL_HINT_MAP[activeBeatId]
          ? TOUCH_CONTROL_HINT_MAP[activeBeatId]
          : activeControlHint;
      const pct =
        phase === 'intro'
          ? 0
          : phase === 'handover'
            ? 100
            : Math.min(99, Math.max(1, Math.round((traveledMeters / TOTAL_CIRCUIT_LEN) * 100)));

      return {
        hud: {
          phase,
          chapterTitle: activeChapterTitle,
          speakerLine: activeLine,
          controlHint: hint,
          progressPct: pct,
        },
        currentLine: activeLine ? { text: activeLine, speaker: 'Mechanic' } : null,
        occupantMode: phase === 'handover' ? ('handover' as const) : ('arthur-driver' as const),
        highlightKey: activeHighlight,
      };
    },

    step: (dt, wallDt, state, controls, touchActive = false, trafficObstacles) => {
      let spokenLine: { text: string; speaker: string } | null = null;
      let hornPulse = false;
      const speechStatus = getTourSpeechBridgeStatus();

      const formatHint = (beatId: string | null, fallback: string | null): string | null =>
        touchActive && beatId && TOUCH_CONTROL_HINT_MAP[beatId]
          ? TOUCH_CONTROL_HINT_MAP[beatId]
          : fallback;

      // Keep CaptionLine subtitle synchronized with actual utterance startAtMs -> endAtMs when audio speech is active
      const resolveHudSpeakerLine = (emittedNow: boolean): string => {
        if (!speechStatus.canSpeak) return activeLine;
        if (dt === 0 && wallDt === 0 && emittedNow) return activeLine;
        if (speechStatus.activeLineStarted && speechStatus.activeLineText) {
          return speechStatus.activeLineText;
        }
        return '';
      };

      if (phase === 'idle' || phase === 'complete') {
        return {
          active: false,
          phase,
          occupantMode: 'player-driver',
          handoverT: 0,
          highlightKey: null,
          spokenLine: null,
          hornPulse: false,
          hud: null,
          justCompleted: false,
        };
      }

      if (phase === 'intro') {
        introClock += wallDt;
        beatElapsedSec += wallDt;
        if (speechStatus.busy) {
          beatSpeechSeenBusy = true;
          speechIdleSec = 0;
        } else {
          speechIdleSec += wallDt;
        }

        let currentBeat = TOUR_INTRO_BEATS[Math.max(0, Math.min(TOUR_INTRO_BEATS.length - 1, introBeatIdx))];

        // Emit current intro beat once previous speech has cleanly finished
        if (!spokenBeatIds.has(currentBeat.id) && !speechStatus.busy) {
          spokenBeatIds.add(currentBeat.id);
          activeBeatId = currentBeat.id;
          activeChapterTitle = currentBeat.chapterTitle;
          activeLine = currentBeat.line;
          activeControlHint = currentBeat.controlHint;
          activeHighlight = currentBeat.highlightKey;
          spokenLine = { text: currentBeat.line, speaker: 'Mechanic' };
          beatElapsedSec = 0;
          beatSpeechSeenBusy = false;
          speechIdleSec = 0;
        }

        // Advance to next intro beat strictly after both mechanical demo AND speech completion
        const fallbackReadSec = Math.max(currentBeat.minDemoSec, currentBeat.line.length / SPEECH_FALLBACK_CPS);
        const introSpeechDone = beatSpeechSeenBusy
          ? !speechStatus.busy && speechIdleSec >= 0.25
          : speechStatus.canSpeak
            ? !speechStatus.busy && beatElapsedSec >= Math.max(currentBeat.minDemoSec, 0.45) && beatElapsedSec >= fallbackReadSec
            : beatElapsedSec >= fallbackReadSec;
        const introReadyToAdvance =
          spokenBeatIds.has(currentBeat.id) &&
          beatElapsedSec >= currentBeat.minDemoSec &&
          introSpeechDone;

        let launchTransitionNow = false;
        if (introReadyToAdvance) {
          if (introBeatIdx + 1 < TOUR_INTRO_BEATS.length) {
            introBeatIdx += 1;
            currentBeat = TOUR_INTRO_BEATS[introBeatIdx];
            beatElapsedSec = 0;
            beatSpeechSeenBusy = false;
            speechIdleSec = 0;
            if (!spokenBeatIds.has(currentBeat.id)) {
              spokenBeatIds.add(currentBeat.id);
              activeBeatId = currentBeat.id;
              activeChapterTitle = currentBeat.chapterTitle;
              activeLine = currentBeat.line;
              activeControlHint = currentBeat.controlHint;
              activeHighlight = currentBeat.highlightKey;
              spokenLine = { text: currentBeat.line, speaker: 'Mechanic' };
            }
          } else {
            launchTransitionNow = true;
          }
        }

        // Perform live physical Model T demonstrations synchronized to the active intro beat
        controls.steer = 0;
        controls.throttleInput = 0;
        controls.brakeInput = 1;
        controls.reverseInput = false;
        controls.reversePedal = false;
        controls.lowPedal = false;
        controls.brakePedal = false;

        if (currentBeat.id === 'intro-welcome') {
          state.ignitionOn = beatElapsedSec >= 1.1;
          state.engineRunning = false;
          controls.handbrakePos = 1.0;
        } else if (currentBeat.id === 'intro-spark') {
          state.ignitionOn = true;
          controls.sparkAdvance = THREE.MathUtils.lerp(0.65, 0.22, Math.min(1, beatElapsedSec / 1.8));
          controls.handThrottle = 0.24;
          controls.handbrakePos = 1.0;
        } else if (currentBeat.id === 'intro-crank') {
          state.ignitionOn = true;
          controls.sparkAdvance = 0.25;
          controls.handThrottle = 0.26;
          if (!crankTriggered && beatElapsedSec >= 0.45) {
            crankTriggered = true;
            state.crankingProgress = 1.0;
            state.engineRunning = true;
            state.rpm = 720;
            hornPulse = true;
          } else if (crankTriggered && !state.engineRunning) {
            state.engineRunning = true;
            state.rpm = Math.max(640, state.rpm);
          }
          controls.handbrakePos = 1.0;
        } else if (currentBeat.id === 'intro-pedals') {
          state.ignitionOn = true;
          state.engineRunning = true;
          const pedalCycle = (beatElapsedSec % 2.6) / 2.6;
          controls.lowPedal = pedalCycle < 0.36;
          controls.reversePedal = pedalCycle >= 0.36 && pedalCycle < 0.68;
          controls.brakePedal = pedalCycle >= 0.68;
          controls.sparkAdvance = 0.52;
          controls.handbrakePos = 1.0;
        } else {
          state.ignitionOn = true;
          state.engineRunning = true;
          if (launchTransitionNow) {
            controls.lowPedal = true;
            controls.reversePedal = false;
            controls.brakePedal = false;
            controls.brakeInput = 0;
            controls.handbrakePos = 0.0;
            controls.sparkAdvance = 0.62;
            controls.handThrottle = 0.32;
          } else {
            controls.lowPedal = false;
            controls.reversePedal = false;
            controls.brakePedal = true;
            controls.brakeInput = 1;
            controls.handbrakePos = 1.0;
            controls.sparkAdvance = 0.58;
            controls.handThrottle = 0.26;
          }
        }

        if (launchTransitionNow) {
          phase = 'driving';
          lastCircuitDist = projectToCircuitLoop(state.x, state.z).dist;
          traveledMeters = 0;
          activeHighlight = null;
          beatElapsedSec = 0;
          beatSpeechSeenBusy = false;
          speechIdleSec = 0.25;
        }

        return {
          active: true,
          phase,
          occupantMode: 'arthur-driver',
          handoverT: 0,
          highlightKey: activeHighlight,
          spokenLine,
          hornPulse,
          hud: {
            phase,
            chapterTitle: activeChapterTitle,
            speakerLine: resolveHudSpeakerLine(spokenLine !== null),
            controlHint: formatHint(activeBeatId, activeControlHint),
            progressPct: 0,
          },
          justCompleted: false,
        };
      }

      if (phase === 'driving') {
        // Keep Lizzie running smoothly if anything nudges her
        state.ignitionOn = true;
        if (!state.engineRunning) {
          state.engineRunning = true;
          state.rpm = 650;
        }

        beatElapsedSec += wallDt;
        if (speechStatus.busy) {
          beatSpeechSeenBusy = true;
          speechIdleSec = 0;
        } else {
          speechIdleSec += wallDt;
        }

        const proj = projectToCircuitLoop(state.x, state.z);
        let deltaDist = proj.dist - lastCircuitDist;
        if (deltaDist < -TOTAL_CIRCUIT_LEN * 0.5) deltaDist += TOTAL_CIRCUIT_LEN;
        if (deltaDist > TOTAL_CIRCUIT_LEN * 0.5) deltaDist -= TOTAL_CIRCUIT_LEN;
        if (deltaDist > 0 && deltaDist < 45) {
          traveledMeters += deltaDist;
        }
        lastCircuitDist = proj.dist;

        let nextLapBeat: TourLapBeat | null = null;
        for (let i = 0; i < TOUR_LAP_BEATS.length; i++) {
          if (!spokenBeatIds.has(TOUR_LAP_BEATS[i].id)) {
            nextLapBeat = TOUR_LAP_BEATS[i];
            break;
          }
        }

        const anyLapBeatSpoken = TOUR_LAP_BEATS.some((b) => spokenBeatIds.has(b.id));
        const fallbackReadSec = Math.max(4.5, activeLine.length / SPEECH_FALLBACK_CPS);
        const readyForNextSpeech = !speechStatus.busy && (
          beatSpeechSeenBusy
            ? speechIdleSec >= 0.25
            : !anyLapBeatSpoken
              ? true
              : beatElapsedSec >= fallbackReadSec
        );

        // Trigger distance-paced local gossip & landmark commentary strictly after previous line finishes
        if (nextLapBeat && traveledMeters >= beatDueM(nextLapBeat) && readyForNextSpeech) {
          spokenBeatIds.add(nextLapBeat.id);
          activeBeatId = nextLapBeat.id;
          activeChapterTitle = nextLapBeat.chapterTitle;
          activeLine = nextLapBeat.line;
          activeControlHint = nextLapBeat.controlHint;
          activeHighlight = nextLapBeat.highlightKey;
          spokenLine = { text: nextLapBeat.line, speaker: 'Mechanic' };
          beatElapsedSec = 0;
          beatSpeechSeenBusy = false;
          speechIdleSec = 0;
          nextLapBeat = null;
          for (let i = 0; i < TOUR_LAP_BEATS.length; i++) {
            if (!spokenBeatIds.has(TOUR_LAP_BEATS[i].id)) {
              nextLapBeat = TOUR_LAP_BEATS[i];
              break;
            }
          }
        }

        const distRemaining = TOTAL_CIRCUIT_LEN - traveledMeters;

        // Traffic: pull out round slow drays and parked vehicles, or follow and stop behind them
        const trafficPlan = planTourTraffic(proj.dist, proj.laneOffset, trafficObstacles, state.speedMps);
        const island = laneKeepOut(proj.dist, 1.55, TOUR_ISLAND_SIGHT_M);
        const laneRate = trafficPlan.targetLane > tourLane || island ? 1.8 : 0.9; // out briskly, back gently
        const laneStep = laneRate * Math.max(0, dt);
        tourLane += THREE.MathUtils.clamp(trafficPlan.targetLane - tourLane, -laneStep, laneStep);

        // Pure-pursuit lookahead steering along the rounded 6-corner Oamaru circuit
        // C-065: looking far ahead cuts the corner by up to 4 m, straight at an island behind it; there he keeps close to the line.
        const lookahead = island ? TOUR_ISLAND_LOOKAHEAD_M : THREE.MathUtils.clamp(9.5 + state.speedMps * 0.85, 9.5, 19.0);
        const targetSample = sampleCircuitLoop(proj.dist + lookahead, tourLane);
        const farSample = sampleCircuitLoop(proj.dist + lookahead + 16, tourLane);

        const desiredYaw = Math.atan2(targetSample.x - state.x, targetSample.z - state.z);
        const yawErr = wrapCircuitAngle(desiredYaw - state.yaw);
        // Physics steer: positive steer turns right (-yaw in Three.js), negative turns left (+yaw)
        controls.steer = THREE.MathUtils.clamp(-yawErr * 1.85, -1, 1);

        // Corner sharpness lookahead for smooth corner braking
        const turnDelta = Math.abs(wrapCircuitAngle(farSample.yaw - targetSample.yaw));
        const isSteepClimb = state.slopePercent > 4.2 || (traveledMeters > 255 && traveledMeters < 470);
        let targetSpeedMps = turnDelta > 0.35 ? 4.8 : isSteepClimb ? 6.6 : 8.6;

        if (distRemaining < 38) {
          brakingForFinish = true;
          targetSpeedMps = Math.max(0, (distRemaining / 38) * 6.5);
        }
        if (island) targetSpeedMps = Math.min(targetSpeedMps, Math.max(1.5, islandSpeedCap(proj.laneOffset, island.lo, island)));
        const trafficLimited = trafficPlan.speedCapMps < targetSpeedMps;
        if (trafficLimited) targetSpeedMps = trafficPlan.speedCapMps;

        // Authentic Model T pedal & lever actuation (works smoothly in both WASD and 3-Pedal modes)
        controls.reverseInput = false;
        controls.reversePedal = false;
        controls.sparkAdvance = isSteepClimb ? 0.58 : 0.72;

        if (brakingForFinish && distRemaining <= 4.5) {
          controls.throttleInput = 0;
          controls.handThrottle = 0.14;
          controls.brakeInput = 1.0;
          controls.brakePedal = true;
          controls.lowPedal = false;
          controls.handbrakePos = 0.85;
        } else if (trafficLimited && targetSpeedMps < 0.5) {
          // Something stopped across the lane ahead: wait behind it on the foot brake
          controls.throttleInput = 0;
          controls.handThrottle = 0.14;
          controls.brakeInput = 1.0;
          controls.brakePedal = true;
          controls.lowPedal = false;
          controls.handbrakePos = 0.0;
        } else if (state.speedMps < targetSpeedMps - 0.35) {
          const accelNeed = THREE.MathUtils.clamp((targetSpeedMps - state.speedMps) / 4.2, 0.35, 1.0);
          controls.throttleInput = accelNeed;
          controls.handThrottle = THREE.MathUtils.clamp(0.32 + accelNeed * 0.48, 0.3, 0.82);
          controls.brakeInput = 0;
          controls.brakePedal = false;
          controls.handbrakePos = 0.0;
          // Use Low gear when pulling away or climbing Cape Wanbrow so the radiator stays cool!
          controls.lowPedal = state.speedMps < 4.4 || isSteepClimb;
        } else if (state.speedMps > targetSpeedMps + (trafficLimited ? 0.3 : 0.9)) {
          controls.throttleInput = 0;
          controls.handThrottle = 0.18;
          const brakeAmt = THREE.MathUtils.clamp(
            (state.speedMps - targetSpeedMps) / (trafficLimited ? 2.0 : 4.0),
            0.2,
            trafficLimited ? 1.0 : 0.85
          );
          controls.brakeInput = brakeAmt;
          controls.brakePedal = brakeAmt > 0.3;
          controls.lowPedal = false;
          controls.handbrakePos = 0.0;
        } else {
          controls.throttleInput = 0.32;
          controls.handThrottle = 0.38;
          controls.brakeInput = 0;
          controls.brakePedal = false;
          controls.lowPedal = isSteepClimb;
          controls.handbrakePos = 0.0;
        }

        // Arrived back at the Harbour Street arrival line & stopped (after final lap line finishes)!
        if (!nextLapBeat && readyForNextSpeech && distRemaining <= 5.0 && state.speedMps < 0.7) {
          phase = 'handover';
          handoverClock = 0;
          beatElapsedSec = 0;
          beatSpeechSeenBusy = false;
          speechIdleSec = 0;
          state.vx = 0;
          state.vz = 0;
          state.speedMps = 0;
          state.speedMph = 0;
          state.forwardSpeedMps = 0;
          state.yawRate = 0;
          controls.steer = 0;
          controls.throttleInput = 0;
          controls.brakeInput = 1;
          controls.brakePedal = true;
          controls.lowPedal = false;
          controls.handbrakePos = 1.0;
          activeChapterTitle = 'Arrival Line · Taking the Wheel';
          activeLine =
            "Right back on the arrival line—not a scratch on her! I'll hop out onto the kerb and let you climb round into the driver's seat. Explore town or hit Race when you're ready!";
          activeControlHint = 'Swapping into the driver seat...';
          activeHighlight = null;
          spokenLine = { text: activeLine, speaker: 'Mechanic' };
        }

        const pct = Math.min(99, Math.max(1, Math.round((traveledMeters / TOTAL_CIRCUIT_LEN) * 100)));
        return {
          active: true,
          phase,
          occupantMode: 'arthur-driver',
          handoverT: 0,
          highlightKey: activeHighlight,
          spokenLine,
          hornPulse,
          hud: {
            phase,
            chapterTitle: activeChapterTitle,
            speakerLine: resolveHudSpeakerLine(spokenLine !== null),
            controlHint: formatHint(activeBeatId, activeControlHint),
            progressPct: pct,
          },
          justCompleted: false,
        };
      }

      // phase === 'handover': Arthur steps out to kerb, player walks round into the driver seat
      handoverClock += wallDt;
      if (speechStatus.busy) {
        beatSpeechSeenBusy = true;
        speechIdleSec = 0;
      } else {
        speechIdleSec += wallDt;
      }
      const t = Math.min(1, handoverClock / SEAT_SWAP_SEC);
      controls.steer = 0;
      controls.throttleInput = 0;
      controls.brakeInput = 1;
      controls.brakePedal = true;
      controls.lowPedal = false;
      controls.reversePedal = false;
      controls.handbrakePos = 1.0;

      const handoverReadSec = Math.max(SEAT_SWAP_SEC, activeLine.length / SPEECH_FALLBACK_CPS);
      const handoverSpeechDone = beatSpeechSeenBusy
        ? !speechStatus.busy && speechIdleSec >= 0.2
        : speechStatus.canSpeak
          ? !speechStatus.busy && handoverClock >= handoverReadSec
          : handoverClock >= handoverReadSec;

      if (t >= 1 && handoverSpeechDone) {
        phase = 'complete';
        controls.brakeInput = 0;
        controls.brakePedal = false;
        controls.handbrakePos = 0.5; // Upright Neutral ready for the player to drive
        controls.handThrottle = 0.18;
        controls.sparkAdvance = 0.45;
        return {
          active: false,
          phase: 'complete',
          occupantMode: 'player-driver',
          handoverT: 1,
          highlightKey: null,
          spokenLine: null,
          hornPulse: false,
          hud: null,
          justCompleted: true,
        };
      }

      return {
        active: true,
        phase: 'handover',
        occupantMode: 'handover',
        handoverT: t,
        highlightKey: null,
        spokenLine: null,
        hornPulse: false,
        hud: {
          phase: 'handover',
          chapterTitle: activeChapterTitle || 'Taking the Wheel',
          speakerLine: resolveHudSpeakerLine(false),
          controlHint: 'Climbing into the right-hand driver seat...',
          progressPct: 100,
        },
        justCompleted: false,
      };
    },
  };
}
