import * as THREE from 'three';
import {
  TOTAL_CIRCUIT_LEN,
  projectToCircuitLoop,
  sampleCircuitLoop,
  wrapCircuitAngle,
} from './circuitPath';
import { getTourSpeechBridgeStatus } from './audio';
import { ModelTInstrumentKey } from './modelTGeometry';
import { ArthurTourHudState, ArthurTourPhase, VehicleControls, VehicleState } from './types';

// ---------------------------------------------------------------------------
// 1. Persistent Browser Memory for the Nocturnal Kiwi Grudge
// ---------------------------------------------------------------------------

const KIWI_GRUDGE_STORAGE_KEY = 'oamaru_1914_kiwi_grudge_v1';

export interface PersistedKiwiGrudge {
  active: boolean;
  stuckLances: number;
}

export function loadPersistedKiwiGrudge(): PersistedKiwiGrudge {
  if (typeof window === 'undefined') return { active: false, stuckLances: 0 };
  try {
    const raw = window.localStorage.getItem(KIWI_GRUDGE_STORAGE_KEY);
    if (!raw) return { active: false, stuckLances: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistedKiwiGrudge>;
    return {
      active: Boolean(parsed.active),
      stuckLances: Math.max(0, Math.min(3, Math.floor(Number(parsed.stuckLances) || 0))),
    };
  } catch {
    return { active: false, stuckLances: 0 };
  }
}

export function savePersistedKiwiGrudge(active: boolean, stuckLances: number): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedKiwiGrudge = {
      active,
      stuckLances: Math.max(0, Math.min(3, Math.floor(stuckLances))),
    };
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
    chapterTitle: 'Harbour Street · Meet Mechanic Arthur',
    line: "G'day! I'm Arthur 'Spanner' O'Malley—make yourself comfy in the passenger seat! First, let's switch the brass ignition coil box ON.",
    controlHint: 'Hold right-mouse drag (or drag screen on touch) anytime to look around · B look back · Z centre',
    highlightKey: 'ignition',
  },
  {
    id: 'intro-spark',
    startSec: 3.1,
    minDemoSec: 2.2,
    chapterTitle: 'Harbour Street · Spark & Throttle Levers',
    line: "Left brass lever retards the Spark before cranking so she won't kick your thumb off; right lever sets the Hand Throttle.",
    controlHint: 'Q / E adjusts Spark · Hand Throttle sets idle & cruise',
    highlightKey: 'sparkThrottle',
  },
  {
    id: 'intro-crank',
    startSec: 6.1,
    minDemoSec: 2.2,
    chapterTitle: 'Harbour Street · Hand-Cranking Lizzie',
    line: 'A brisk pull on the front hand-crank fires all four trembler coils—listen to Henry Ford’s twenty-horsepower purr!',
    controlHint: 'C cranks engine · I toggles ignition',
    highlightKey: 'crank',
  },
  {
    id: 'intro-pedals',
    startSec: 8.8,
    minDemoSec: 2.8,
    chapterTitle: 'Harbour Street · Planetary Pedals & Gears',
    line: 'No stick shift here! Left pedal is Low gear, middle is Reverse, right is the Brake, and the outer lever locks High gear or Park.',
    controlHint: 'Simple or Authentic 1914 (Shift Low · X Rev · S Brake · Space Lever)',
    highlightKey: 'pedals',
  },
  {
    id: 'intro-launch',
    startSec: 11.4,
    minDemoSec: 2.2,
    chapterTitle: 'Harbour Street · Pulling Away in Low',
    line: "Handbrake forward, press Low pedal to roll off smoothly—righto, let's take a full lap of Oamaru so I can point out the sights and local gossip!",
    controlHint: 'Right-mouse drag (or touch drag) looks around · B glance back · Z centre',
    highlightKey: 'handbrake',
  },
];

const SPEECH_FALLBACK_CPS = 14.65;

interface TourLapBeat {
  id: string;
  atDistMeters: number;
  chapterTitle: string;
  line: string;
  controlHint: string;
  highlightKey: ModelTInstrumentKey | null;
}

const TOUR_LAP_BEATS: readonly TourLapBeat[] = [
  {
    id: 'lap-harbour',
    atDistMeters: 0,
    chapterTitle: 'Harbour Street · Whitestone Precinct',
    line: "Welcome to Harbour Street—carved out of creamy Oamaru Whitestone! Mind the patrons wobbling out of the Criterion Hotel; their balance is worse than a worn kingpin.",
    controlHint: 'Look left & right with right-mouse drag or touch drag (B glance back)',
    highlightKey: null,
  },
  {
    id: 'lap-bagpiper',
    atDistMeters: 35,
    chapterTitle: 'Harbour Street · Angus the Bagpiper',
    line: "Hear Angus MacLeod tuning those Highland pipes? Between you and me, the locals wouldn't mind a bit if you clipped the bagpiper—most of Harbour Street's been praying for five minutes of quiet!",
    controlHint: 'Watch the kerb ahead by dragging with the right mouse button',
    highlightKey: null,
  },
  {
    id: 'lap-wharf',
    atDistMeters: 120,
    chapterTitle: 'Quay Esplanade · Sumpter Wharf',
    line: "Easing into High gear along Quay Esplanade! That's Sumpter Wharf to the east—old Captain Pike spins yarns by the sheds, and those wharf geese think they own the cobbles.",
    controlHint: 'High gear cruises smoothly on flat macadam',
    highlightKey: 'gauges',
  },
  {
    id: 'lap-wanbrow',
    atDistMeters: 220,
    chapterTitle: 'Cape Wanbrow · Shifting Down to Low Gear',
    line: "Steep climb up Cape Wanbrow ahead! Watch me drop back into Low gear so the thermosyphon radiator stays cool—lug her uphill in High and she'll boil like a billy tea!",
    controlHint: 'Authentic 1914 tip: hold Shift (Low) on steep climbs',
    highlightKey: 'pedals',
  },
  {
    id: 'lap-sheep',
    atDistMeters: 315,
    chapterTitle: 'Cape Wanbrow · Baa-bara & Farm Collies',
    line: "Spot the paddocks? That's where Baa-bara our prize Merino ewe grazes—she's the only passenger daft enough to ride shotgun on Race Day! And mind those collies, they love chasing tyres.",
    controlHint: 'Press P near waving locals when driving solo',
    highlightKey: null,
  },
  {
    id: 'lap-kiwi-warning',
    atDistMeters: 405,
    chapterTitle: 'Cape Wanbrow Ridge · Strict Warning: Nocturnal Kiwis!',
    line: "Now listen close—if you explore Oamaru after dark, never try to run over a Kiwi! They only pop up at night. You'll miss the nimble blighter anyway, then every local nearby will chase you down, remember your car, fire warning shots, and lob Māori lances into your bodywork!",
    controlHint: 'Kiwis appear only at night in Pre-Race mode',
    highlightKey: null,
  },
  {
    id: 'lap-ridge',
    atDistMeters: 520,
    chapterTitle: 'Summit Ridge · Harbour Panorama',
    line: "Back into High gear across the ridge—splendid view over the South Pacific and Whitestone spires! Advance the Spark slightly at cruising revs to keep her pulling crisp.",
    controlHint: 'Drag with right mouse button (or touch drag) to glance up at rooftops or down at gauges',
    highlightKey: 'sparkThrottle',
  },
  {
    id: 'lap-severn',
    atDistMeters: 620,
    chapterTitle: 'Severn Street · N.Z.R. Overbridge & Crossing',
    line: "Coasting down Severn Street past the N.Z.R. Railway Overbridge. Keep an ear out for the NZR steam locomotive whistle at the crossing, and feather the right brake pedal gently on wet stones.",
    controlHint: 'S brakes smoothly without locking the rear wheels',
    highlightKey: 'pedals',
  },
  {
    id: 'lap-thames',
    atDistMeters: 935,
    chapterTitle: 'Thames Street · Town Hall & Opera House & Constable Finch',
    line: "Grand Whitestone hall on your side is the Oamaru Town Hall and Opera House where Mrs. Kensington waits—and ahead stands Constable Finch's speed trap. If the town ever holds a Kiwi grudge against you, pull up to a dead stop beside Finch to clear your name!",
    controlHint: 'Stopping beside Constable Finch clears any Kiwi grudge',
    highlightKey: null,
  },
  {
    id: 'lap-finish-approach',
    atDistMeters: 1085,
    chapterTitle: 'Harbour Street · Returning to the Arrival Line',
    line: "Rounding the Chief Post Office back onto Harbour Street! Ease off the throttle, tap the brake, and pull the handbrake back to Park right under the arrival banner.",
    controlHint: 'Almost back at the Start / Finish line',
    highlightKey: 'handbrake',
  },
];

const TOUR_START_DIST = 46.0; // Harbour St Start / Finish banner (x = -58, z = 0)

const TOUCH_CONTROL_HINT_MAP: Record<string, string> = {
  'intro-welcome': 'Drag to look around',
  'intro-spark': 'Open Controls for Spark & Throttle sliders',
  'intro-crank': 'Tap Crank or Ignition when engine is off',
  'intro-pedals': 'Touch Controls: Left/Right Steer · Drive/Low · Rev · Brake',
  'intro-launch': 'Drag to look around anytime during the tour',
  'lap-harbour': 'Drag to look left & right along Harbour Street',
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
    touchActive?: boolean
  ) => ArthurTourStepResult;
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

  const HANDOVER_DURATION_SEC = 3.2;
  const TOUR_LANE_OFFSET = -1.6; // Left-hand (NZ) driving lane inside the circuit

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
              : saved.spokenBeatIds.length === 0 && traveledMeters >= b.atDistMeters;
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

    step: (dt, wallDt, state, controls, touchActive = false) => {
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
        if (nextLapBeat && traveledMeters >= nextLapBeat.atDistMeters && readyForNextSpeech) {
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

        // Pure-pursuit lookahead steering along the rounded 6-corner Oamaru circuit
        const lookahead = THREE.MathUtils.clamp(9.5 + state.speedMps * 0.85, 9.5, 19.0);
        const targetSample = sampleCircuitLoop(proj.dist + lookahead, TOUR_LANE_OFFSET);
        const farSample = sampleCircuitLoop(proj.dist + lookahead + 16, TOUR_LANE_OFFSET);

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
        } else if (state.speedMps < targetSpeedMps - 0.35) {
          const accelNeed = THREE.MathUtils.clamp((targetSpeedMps - state.speedMps) / 4.2, 0.35, 1.0);
          controls.throttleInput = accelNeed;
          controls.handThrottle = THREE.MathUtils.clamp(0.32 + accelNeed * 0.48, 0.3, 0.82);
          controls.brakeInput = 0;
          controls.brakePedal = false;
          controls.handbrakePos = 0.0;
          // Use Low gear when pulling away or climbing Cape Wanbrow so the radiator stays cool!
          controls.lowPedal = state.speedMps < 4.4 || isSteepClimb;
        } else if (state.speedMps > targetSpeedMps + 0.9) {
          controls.throttleInput = 0;
          controls.handThrottle = 0.18;
          const brakeAmt = THREE.MathUtils.clamp((state.speedMps - targetSpeedMps) / 4.0, 0.2, 0.85);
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
          activeChapterTitle = 'Harbour Street Arrival · Taking the Wheel';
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
      const t = Math.min(1, handoverClock / HANDOVER_DURATION_SEC);
      controls.steer = 0;
      controls.throttleInput = 0;
      controls.brakeInput = 1;
      controls.brakePedal = true;
      controls.lowPedal = false;
      controls.reversePedal = false;
      controls.handbrakePos = 1.0;

      const handoverReadSec = Math.max(HANDOVER_DURATION_SEC, activeLine.length / SPEECH_FALLBACK_CPS);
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
