import { stopBefore } from './historicalBuildings';
import { behindKerb } from './thamesStreet';
import * as THREE from 'three';
import { createCharacterPool } from './characterModels';
import { ModelTInstrumentKey } from './modelTGeometry';
import { getRenderedGroundHeight, placeOnNearestFootpath } from './terrain';
import { ControlMode, TrialMode, VehicleState } from './types';
import { variedLine } from './linePools';
import { keepFigureOutsideCar } from './carFootprint';
import { spotIsFree } from './propColliders';
import { adoptSkinnedFigure, type FigurePlacement, type SkinnedFigure } from './skinnedFigure';
import { MODEL_T_SEATS, seatFigure, type VehicleSeat } from './carSeats';
import { buildTelescope, type Telescope } from './telescope';
import { RIM, buildTobaccoPipe } from './tobaccoPipe';
import type { RiderTiers } from './render/riderTiers';
import { createPlacard } from './pickupMarker';
import type { ModelId } from './assetModels';
import type { CharacterId, CompanyId } from './roster';

export type PassengerId = 'mechanic' | 'sheep' | 'lady' | 'schoolboy' | 'captain';

export interface PassengerSpec {
  id: PassengerId;
  name: string;
  shortName: string;
  roleLabel: string;
  badgeSubtitle: string;
  mapInitial: string;
  voiceRole: string;
  pickupX: number;
  pickupZ: number;
  pickupYaw: number;
  pickupLabel: string;
  approachX: number;
  approachZ: number;
  approachYaw: number;
  dropoffX: number;
  dropoffZ: number;
  dropoffLabel: string;
  mapColor: string;
  allowedInRace: boolean;
  raceDeclineLine: string;
  greetingLine: string;
  fullCarLine: string;
  dropoffSuccessLine: string;
  earlyUnloadLine: string;
}

export type SheepBleatMood = 'happy' | 'alarmed' | 'indignant' | 'curious';

export function parseSheepSubtitle(rawLine: string): { subtitle: string; mood: SheepBleatMood } {
  const lower = rawLine.toLowerCase();
  let mood: SheepBleatMood = 'curious';
  if (lower.includes('baaa!') || lower.includes('baaa-') || lower.includes('aiiee') || lower.includes('shear') || lower.includes('drift')) {
    mood = 'alarmed';
  } else if (lower.includes('maaa') || lower.includes('hogging') || lower.includes('regret') || lower.includes('minus one')) {
    mood = 'indignant';
  } else if (lower.includes('lovely') || lower.includes('splendidly') || lower.includes('envy') || lower.includes('clover')) {
    mood = 'happy';
  }

  let clean = rawLine.trim();
  const transMatch = clean.match(/\(Translation:\s*([\s\S]+?)\)\s*$/i);
  if (transMatch) {
    clean = transMatch[1].trim();
  } else {
    clean = clean.replace(/^(?:ba+a*-*(?:aa*h?)?[~!?.]*\s*|ma+a*-*(?:aa*h?)?[~!?.]*\s*)+/i, '').trim();
  }
  return { subtitle: clean || rawLine.trim(), mood };
}

export interface WaitingMapPoint {
  id: CharacterId;
  x: number;
  z: number;
  color: string;
  name: string;
  initial: string;
  roleLabel: string;
  pickupLabel: string;
  isInstructor: boolean;
}

export interface ArthurLessonStep {
  key: ModelTInstrumentKey;
  title: string;
  instruction: string;
  controlHint: string;
  camOffset: [number, number, number];
  lookOffset: [number, number, number];
  fov: number;
  interiorShot: boolean;
}

export const ARTHUR_LESSON_STEPS: ArthurLessonStep[] = [
  {
    key: 'ignition',
    title: '1. Ignition Coil Box & Switch',
    instruction:
      "Flip the brass ignition switch ON first so the four wooden trembler coils hum with magneto current.",
    controlHint: 'Press I or click Start Engine',
    camOffset: [-0.14, 1.24, -0.34],
    lookOffset: [0.14, 0.85, 0.08],
    fov: 44,
    interiorShot: true,
  },
  {
    key: 'sparkThrottle',
    title: '2. Spark Advance & Hand Throttle',
    instruction:
      "Left brass lever sets Spark timing; right lever sets Hand Throttle. Always retard Spark left before cranking!",
    controlHint: 'Q / E for Spark · Throttle slider or W',
    camOffset: [-0.03, 1.28, -0.45],
    lookOffset: [-0.23, 1.04, -0.14],
    fov: 42,
    interiorShot: true,
  },
  {
    key: 'crank',
    title: '3. Front Hand-Crank',
    instruction:
      "Step in front of the brass radiator and give the crank a brisk upward pull. Keep Spark retarded or she'll kick back!",
    controlHint: 'Press C or click Hand-Crank',
    camOffset: [0.78, 0.80, 2.52],
    lookOffset: [0, 0.43, 1.40],
    fov: 44,
    interiorShot: false,
  },
  {
    key: 'pedals',
    title: '4. Three Planetary Floor Pedals',
    instruction:
      "No stick shift here! Left pedal (Shift) holds Low gear, middle (X) reverses, and right (S) brakes the transmission.",
    controlHint: '3-Pedal: Shift (Low) · X (Rev) · S (Brake)',
    camOffset: [-0.12, 1.18, -0.44],
    lookOffset: [-0.23, 0.56, 0.08],
    fov: 45,
    interiorShot: true,
  },
  {
    key: 'handbrake',
    title: '5. Handbrake & High-Clutch Lever',
    instruction:
      "Pull back to Park, upright for Neutral when starting, or forward to lock High gear once rolling.",
    controlHint: 'Space toggles High / Neutral / Park in 3-Pedal',
    camOffset: [-1.08, 1.18, -0.42],
    lookOffset: [-0.43, 0.78, -0.05],
    fov: 44,
    interiorShot: false,
  },
  {
    key: 'gauges',
    title: '6. Speedometer & Magneto Ammeter',
    instruction:
      "Check the Stewart-Warner dial up to 45 mph and watch the ammeter needle charge as engine revs rise.",
    controlHint: 'Keep cool on Cape Wanbrow in Low gear',
    camOffset: [-0.14, 1.07, -0.28],
    lookOffset: [-0.15, 0.87, 0.13],
    fov: 42,
    interiorShot: true,
  },
];

export function getArthurLessonSteps(touchActive = false): ArthurLessonStep[] {
  if (!touchActive) return ARTHUR_LESSON_STEPS;
  return ARTHUR_LESSON_STEPS.map((step) => {
    if (step.key === 'ignition') {
      return { ...step, controlHint: 'Tap Ignition' };
    }
    if (step.key === 'sparkThrottle') {
      return { ...step, controlHint: 'Spark & Throttle sliders in Controls' };
    }
    if (step.key === 'crank') {
      return { ...step, controlHint: 'Tap Crank' };
    }
    if (step.key === 'pedals') {
      return {
        ...step,
        instruction:
          'No stick shift here! Hold Low on the right to drive, Rev to back up, and Brake to stop the transmission.',
        controlHint: 'Authentic 1914: Low · Rev · Brake',
      };
    }
    if (step.key === 'handbrake') {
      return { ...step, controlHint: 'Tap Lever for High / N / Park in Authentic 1914' };
    }
    return step;
  });
}

export interface PassengerHudState {
  onboardId: PassengerId | null;
  onboardName: string | null;
  onboardRole: string | null;
  dropoffLabel: string | null;
  dropoffX: number | null;
  dropoffZ: number | null;
  /** Who the passenger key would take in now, fare or friend; null when it would do something else. */
  nearbyWaitingId: CharacterId | null;
  nearbyWaitingName: string | null;
  nearbyWaitingRole: string | null;
  nearbyWaitingDist: number | null;
  waitingPoints: WaitingMapPoint[];
  /** Friends and dogs in the car, by boarding (roster.ts). The passenger key sets down the last of them when no fare rides. */
  companyAboard: CompanyId[];
  coachTip: string | null;
  coachFocusKey: ModelTInstrumentKey | null;
  noticeText: string | null;
}

/** On the footpath before the Opera House, towards its north end. */
const LADY_FOOTPATH_SPOT = placeOnNearestFootpath(behindKerb('west', 1), stopBefore('oamaru-opera-house').z - 10, 1.1);

export const PASSENGERS: PassengerSpec[] = [
  {
    id: 'mechanic',
    name: "Arthur 'Spanner' O'Malley",
    shortName: 'Mechanic Arthur',
    roleLabel: 'Ford T Driving Instructor',
    badgeSubtitle: 'Ford T Driving Tutor',
    mapInitial: 'A',
    voiceRole: 'Mechanic',
    pickupX: -36,
    pickupZ: -7.5,
    pickupYaw: 0,
    pickupLabel: 'Wharf Road Garage Steps',
    approachX: -45,
    approachZ: -3.0,
    approachYaw: Math.PI / 2,
    dropoffX: 90,
    dropoffZ: -5.5,
    dropoffLabel: 'Sumpter Wharf Sheds',
    mapColor: '#e8b948',
    allowedInRace: false,
    raceDeclineLine:
      "Race day? Leave me by the oil cans, {lad}—only that woollen maniac from Wanbrow is daft enough to ride shotgun in the Race!",
    greetingLine:
      "G'day driver! Hopping in—I'm Arthur. Let me show you how Henry Ford's planetary pedals and levers really sing!",
    fullCarLine:
      "Oi, one fare at a time, that's the rule of the road! Unload your current passenger first if you want a Ford T lesson!",
    dropoffSuccessLine:
      "Right outside the Wharf Sheds! You've got the knack of Lizzie now—mind that spark lever!",
    earlyUnloadLine:
      "Righto, I'll hop out here! Remember: retard that spark before cranking, or she'll kick your thumb into next Tuesday!",
  },
  {
    id: 'sheep',
    name: 'Baa-bara',
    shortName: 'Baa-bara the Ewe',
    roleLabel: 'Prize Merino Ewe',
    badgeSubtitle: 'Prize Merino Ewe',
    mapInitial: 'B',
    voiceRole: 'Sheep',
    pickupX: 24,
    pickupZ: 109.2,
    pickupYaw: Math.PI,
    pickupLabel: 'Cape Wanbrow Paddock Edge',
    approachX: 31,
    approachZ: 114,
    approachYaw: -Math.PI / 2,
    dropoffX: -2,
    dropoffZ: -6.5,
    dropoffLabel: 'Loan & Mercantile Wool Store',
    mapColor: '#f3ede0',
    allowedInRace: true,
    raceDeclineLine: '',
    greetingLine:
      'Baaa! (Translation: Thank woolly goodness! Kindly drive me down to the Loan & Mercantile—my hooves are killing me.)',
    fullCarLine:
      "Baaa-aa! Hey! My fleece won't fit alongside whoever's hogging the good leather!",
    dropoffSuccessLine:
      "Maaaa! The Wool Store! Wait... why are those gentlemen holding giant shears?! Bye, driver!",
    earlyUnloadLine:
      'Baaa! Lovely ride—four stars for the suspension, minus one for cornering like a sheepdog!',
  },
  {
    id: 'lady',
    name: 'Mrs. Clara Kensington',
    shortName: 'Mrs. Kensington',
    roleLabel: 'Edwardian Tea-Party Lady',
    badgeSubtitle: 'Tea-Party Lady',
    mapInitial: 'K',
    voiceRole: 'Lady',
    pickupX: LADY_FOOTPATH_SPOT.x,
    pickupZ: LADY_FOOTPATH_SPOT.z,
    pickupYaw: Math.PI / 2,
    pickupLabel: 'Oamaru Town Hall & Opera House',
    approachX: behindKerb('west', -2.7),
    approachZ: LADY_FOOTPATH_SPOT.z + 6,
    approachYaw: Math.PI,
    dropoffX: -54,
    dropoffZ: 6.8,
    dropoffLabel: 'Criterion Hotel Parlour',
    mapColor: '#d97b93',
    allowedInRace: false,
    raceDeclineLine:
      "A motor race?! Good heavens, no—my Sunday ostrich plume could never survive Sumpter corner! Take the sheep!",
    greetingLine:
      'Oh, how splendid! Do be a dear and convey me to the Criterion Hotel—and pray mind my sponge cake and floral hat!',
    fullCarLine:
      'Good gracious! One does not stack passengers like wool bales! Unload your companion first!',
    dropoffSuccessLine:
      'Arrived with every lamington intact! You are a credit to North Otago motoring, driver!',
    earlyUnloadLine:
      'Well! I suppose I shall promenade the remainder of the way. Good day to you, chauffeur!',
  },
  {
    id: 'schoolboy',
    name: 'Master Tommy Pritchard',
    shortName: 'Tommy (Schoolboy)',
    roleLabel: 'Truant Schoolboy',
    badgeSubtitle: 'Truant Schoolboy',
    mapInitial: 'T',
    voiceRole: 'Schoolboy',
    pickupX: -144,
    pickupZ: 48,
    pickupYaw: Math.PI / 2,
    pickupLabel: 'Severn Street, behind the Courthouse',
    approachX: -149.5,
    approachZ: 40,
    approachYaw: 0,
    dropoffX: 92,
    dropoffZ: 5.5,
    dropoffLabel: 'Sumpter Wharf Steamers',
    mapColor: '#69c292',
    allowedInRace: false,
    raceDeclineLine:
      "Cor, wish I could ride in the Race—but Headmaster's watching Thames Street with a cane! Take Baa-bara instead!",
    greetingLine:
      "Crikey, thanks {mister}! Step on it before the Latin master catches me—take me down to the harbour steamers!",
    fullCarLine:
      "Aw, you've got somebody already! Kick 'em out so I can ride!",
    dropoffSuccessLine:
      "Wicked ride, {mister}! Look at the size of that steamer funnel! Don't tell my mum you saw me!",
    earlyUnloadLine:
      'Cheers for the lift! Bet you ten marbles Constable Finch is still looking for us!',
  },
  {
    id: 'captain',
    name: "Capt. 'Barnacle' Pike",
    shortName: 'Captain Pike',
    roleLabel: 'Retired Harbour Master',
    badgeSubtitle: 'Harbour Master',
    mapInitial: 'C',
    voiceRole: 'Captain',
    pickupX: 84,
    pickupZ: 8,
    pickupYaw: -Math.PI / 2,
    pickupLabel: 'Sumpter Wharf Quay',
    approachX: 76,
    approachZ: 3.2,
    approachYaw: Math.PI / 2,
    dropoffX: -6,
    dropoffZ: 117.5,
    dropoffLabel: 'Cape Wanbrow Signal Ridge',
    mapColor: '#6aa9d9',
    allowedInRace: false,
    raceDeclineLine:
      "A landlubber speed trial? Nay {lad}, a skipper only races tides and squalls—sign on that Merino ewe as first mate!",
    greetingLine:
      'Ahoy, helmsman! Come about and set course for Cape Wanbrow Ridge—time to inspect the Pacific swell!',
    fullCarLine:
      "Belay that! Only one berth on this land-schooner's bridge—put your passenger ashore first!",
    dropoffSuccessLine:
      'Drop anchor! Grand view of the bay, Mr. Mate—this black tin frigate handles better than a steam tug!',
    earlyUnloadLine:
      'Fair winds and dry macadam to ye, helmsman! Keep a weather eye for harbour potholes!',
  },
];

export function getPassengerById(id: PassengerId): PassengerSpec {
  return PASSENGERS.find((p) => p.id === id) ?? PASSENGERS[0];
}

export function getMechanicLiveTipWithFocus(
  state: VehicleState,
  controlMode: ControlMode,
  lastImpactAtAgeSec: number,
  touchActive = false
): { text: string; focusKey: ModelTInstrumentKey | null } {
  if (!state.ignitionOn) {
    return {
      text: touchActive
        ? 'Step 1: Tap Ignition, slide Spark left in Controls, then tap Crank!'
        : "Step 1: Flip Ignition ON (press I), retard the Spark lever left (Q), then pull the Hand-Crank (C)!",
      focusKey: 'ignition',
    };
  }
  if (state.crankKickbackWarning) {
    return {
      text: touchActive
        ? "Ouch—kickback! Slide Spark left below 65% in Controls before tapping Crank, or she'll snap your wrist!"
        : "Ouch—kickback! Always retard Spark (Q) below 65% before cranking, or she'll snap your wrist!",
      focusKey: 'sparkThrottle',
    };
  }
  if (!state.engineRunning) {
    return {
      text:
        state.crankingProgress > 0
          ? 'Turn that crank briskly—wait for the 4 cylinders to catch!'
          : touchActive
            ? "Ignition's buzzing! Tap Crank to fire up the 2.9L flathead!"
            : "Ignition's buzzing! Pull the Hand-Crank (C) to fire up the 2.9L flathead!",
      focusKey: 'crank',
    };
  }
  if (state.isOverheating || state.engineTempC > 96) {
    return {
      text: touchActive
        ? "Radiator's steaming! No water pump in a '14 Lizzie—ease Throttle in Controls or hold Low to cool her down!"
        : "Radiator's steaming! No water pump in a '14 Lizzie—ease the throttle or press Shift for Low gear to cool her down!",
      focusKey: 'gauges',
    };
  }
  if (state.knocking) {
    return {
      text: touchActive
        ? "Hear that metallic ping? That's spark knock—slide Spark left slightly in Controls under heavy load!"
        : "Hear that metallic ping? That's spark knock—slide Spark Advance back slightly (Q) under heavy load!",
      focusKey: 'sparkThrottle',
    };
  }
  if (state.gear === 'HIGH' && state.slopePercent > 4.5 && state.speedMph < 13) {
    return {
      text: touchActive
        ? "She's lugging uphill in High! Hold Low for the 2.75:1 planetary reduction—don't stall!"
        : "She's lugging uphill in High! Hold Shift (Low pedal) for the 2.75:1 planetary reduction—don't stall!",
      focusKey: 'pedals',
    };
  }
  if (lastImpactAtAgeSec < 3.0) {
    return {
      text: 'Easy on the hickory spokes! Watch out for potholes and timber crates on the wharf road!',
      focusKey: null,
    };
  }
  if (state.speedMph > 24) {
    return {
      text: 'Steady! Two-wheel rear transmission brakes only—give yourself plenty of distance before corners!',
      focusKey: null,
    };
  }
  if (state.speedMph < 1.2) {
    if (touchActive) {
      return controlMode === 'authentic'
        ? {
            text: 'Authentic 1914: Advance Spark & open Throttle in Controls, tap Lever to High or hold Low!',
            focusKey: 'pedals',
          }
        : {
            text: 'Simple (Touch): Hold Drive to glide off in Low then auto-shift to High; hold Brake to slow or Rev to back up!',
            focusKey: 'pedals',
          };
    }
    return controlMode === 'authentic'
      ? {
          text: 'Authentic 1914: Advance Spark (E), open Throttle slightly, release Handbrake (Space) to High or hold Shift for Low!',
          focusKey: 'pedals',
        }
      : {
          text: 'Simple: Hold W to glide off in Low then auto-shift to High; use S to brake or double-back into Reverse!',
          focusKey: 'pedals',
        };
  }
  if (state.currentSurface === 'cobbles') {
    return {
      text: 'Bluestone cobbles ahead—grip the wooden steering rim lightly and let the transverse leaf springs soak the rattle!',
      focusKey: null,
    };
  }
  if (state.currentSurface === 'mud' || state.currentSurface === 'grass') {
    return {
      text: 'Off the limestone road! Keep steady throttle and gentle steering—sharp turns will spin the rear axle!',
      focusKey: null,
    };
  }
  if (state.sparkAdvance < 0.35 && state.rpm > 1050) {
    return {
      text: touchActive
        ? "Once she's cruising nicely, slide Spark right in Controls for crisper power and cooler exhaust!"
        : "Once she's cruising nicely, advance the Spark lever (E) rightwards for crisper power and cooler exhaust!",
      focusKey: 'sparkThrottle',
    };
  }
  return {
    text: touchActive
      ? 'Purring like a sewing machine! Keep revs smooth, slide Spark right at cruise in Controls, and watch your radiator temp!'
      : 'Purring like a sewing machine! Keep revs smooth, advance Spark (E) at cruise, and watch your radiator temp!',
    focusKey: null,
  };
}

export function getMechanicLiveLesson(
  state: VehicleState,
  controlMode: ControlMode,
  lastImpactAtAgeSec: number,
  touchActive = false
): string {
  return getMechanicLiveTipWithFocus(state, controlMode, lastImpactAtAgeSec, touchActive).text;
}

export type PassengerRideEvent =
  | 'bump'
  | 'speeding'
  | 'horn'
  | 'skid'
  | 'slow_cruise'
  | 'near_piper'
  | 'race_pressure';

/** A passenger's remark on the ride: the pool's line at `cursor`, never the line that passenger said last (linePools.ts). */
export function pickPassengerRideLine(
  id: PassengerId,
  event: PassengerRideEvent,
  cursor: number,
  state: VehicleState,
  controlMode: ControlMode,
  trialMode: TrialMode = 'pre-race',
  touchActive = false
): string {
  return variedLine(`ride:${id}`, (c) => rideLineAt(id, event, c, state, controlMode, trialMode, touchActive), cursor);
}

function rideLineAt(
  id: PassengerId,
  event: PassengerRideEvent,
  cursor: number,
  state: VehicleState,
  controlMode: ControlMode,
  trialMode: TrialMode,
  touchActive: boolean
): string {
  const safeEvt: Exclude<PassengerRideEvent, 'race_pressure'> =
    event === 'race_pressure' ? 'speeding' : event;

  if (id === 'mechanic') {
    if (safeEvt === 'bump') {
      const pool = [
        "Crikey, what a crater! Good thing Henry built these axles out of vanadium steel—watch those potholes!",
        "Easy over those bumps, driver—them transverse leaf springs do honest work, not miracles!",
        "Steady on! Keep a light grip on the rim or a knock like that will rattle your fillings loose!",
        "Mind the chassis! Henry’s planetary bands and frame are tough as boot leather, no need to test ’em all at once!",
        "Whoa! Hits like that knock the wooden trembler coils and my toolbox clean askew!",
        "Steady over those ruts—just transverse leaf springs under us, so spare the wooden spokes!",
      ];
      return pool[cursor % pool.length];
    }
    if (safeEvt === 'skid') {
      const pool = [
        "Whoa! Counter-steer gently and lift off the hand throttle—never stamp the brake mid-skid!",
        "Easy there! Back off the throttle lever under the wheel and let the rear tyres settle!",
        "Gentle hands, driver! Stamping the brake pedal locks the rear hubs and spins the tail right round!",
        "Steady on! Ease off that spark and throttle a touch, and point the nose where you want her to go!",
        "Easy on that right pedal! Our brake band only grips the rear, so she’ll swing her tail!",
        "Lift the hand throttle and steer smooth—no fancy gears here, just calm hands on the rim!",
      ];
      return pool[cursor % pool.length];
    }
    if (safeEvt === 'horn') {
      const pool = [
        "Lovely brass bulb horn! Gives fair warning before we chug past!",
        "Good firm honk! A simple brass reed and rubber bulb—never runs flat like some fancy contraption!",
        "Right clear note on that horn! Keep a hand ready on the bulb whenever you’re coming up blind!",
        "That’s the ticket! One sharp squeeze tells folks Henry’s finest is coming through!",
        "Good squeeze! No electric battery to run flat—just air through brass when you need it!",
        "Fine loud squawk! Hand-powered brass beats any fiddly magneto buzzer for clear warning!",
      ];
      return pool[cursor % pool.length];
    }
    if (safeEvt === 'near_piper') {
      const pool = [
        "Hear old Angus on the pipes? Keep wide of him—his knees move faster than a Model T in Low!",
        "Mind the bagpiper! He’s louder than a dry planetary band, and twice as stubborn about giving way!",
        "Give Angus plenty of elbow room! Even with the hand throttle wide open, I wouldn’t wager on beating those heels!",
        "Easy past the tartan fellow! We’ve got thermosyphon cooling, but I reckon his drones run hotter than our radiator!",
        "Keep wide of Angus! Our trembler coils buzz sweet, but those pipes can curdle brass!",
        "Give the piper plenty of room! Even our Low pedal couldn’t out-stubborn old Angus!",
      ];
      return pool[cursor % pool.length];
    }
    const mechanicLessons = [
      getMechanicLiveLesson(state, controlMode, 99, touchActive),
      "Tip: In 1914 you don't shift a stick—everything's planetary bands! Low pedal, Reverse pedal, Brake pedal, and Handbrake!",
      touchActive
        ? "Tip: Uphill on Cape Wanbrow, High gear heats the thermosyphon fast. Hold Low and let her spin!"
        : "Tip: Uphill on Cape Wanbrow, High gear heats the thermosyphon fast. Hold Low (Shift) and let her spin!",
      touchActive
        ? "Tip: Before parking, cycle Lever back to Park and turn Engine Off in Controls!"
        : "Tip: Before parking, pull the Handbrake all the way back to Neutral/Park and shut off the coil switch (I)!",
      "Tip: If you snap throttle shut from high RPM, unburnt petrol pops in the exhaust—a classic Model T backfire!",
    ];
    return mechanicLessons[cursor % mechanicLessons.length];
  }

  if (id === 'sheep') {
    if (event === 'speeding' && trialMode === 'race') {
      const raceSpeedLines = [
        'BAAA! Ears flapping in the slipstream—we’re faster than a border collie!',
        'Maaa! Full brass throttle, driver—even a galloping horse would not catch our wool!',
        'Baa-aa! Mind the breeze on my Merino curls—this petrol contraption is almost brisk!',
        'Baaa! Splendidly steady down the straight—every ewe at the rail will be green with envy!',
        'Maaa! Twenty horsepower of noisy brass, and still not a patch on a brisk paddock of clover!',
        'Baaa! Let this brass engine roar—I intend to win the finest ribbon at the finish!',
      ];
      return raceSpeedLines[cursor % raceSpeedLines.length];
    }
    const pools: Record<PassengerRideEvent, string[]> = {
      bump: [
        'BAAA-AAAH! My prized Merino curls just bounced out of position!',
        'Maaa! Watch where you aim—I am a pedigree ewe, not a sack of turnips!',
        'Baaa! My woollen dignity did not consent to that jolt!',
        'Maaa! Mind the springs—a pedigree back deserves smoother travel!',
        'Baaa! That knock nearly unpinned my blue rosette—kindly steer clear!',
        'Maaa! A champion fleece deserves soft clover, not rattling floorboards.',
      ],
      speeding: [
        'BAAA! Ears flapping in the slipstream—we’re faster than a border collie!',
        'Baaa! Slow down before this breeze shears my curls right off!',
        'Baaa-aa! My fringe is swept quite back over my ears!',
        'Maaa! This brisk pace is positively ruffling my finest fleece!',
        'Baaa! Quite brisk enough, driver—my best lanolin sheen dislikes a gale.',
        'Maaa! At this dash my hooves are lifting clean off the cushion.',
      ],
      horn: [
        'Baa! Honk away—show everyone who rides in motors now!',
        'Maaa! That brass horn harmonizes splendidly with my baritone bleat!',
        'Baa! A lovely brass note—though my own bleat carries further!',
        'Maaa! Spare my ears—that bulb honks loud enough to wake a paddock!',
        'Baaa! Splendid brass honk—nearly as commanding as my supper bleat.',
        'Maaa! One firm squeeze is quite enough to announce a prize ewe.',
      ],
      skid: [
        'BAAA! Hooves don’t grip tufted leather when you slither round corners like that!',
        'Maaaa-aa! Sideways all over the place—I regret skipping breakfast tussock!',
        'Baaa! Sideways again—I am clinging to this seat with every hoof!',
        'Maaa! Kindly point the radiator forward—I regret leaving the gate unlocked!',
        'Baaa! My woollen curls are leaning further sideways than the steering wheel!',
        'Maaa! Straighten this contraption before my blue rosette slides right off!',
      ],
      near_piper: [
        'BAAA! Look out, it’s Angus! Bagpipes sound eerily like my cousin Nigel in trouble!',
        'Maaa! Run, Scotsman, run! Keep my fleece clear of those tassels!',
        'Baaa! Keep clear of those drones—the tune is frightfully flat!',
        'Maaa! Do ask the piper to try something with fewer wheezes!',
        'Baaa! Poor Angus sounds rather pinched—kindly steer wide of his elbow!',
        'Maaa! Tell the piper a proper Merino fleece never needs squeezing to sing!',
      ],
      slow_cruise: [
        'Baa~ Gently does it. Far nicer than walking up Wanbrow Ridge.',
        'Baa! Is there any clover in the toolbox? No? Only brass spanners?',
        'Maaa~ All the other ewes in the paddock are going to be green with envy.',
        'Baa~ Lovely gentle motion—I could almost settle in for a clover nap.',
        'Baa~ How civilised to glide along without ruffling a single prized curl.',
        'Baa~ At this dignified pace, I might almost be gliding round the show ring.',
      ],
      race_pressure: [
        'BAAA! Jock’s brewery dray sheds oak casks like fleece at shearing! Eyes on the road, driver!',
        'Maaa! Somebody back there wants our ribbon—give her full brass throttle and hold the line!',
        'Baa-aa! Nothing says good sportsmanship like racing with a sheep aboard!',
        'Baaa! Dodge any rolling export cask—no ewe should be bowled over before the finish!',
        'Maaa! Give any stray barrel a wide berth—splinters do nothing for prized wool!',
        'Baaa! I shall not have a rival’s radiator sniffing at my tail—kindly press on!',
      ],
    };
    const pool = pools[event];
    return pool[cursor % pool.length];
  }

  if (id === 'lady') {
    const pools: Record<PassengerRideEvent, string[]> = {
      bump: [
        'Oh heavens above! My floral hat just flew clean off my pins!',
        'Goodness gracious! Kindly steer clear of things—my sponge cake is trembling!',
        'Oh dear me! Do try to cushion those jolts—my hatpin is quite askew!',
        'My word! A gentlewoman’s parasol is not meant to rattle like crockery!',
        'My word, that jolt nearly dislodged my brooch and shook my very teeth!',
        'Pray steer with more care, driver—my best china teapot suffered less in a gale.',
      ],
      speeding: [
        'Mercy me! Such headlong haste! My poor pearls are flying backwards!',
        'Slow down at once, driver! Ladies do not travel at hurricane velocity!',
        'Pray moderate this dash, driver! One cannot keep one’s composure at a gallop!',
        'Good heavens, must we fly along as though late for the last steamer?',
        'Kindly ease the throttle, driver—this haste is scarcely fit for a lady’s nerves.',
        'My lace gloves are gripping this door as though my life depended upon it.',
      ],
      horn: [
        'Oh! Must you blast that brass trumpet so near my ear, {young man}?',
        'Well—at least no one can claim they did not hear us approaching!',
        'Dear me, that brass honk is frightfully loud—scarcely proper drawing-room conduct!',
        'Really, driver, one crisp toot is quite sufficient to announce our arrival!',
        'Goodness, that brazen trumpet made me drop my reticule onto the floor!',
        'Pray spare the rubber bulb, {sir}—one has delicate ears, not brass ones.',
      ],
      skid: [
        'AIIEE! My lamingtons! Straighten this horseless carriage immediately!',
        'Gracious! Are we motored to the Criterion Hotel or spun like a cream separator?!',
        'Heavens above! Keep the rear of this conveyance strictly behind the front!',
        'Mercy me! I did not take a motoring seat to be whirled like a top!',
        'Oh, my stars! This motorcar is waltzing sideways like a dizzy debutante!',
        'Kindly steady the wheel, driver—my smelling salts are sliding past my shoes!',
      ],
      near_piper: [
        'Oh, how cultural—Wait, driver, do NOT aim the radiator at that tartan gentleman!',
        'Goodness, poor Angus looks positively terrified of our headlamps!',
        'Oh, how spirited—though do give the piper generous room with our mudguards!',
        'My word, that tartan gentleman is stepping lively! Pray do not alarm his drones!',
        'Do leave poor Angus ample room—his kilt and our mudguard should never meet!',
        'Mercy, those bagpipes carry! Steer politely past him, if you please.',
      ],
      slow_cruise: [
        'How utterly civilized. Nearly as smooth as a railway parlour car.',
        'How pleasant to ride at a civilised pace—one can scarcely feel the breeze against one’s hat!',
        'Do keep a genteel pace, driver—one never knows which acquaintance might be promenading.',
        'Quite delightful—a calm breeze and not a single drop of tea spilled.',
        'At this dignified pace I might almost embroider a cushion on my lap.',
        'How restful—my brooch stays centred and my shawl remains unruffled.',
      ],
      race_pressure: [
        'Good heavens! Loose oak casks rolling across a public thoroughfare—most unseemly!',
        'Oh mercy! Another loose export cask—do steer wide of those wooden hoops!',
        'Really, driver, must the rival motorcar press so uncomfortably close behind?',
        'Goodness gracious! Rolling brewery casks belong on the dray, not in front of our lamps!',
      ],
    };
    const pool = pools[event];
    return pool[cursor % pool.length];
  }

  if (id === 'schoolboy') {
    const pools: Record<PassengerRideEvent, string[]> = {
      bump: [
        'WOOHOO!! Did you feel the whole frame ring like a gong?! What a wallop!',
        'RIPPING! My Latin textbook just flew out onto the running board—good riddance!',
        'COR! That bounce nearly knocked my cap clean over the windscreen!',
        'BLIMEY! Felt like leaping off a haycart—what a cracker of a knock, {mister}!',
        'CRACKING! My glass marbles are bouncing right across the floorboards!',
        'OH! That jolt rattled my satchel louder than a tin whistle.',
      ],
      speeding: [
        'GO FASTER, MISTER! Give her full hand throttle—let’s make this motor really fly!',
        'CRIKEY, THIS IS BRILLIANT! At this pace we feel just like an aeroplane!',
        'HURRAH! We’re tearing along faster than the downhill express!',
        'STEADY ON—NO, ACTUALLY GO FASTER! My hair’s standing straight on end!',
        'RIPPING! Even faster than tobogganing on a flattened biscuit tin!',
        'OH, BRILLIANT! The wind’s whistling straight past my ears like a loco!',
      ],
      horn: [
        'HONK IT AGAIN!! HAHA! That brass hooter nearly rattled my teeth out!',
        'TOOT TOOT! Best brass horn in all of North Otago!',
        'HONK IT! Give that rubber bulb a proper squeeze—let’s hear the brass roar!',
        'Give that hooter another squeeze! Better than banging a tin drum at playtime!',
        'PARP! That bulb horn sounds grander than the school bell on Friday.',
        'SQUEEZE IT! I’d trade my best pen-nib for a brass hooter like that!',
      ],
      skid: [
        'WHOA!! BROADSIDE SLIDE! Wait till I tell the fifth-form boys on Monday!',
        'WHOA, WHAT A SLIDE! Spin her right round again, {mister}!',
        'COR, BLIMEY! The whole back end swung round like a spinning top!',
        'WHOA! Sideways steering! The chaps at school will never believe me!',
        'CRACKING! The rear wheels nearly beat the brass radiator round!',
        'BLIMEY! I slid clean across this leather bench like butter on toast.',
      ],
      near_piper: [
        'HAHAHA! Look at the bagpiper sprint! Squeeze his pipes with a horn toot!',
        'RACE THE BAGPIPER! Bet his kilt flaps faster than our fan belt!',
        'COR! Give the piper a toot and see how high his tartan jumps!',
        'OH, RIPPING! Bagpipes sound even funnier when he’s sprinting!',
        'WHOA! Angus can sure shift when those brass lamps swing his way!',
        'HEAVENS! I reckon those bagpipes could drown out our chugging engine.',
      ],
      slow_cruise: [
        'Aw, why are we creeping along? Pull the throttle lever right down!',
        'Look out, I hope the Headmaster isn’t spying us from afar! Duck down!',
        'When I grow up, I’m going to buy a black Model T and drive it through the playground!',
        'Aw, we’re crawling slower than my arithmetic lesson—open that throttle lever!',
        'My pocket’s full of marbles—can’t we go a bit brisker, {mister}?',
        'This engine chugs just like a toy steam boat in a bath tub.',
      ],
      race_pressure: [
        'WHOA!! Flying oak casks off Jock’s brewery dray—dodge ’em, {mister}!',
        'LOOK OUT! Another export cask tumbling loose—swerve round it, {mister}!',
        'HOLD HER, MISTER! That rival motor’s trying to catch our tail!',
        'WHOA, DODGE THOSE HOOPS! This is even better than dodging the headmaster!',
      ],
    };
    const pool = pools[event];
    return pool[cursor % pool.length];
  }

  // Captain Pike
  const pools: Record<PassengerRideEvent, string[]> = {
    bump: [
      'Belay! Heavy chop off the port bow—steer clear of them hidden reefs!',
      'By Neptune’s beard! That knock felt like crossing the Oamaru breakwater in a gale!',
      'Whoa there! A sharp swell under the keel—mind your ballast!',
      'Steady as she goes! That knock rattled every bolt in the rigging!',
      'Avast! That jolt bounced my brass compass straight off my knee!',
      'Steady her, {lad}—mind that rough chop before we spring a timber!',
    ],
    speeding: [
      'Full steam ahead, helmsman! She’s making brisk headway through this breeze!',
      'Steady the helm! Ease the throttle before this iron craft takes flight into the clouds!',
      'Ease her back a touch, helmsman—we’re carrying more sail than she likes!',
      'Blimey, she’s boiling along like a coaster running before a southerly!',
      'Mind the throttle, helmsman! Even a steam packet eases off in narrow waters!',
      'Aye, she’s got a fair bone in her teeth now—keep a firm hand on the helm!',
    ],
    horn: [
      'Sound the foghorn! Clear the channel for the SS Model T!',
      'Aye, give ’em two short blasts—starboard passing signal!',
      'Give ’em a hearty blast—let every craft know we’re holding our course!',
      'Aye, ring out the brass! Fine carrying tone for thick harbour weather!',
      'Blow that brass reed, {lad}—clearer than any whistle on a calm watch!',
      'That hooter’s got proper lung to it—sounds like a tug warning off a shoal!',
    ],
    skid: [
      'Hard a-starboard! She’s broaching to in a beam sea—bring her head up!',
      'Whoa there! Drops the stern like a barque rounding Cape Saunders!',
      'Easy with the helm! Her stern’s slewing wide like a barge in a cross-tide!',
      'Steady the wheel, {lad}—keep her bow pointed squarely into the breeze!',
      'Belay that yawing! My sea-cap nearly went over the leeward rail!',
      'Catch the helm, {lad}—her stern’s swinging wider than an anchor chain!',
    ],
    near_piper: [
      'Avast! Highland piper off the bow! Give him plenty of sea room, helmsman!',
      'Ha! That Scotsman tacks faster than a harbour pilot cutter!',
      'Port your helm! Give the tartan lad clear water to bring his pipes about!',
      'Aye, them drones carry farther than a harbour fog-bell—steer wide of him!',
      'Steady! Keep our bow clear of Angus before he fouls our rigging!',
      'Aye, those pipes howl louder than a gale in the shrouds—give him room!',
    ],
    slow_cruise: [
      'Smooth sailing, {lad}. Fair winds and a calm fairway ahead.',
      'Aye, Mr. Ford’s engine beats shoveling Westport coal into a donkey boiler!',
      'Keep her steady on course—I can smell the Pacific brine from here.',
      'Grand cruising trim, {lad}—the boiler’s humming quiet as a calm tide.',
      'Fine steady pace, {lad}—a skipper likes a quiet watch and an even keel.',
      'Easy on the boiler, helmsman—no hurry when the breeze sits soft.',
    ],
    race_pressure: [
      'Hard a-port! Loose oak casks rolling across the deck from that brewery dray!',
      'Hard over! Mind them loose export casks rolling across our bow!',
      'Full steam! That rival craft’s closing on our leeward quarter!',
      'Steady the helm, {lad}—weave clean past the brewery dray’s runaway casks!',
    ],
  };
  const pool = pools[event];
  return pool[cursor % pool.length];
}

interface BuiltCharacterRig {
  group: THREE.Group;
  headPivot: THREE.Object3D;
  armPivots: THREE.Object3D[];
  legPivots: THREE.Object3D[];
  propPivot?: THREE.Object3D;
  /** P-12 organic route: the skinned GLB that replaces the primitive once loaded (pivots still drive it). */
  skinned?: { figure: SkinnedFigure | null };
  telescope?: Telescope;
  tobaccoPipe?: THREE.Mesh;
}

/**
 * Passengers drawn from a generated, skinned GLB (P-12 organic route), with the spec's `organic.height` (metres), which
 * seats them (carSeats.ts). Seated arms are the GLB's clips, chosen in update(); the primitive rig's arm pivots only
 * drive the fallback when the GLB is missing. `waves`: hailing the car is a clip of the model too ('wave'). `telescope` lies in
 * the right hand and `pipe`, a tobacco pipe, in the left; the model keeps the hands closed round them.
 */
const SKINNED_PASSENGERS: Partial<Record<PassengerId, { id: ModelId; heightM: number; waves?: true; telescope?: true; pipe?: true }>> = {
  mechanic: { id: 'driver-arthur-1914', heightM: 1.74, waves: true },
  lady: { id: 'passenger-lady-1914', heightM: 1.65 },
  schoolboy: { id: 'passenger-schoolboy-1914', heightM: 1.48 },
  captain: { id: 'passenger-captain-1914', heightM: 1.76, telescope: true, pipe: true },
};
/**
 * What Captain Pike does with his hands, second by second of every `everySec`: along the horizon with the telescope, then a draw on his pipe, one after
 * the other and never both. Above `restMph` the car shakes too much for either. For `greetsSec` after he has boarded he talks, and nothing is at his lips.
 */
const WATCH = { everySec: 25, look: [0, 9], smoke: [13, 18.5], restMph: 22, greetsSec: 12 } as const;
const within = ([from, to]: readonly [number, number], sec: number) => sec >= from && sec < to;
/** Baa-bara rides standing, her hooves at the rig's origin; size and place are the seat's (VehicleSeat.sheep). Checked with __oamaruQa.seatBoundsAudit(). */
const sheepOn = (seat: VehicleSeat): FigurePlacement => ({ offset: new THREE.Vector3(), scale: seat.sheep?.scale ?? 1, layer: ['head'] });

export interface PassengerSystemSerializedState {
  onboardId: PassengerId | null;
  arthurTourDriving: boolean;
  cooldowns: Partial<Record<PassengerId, number>>;
}

export interface PassengerSystemHandle {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    state: VehicleState,
    trialMode?: TrialMode
  ) => {
    nearbyWaiting: PassengerSpec | null;
    nearbyDist: number;
    atPreferredDropoff: boolean;
  };
  /** Where smoke rises from the tobacco pipe of somebody waiting or riding, written into `out`; null when there is none. */
  pipeSmoke: (out: THREE.Vector3) => THREE.Vector3 | null;
  getOnboardId: () => PassengerId | null;
  getWaitingMapPoints: (trialMode?: TrialMode) => WaitingMapPoint[];
  boardPassenger: (spec: PassengerSpec, trialMode?: TrialMode) => boolean;
  unloadPassenger: (currentX: number, currentZ: number, atDropoff: boolean) => PassengerSpec | null;
  setArthurTourActive: (active: boolean) => void;
  captureState: () => PassengerSystemSerializedState;
  applyState: (
    saved: PassengerSystemSerializedState,
    elapsed: number,
    state: VehicleState,
    trialMode?: TrialMode
  ) => void;
  getSeatedAuditRigs: () => { id: PassengerId; group: THREE.Group }[];
  /** The seat the fare has now (company.ts), every frame: a better claim can move them along. */
  sit: (seat: VehicleSeat) => void;
  resetAll: () => void;
  dispose: () => void;
}

export function buildPassengerSystem(seatParent: THREE.Group, riders?: RiderTiers): PassengerSystemHandle {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const charPool = track(createCharacterPool());
  const hankyGeo = track(new THREE.PlaneGeometry(0.24, 0.22));

  const createPassengerMesh = (id: PassengerId, seated: boolean): BuiltCharacterRig => {
    if (id === 'sheep') {
      const sheepRig = charPool.buildSheep({
        seated,
        hasRibbon: true,
        withHorns: false,
      });
      const sheep: BuiltCharacterRig = {
        group: sheepRig.group,
        headPivot: sheepRig.headPivot,
        armPivots: [sheepRig.legPivots[0]],
        legPivots: sheepRig.legPivots,
      };
      // Generated ewe (P-12): she stands at her pickup and aboard. Only the head pivot is layered on the clip.
      sheep.skinned = adoptSkinnedFigure(
        sheep,
        'passenger-sheep-1914',
        'idle',
        seated ? sheepOn(MODEL_T_SEATS[0]) : { offset: new THREE.Vector3(), scale: 1, layer: ['head'] }
      );
      return sheep;
    }

    const humanRig = charPool.buildHuman(id, 0, { seated });
    if (!seated) {
      // Bright waving hail handkerchief attached to sculpted hand on right forearm
      const hankyMat = track(
        new THREE.MeshBasicMaterial({
          color: id === 'mechanic' ? 0xf5d173 : 0xfaf7ef,
          side: THREE.DoubleSide,
        })
      );
      const hanky = new THREE.Mesh(hankyGeo, hankyMat);
      hanky.position.set(0.02, -0.30, 0.04);
      hanky.rotation.z = 0.25;
      humanRig.rightElbow.add(hanky);
    }

    const built: BuiltCharacterRig = {
      group: humanRig.group,
      headPivot: humanRig.headPivot,
      armPivots: [humanRig.leftArm, humanRig.rightArm],
      legPivots: [humanRig.leftLeg, humanRig.rightLeg],
      propPivot: humanRig.propPivot,
    };
    const skinnedSpec = SKINNED_PASSENGERS[id];
    if (skinnedSpec) {
      if (skinnedSpec.telescope) built.telescope = track(buildTelescope());
      if (skinnedSpec.pipe) built.tobaccoPipe = track(buildTobaccoPipe()).mesh;
      built.skinned = adoptSkinnedFigure(
        built,
        skinnedSpec.id,
        seated ? 'sitLap' : 'idle',
        // Seated: the arms are the clip's (sitLap / sitHoldHat, chosen in update), only the head pivot is layered.
        seated ? seatFigure(skinnedSpec.heightM, MODEL_T_SEATS[0]) : { offset: new THREE.Vector3(), scale: 1, layer: skinnedSpec.waves ? ['head'] : undefined },
        ({ root }) => {
          riders?.add(root, !seated); // their colours are pictures: a lighter shape for the chase view (render/riderTiers.ts)
          if (built.telescope) root.getObjectByName('grip_R')?.add(built.telescope.mesh);
          if (built.tobaccoPipe) root.getObjectByName('grip_L')?.add(built.tobaccoPipe);
        }
      );
    }
    return built;
  };

  const createPlacardSprite = (title: string, subtitle: string, accentHex: string): THREE.Sprite => {
    const placard = track(createPlacard(accentHex));
    placard.write(title, subtitle);
    return placard.sprite;
  };

  interface PassengerRuntime {
    spec: PassengerSpec;
    waitingRig: BuiltCharacterRig;
    waitingAnchor: THREE.Group;
    beaconRing: THREE.Mesh;
    beaconColumn: THREE.Mesh;
    placardSprite: THREE.Sprite;
    basePlacardY: number;
    seatedRig: BuiltCharacterRig;
    cooldownUntilElapsed: number;
  }

  const beaconGeo = track(new THREE.RingGeometry(0.68, 0.96, 28));
  beaconGeo.rotateX(-Math.PI / 2);
  const columnGeo = track(new THREE.CylinderGeometry(0.14, 0.62, 4.6, 14, 1, true));

  const runtimes: PassengerRuntime[] = PASSENGERS.map((spec) => {
    const waitingAnchor = new THREE.Group();
    const wy = getRenderedGroundHeight(spec.pickupX, spec.pickupZ);
    waitingAnchor.position.set(spec.pickupX, wy, spec.pickupZ);

    const waitingRig = createPassengerMesh(spec.id, false);
    waitingRig.group.rotation.y = spec.pickupYaw;
    waitingAnchor.add(waitingRig.group);

    const accentColor = spec.id === 'mechanic' ? 0xe8b948 : 0x5ecb8b;
    const accentCss = spec.id === 'mechanic' ? '#f0c65d' : '#73e09f';

    const beaconMat = track(
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beaconRing = new THREE.Mesh(beaconGeo, beaconMat);
    beaconRing.position.set(0, 0.05, 0);
    waitingAnchor.add(beaconRing);

    const columnMat = track(
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beaconColumn = new THREE.Mesh(columnGeo, columnMat);
    beaconColumn.position.set(0, 2.32, 0);
    waitingAnchor.add(beaconColumn);

    const basePlacardY = spec.id === 'sheep' ? 2.15 : 2.68;
    const placardSprite = createPlacardSprite(spec.shortName, spec.badgeSubtitle, accentCss);
    placardSprite.position.set(0, basePlacardY, 0);
    waitingAnchor.add(placardSprite);

    group.add(waitingAnchor);

    // `seatParent` is the chassis, the frame of the seat tables (carSeats.ts); sit() says which seat.
    const seatedRig = createPassengerMesh(spec.id, true);
    seatedRig.group.visible = false;
    seatParent.add(seatedRig.group);

    return {
      spec,
      waitingRig,
      waitingAnchor,
      beaconRing,
      beaconColumn,
      placardSprite,
      basePlacardY,
      seatedRig,
      cooldownUntilElapsed: -1,
    };
  });

  // Ground dropoff destination beacon + floating marker (shown whenever a passenger is onboard)
  const dropoffGroup = new THREE.Group();
  const dropoffBeacon = new THREE.Mesh(
    track(new THREE.RingGeometry(1.15, 1.55, 28)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x5ec2e6,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  dropoffBeacon.rotation.x = -Math.PI / 2;
  const dropoffColumn = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.22, 1.05, 6.2, 16, 1, true)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x5ec2e6,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  dropoffColumn.position.set(0, 3.1, 0);
  const dropoffPlacard = createPlacardSprite('Passenger Dropoff', 'Stop Here to Unload', '#7bd3f4');
  dropoffPlacard.position.set(0, 3.6, 0);
  dropoffGroup.add(dropoffBeacon, dropoffColumn, dropoffPlacard);
  dropoffGroup.visible = false;
  group.add(dropoffGroup);

  let onboardId: PassengerId | null = null;
  let boardedAt = -Infinity;
  let arthurTourDriving = false;
  let lastElapsed = 0;
  let seat: VehicleSeat = MODEL_T_SEATS[0];
  const placedOn = new Map<PassengerRuntime, VehicleSeat>();
  /** Height of the seated rig's origin: a person's under the hips, Baa-bara's under her hooves. */
  const heightOf = (id: PassengerId) => (id === 'sheep' ? seat.cushion.y : seat.at.y);
  const seatFare = () => {
    const rt = runtimes.find((r) => r.spec.id === onboardId);
    if (!rt) return;
    const { group: rig, skinned } = rt.seatedRig;
    const isSheep = rt.spec.id === 'sheep';
    const base = isSheep ? seat.cushion : seat.at;
    const shift = isSheep ? seat.sheep?.dz : SKINNED_PASSENGERS[rt.spec.id] ? 0 : seat.rigidShift;
    rig.position.set(base.x, heightOf(rt.spec.id), base.z + (shift ?? 0));
    rig.rotation.y = seat.yaw ?? 0;
    const spec = SKINNED_PASSENGERS[rt.spec.id];
    if ((isSheep || spec) && skinned?.figure && placedOn.get(rt) !== seat) {
      skinned.figure.place(spec ? seatFigure(spec.heightM, seat) : sheepOn(seat));
      placedOn.set(rt, seat);
    }
  };

  return {
    group,
    update: (_dt: number, elapsed: number, state: VehicleState, trialMode: TrialMode = 'pre-race') => {
      lastElapsed = elapsed;
      let nearbyWaiting: PassengerSpec | null = null;
      let nearbyDist = Infinity;

      for (let i = 0; i < runtimes.length; i++) {
        const rt = runtimes[i];
        const isOnboard = onboardId === rt.spec.id;
        const onCooldown = elapsed < rt.cooldownUntilElapsed;
        const hiddenByTour = arthurTourDriving && rt.spec.id === 'mechanic';
        const raceDisallowed = trialMode === 'race' && !rt.spec.allowedInRace;
        const showWaiting = !isOnboard && !onCooldown && !hiddenByTour && !raceDisallowed;

        rt.waitingAnchor.visible = showWaiting;
        rt.seatedRig.group.visible = isOnboard && !hiddenByTour;

        if (showWaiting) {
          // C-123: a waiting passenger steps aside when the car pulls up onto their spot, instead of
          // standing inside it, and goes back to the spot once the car has moved off.
          const stand = keepFigureOutsideCar(
            rt.spec.pickupX,
            rt.spec.pickupZ,
            rt.spec.id === 'sheep' ? 0.45 : 0.34,
            state,
            undefined,
            undefined,
            spotIsFree
          );
          rt.waitingAnchor.position.set(stand.x, getRenderedGroundHeight(stand.x, stand.z), stand.z);
          const dist = Math.hypot(state.x - rt.spec.pickupX, state.z - rt.spec.pickupZ);
          if (dist < 10.5 && dist < nearbyDist) {
            nearbyDist = dist;
            nearbyWaiting = rt.spec;
          }

          // Keep floating nameplate readable down the street without cluttering far horizon
          const placardScale = THREE.MathUtils.clamp(0.95 + dist * 0.025, 0.95, 2.5);
          rt.placardSprite.scale.set(2.45 * placardScale, 0.75 * placardScale, 1);
          rt.placardSprite.position.y =
            rt.basePlacardY + Math.sin(elapsed * 2.4 + i) * 0.08 + Math.min(1.4, dist * 0.02);
          rt.placardSprite.visible = dist < 95;

          if (dist < 42) {
            // Turn toward the oncoming Model T and wave enthusiastically!
            const faceYaw = Math.atan2(state.x - rt.spec.pickupX, state.z - rt.spec.pickupZ);
            rt.waitingRig.group.rotation.y = faceYaw;

            if (rt.spec.id === 'sheep') {
              const hop = Math.abs(Math.sin(elapsed * 5.2)) * 0.08;
              rt.waitingRig.group.position.y = hop;
              if (rt.waitingRig.armPivots[0]) {
                rt.waitingRig.armPivots[0].rotation.x = -0.65 + Math.sin(elapsed * 11) * 0.55;
              }
              rt.waitingRig.headPivot.rotation.z = Math.sin(elapsed * 4.5) * 0.14;
            } else {
              rt.waitingRig.group.position.y = Math.abs(Math.sin(elapsed * 4.2 + i)) * 0.035;
              const waveAngle = -2.45 + Math.sin(elapsed * 9.5 + i) * 0.45;
              if (SKINNED_PASSENGERS[rt.spec.id]?.waves) rt.waitingRig.skinned?.figure?.play('wave');
              if (rt.waitingRig.armPivots[1]) {
                rt.waitingRig.armPivots[1].rotation.z = -0.35;
                rt.waitingRig.armPivots[1].rotation.x = waveAngle;
              }
              if (rt.spec.id === 'schoolboy' && rt.waitingRig.armPivots[0]) {
                rt.waitingRig.armPivots[0].rotation.z = 0.35;
                rt.waitingRig.armPivots[0].rotation.x = -2.3 + Math.cos(elapsed * 9.5) * 0.45;
              }
              rt.waitingRig.headPivot.rotation.y = Math.sin(elapsed * 2.5 + i) * 0.18;
            }
          } else {
            rt.waitingRig.group.rotation.y = rt.spec.pickupYaw;
            rt.waitingRig.group.position.y = 0;
            if (SKINNED_PASSENGERS[rt.spec.id]?.waves) rt.waitingRig.skinned?.figure?.play('idle');
            if (rt.waitingRig.armPivots[1]) {
              rt.waitingRig.armPivots[1].rotation.x = Math.sin(elapsed * 2.2 + i) * 0.12;
              rt.waitingRig.armPivots[1].rotation.z = 0;
            }
          }
        }

        if (isOnboard) {
          // Subtle lively riding animation on whichever seat (kept clear of seatback & side panel)
          const speedLean = Math.min(0.18, state.speedMps * 0.012);
          const bumpJolt = Math.sin(elapsed * 14) * Math.min(0.05, state.speedMps * 0.004);
          rt.seatedRig.group.position.y = heightOf(rt.spec.id) + Math.max(0, bumpJolt) * 0.3;
          rt.seatedRig.group.rotation.z = THREE.MathUtils.clamp(-state.roll * 0.22 - state.yawRate * 0.03, -0.04, 0.04);
          rt.seatedRig.group.rotation.x = Math.max(0, speedLean * 0.1);

          if (rt.spec.id === 'sheep') {
            rt.seatedRig.headPivot.rotation.y = Math.sin(elapsed * 2.4) * 0.22;
            rt.seatedRig.headPivot.rotation.z = Math.sin(elapsed * 4.0) * 0.1;
          } else if (rt.spec.id === 'mechanic') {
            // Looks over toward driver / dashboard and gestures with spanner (arms tucked inside cab width)
            rt.seatedRig.headPivot.rotation.y = 0.22 + Math.sin(elapsed * 1.9) * 0.14;
            if (rt.seatedRig.armPivots[0]) {
              rt.seatedRig.armPivots[0].rotation.z = 0.12;
            }
            if (rt.seatedRig.armPivots[1]) {
              rt.seatedRig.armPivots[1].rotation.z = -0.14;
              rt.seatedRig.armPivots[1].rotation.x = -0.78 + Math.sin(elapsed * 3.4) * 0.14;
            }
            // The skinned Arthur: hands in his lap; in front, now and then one held out to the instruments (behind, it would be in somebody's back).
            rt.seatedRig.skinned?.figure?.play(seat.row === 'front' && elapsed % 9 < 3.5 ? 'sitPoint' : 'sitLap');
          } else if (rt.spec.id === 'schoolboy') {
            // Excitedly bouncing & pumping arms when moving fast
            const hype = state.speedMph > 14 ? 1.0 : 0.25;
            rt.seatedRig.headPivot.rotation.y = Math.sin(elapsed * 3.8) * 0.24;
            if (rt.seatedRig.armPivots[0]) {
              rt.seatedRig.armPivots[0].rotation.z = 0.12;
              rt.seatedRig.armPivots[0].rotation.x = -0.82 - hype * Math.abs(Math.sin(elapsed * 8)) * 0.72;
            }
            if (rt.seatedRig.armPivots[1]) {
              rt.seatedRig.armPivots[1].rotation.z = -0.14;
              rt.seatedRig.armPivots[1].rotation.x = -0.82 - hype * Math.abs(Math.cos(elapsed * 8)) * 0.72;
            }
            // Skinned Tommy (A-pose mesh, arms clear of the coat): hands in his lap, fists pumping at speed.
            rt.seatedRig.skinned?.figure?.play(state.speedMph > 14 ? 'sitCheer' : 'sitLap');
          } else if (rt.spec.id === 'lady') {
            // Holds onto her wide floral hat at speed or bumps!
            rt.seatedRig.headPivot.rotation.y = Math.sin(elapsed * 1.6) * 0.14;
            if (rt.seatedRig.armPivots[0]) {
              rt.seatedRig.armPivots[0].rotation.z = 0.12;
            }
            if (rt.seatedRig.armPivots[1]) {
              rt.seatedRig.armPivots[1].rotation.z = -0.16;
              rt.seatedRig.armPivots[1].rotation.x = state.speedMph > 12 ? -1.95 : -0.68;
            }
            // The skinned lady's arms are clips, not pivots: hands in her lap, right hand on the hat at speed.
            rt.seatedRig.skinned?.figure?.play(state.speedMph > 12 ? 'sitHoldHat' : 'sitLap');
          } else {
            // Captain scans the horizon with his telescope, rests it in his lap, and draws on his pipe. While he looks the head keeps still
            // on the eyepiece and the clip turns the whole trunk (figure.py sit_spyglass).
            const sec = elapsed % WATCH.everySec;
            const steady = state.speedMph < WATCH.restMph;
            const looks = steady && within(WATCH.look, sec);
            const smokes = steady && within(WATCH.smoke, sec) && elapsed - boardedAt > WATCH.greetsSec;
            const figure = rt.seatedRig.skinned?.figure;
            figure?.play(looks ? 'sitSpyglass' : smokes ? 'sitPipe' : 'sitLap', 0.6);
            rt.seatedRig.telescope?.open(looks);
            const turn = figure && (looks || smokes) ? 0 : Math.sin(elapsed * 1.2) * 0.22;
            rt.seatedRig.headPivot.rotation.y = THREE.MathUtils.damp(rt.seatedRig.headPivot.rotation.y, turn, 6, _dt);
            if (rt.seatedRig.armPivots[0]) {
              rt.seatedRig.armPivots[0].rotation.z = 0.12;
            }
            if (rt.seatedRig.armPivots[1]) {
              rt.seatedRig.armPivots[1].rotation.z = -0.15;
              rt.seatedRig.armPivots[1].rotation.x = -1.16 + Math.sin(elapsed * 1.5) * 0.1;
            }
          }
        }
      }

      // Skinned passengers (P-12): advance their clip, then layer this frame's pivot rotations on top.
      for (const rt of runtimes) {
        if (rt.seatedRig.group.visible) rt.seatedRig.skinned?.figure?.update(_dt);
        if (rt.waitingAnchor.visible) rt.waitingRig.skinned?.figure?.update(_dt);
      }

      let atPreferredDropoff = false;
      if (onboardId) {
        const spec = getPassengerById(onboardId);
        const dropH = getRenderedGroundHeight(spec.dropoffX, spec.dropoffZ);
        const dDrop = Math.hypot(state.x - spec.dropoffX, state.z - spec.dropoffZ);
        dropoffGroup.visible = true;
        dropoffGroup.position.set(spec.dropoffX, dropH + 0.05, spec.dropoffZ);
        const dScale = THREE.MathUtils.clamp(1.0 + dDrop * 0.025, 1.0, 2.6);
        dropoffPlacard.scale.set(2.45 * dScale, 0.75 * dScale, 1);
        atPreferredDropoff = dDrop < 13.5;
      } else {
        dropoffGroup.visible = false;
      }

      return {
        nearbyWaiting,
        nearbyDist: Number.isFinite(nearbyDist) ? nearbyDist : 999,
        atPreferredDropoff,
      };
    },
    getOnboardId: () => onboardId,
    pipeSmoke: (out) => {
      for (const rt of runtimes) {
        const riding = onboardId === rt.spec.id && rt.seatedRig.group.visible;
        const pipe = riding ? rt.seatedRig.tobaccoPipe : rt.waitingAnchor.visible ? rt.waitingRig.tobaccoPipe : undefined;
        if (pipe?.parent) return pipe.localToWorld(out.copy(RIM));
      }
      return null;
    },
    getWaitingMapPoints: (trialMode: TrialMode = 'pre-race') =>
      runtimes
        .filter(
          (rt) =>
            onboardId !== rt.spec.id &&
            lastElapsed >= rt.cooldownUntilElapsed &&
            (trialMode !== 'race' || rt.spec.allowedInRace)
        )
        .map((rt) => ({
          id: rt.spec.id,
          x: rt.spec.pickupX,
          z: rt.spec.pickupZ,
          color: rt.spec.mapColor,
          name: rt.spec.shortName,
          initial: rt.spec.mapInitial,
          roleLabel: rt.spec.roleLabel,
          pickupLabel: rt.spec.pickupLabel,
          isInstructor: rt.spec.id === 'mechanic',
        })),
    boardPassenger: (spec: PassengerSpec, trialMode: TrialMode = 'pre-race') => {
      if (trialMode === 'race' && !spec.allowedInRace) {
        return false;
      }
      onboardId = spec.id;
      boardedAt = lastElapsed;
      return true;
    },
    unloadPassenger: (currentX: number, currentZ: number, atDropoff: boolean) => {
      if (!onboardId) return null;
      const spec = getPassengerById(onboardId);
      const rt = runtimes.find((r) => r.spec.id === onboardId);
      onboardId = null;
      if (rt) {
        rt.seatedRig.group.visible = false;
        if (atDropoff) {
          rt.cooldownUntilElapsed = lastElapsed + 18;
        } else {
          // If unloaded nearby their pickup spot, give a brief cooldown so they don't instantly re-trigger
          const nearHome = Math.hypot(currentX - spec.pickupX, currentZ - spec.pickupZ) < 16;
          rt.cooldownUntilElapsed = lastElapsed + (nearHome ? 8 : 2);
        }
      }
      dropoffGroup.visible = false;
      return spec;
    },
    setArthurTourActive: (active: boolean) => {
      arthurTourDriving = active;
      if (active && onboardId === 'mechanic') {
        onboardId = null;
        dropoffGroup.visible = false;
      }
      for (const rt of runtimes) {
        if (rt.spec.id === 'mechanic') {
          if (active) {
            rt.waitingAnchor.visible = false;
            rt.seatedRig.group.visible = false;
          }
        }
      }
    },
    captureState: (): PassengerSystemSerializedState => {
      const cooldowns: Partial<Record<PassengerId, number>> = {};
      for (const rt of runtimes) {
        if (rt.cooldownUntilElapsed > lastElapsed) {
          cooldowns[rt.spec.id] = Math.max(0, rt.cooldownUntilElapsed - lastElapsed);
        }
      }
      return {
        onboardId,
        arthurTourDriving,
        cooldowns,
      };
    },
    applyState: (
      saved: PassengerSystemSerializedState,
      elapsed: number,
      state: VehicleState,
      trialMode: TrialMode = 'pre-race'
    ) => {
      lastElapsed = elapsed;
      arthurTourDriving = Boolean(saved.arthurTourDriving);
      if (saved.onboardId) {
        const spec = getPassengerById(saved.onboardId);
        onboardId =
          trialMode === 'race' && !spec.allowedInRace
            ? null
            : arthurTourDriving && saved.onboardId === 'mechanic'
              ? null
              : spec.id;
      } else {
        onboardId = null;
      }
      for (const rt of runtimes) {
        const remCooldown = saved.cooldowns?.[rt.spec.id];
        rt.cooldownUntilElapsed =
          typeof remCooldown === 'number' && remCooldown > 0 ? elapsed + remCooldown : -1;
        rt.seatedRig.group.visible = false;
      }
      // Run one zero-dt update pass to synchronize waiting beacons, seated rig, and dropoff beacon
      const isRace = trialMode === 'race';
      for (let i = 0; i < runtimes.length; i++) {
        const rt = runtimes[i];
        const isOnboard = onboardId === rt.spec.id;
        const onCooldown = elapsed < rt.cooldownUntilElapsed;
        const hiddenByTour = arthurTourDriving && rt.spec.id === 'mechanic';
        const raceDisallowed = isRace && !rt.spec.allowedInRace;
        rt.waitingAnchor.visible = !isOnboard && !onCooldown && !hiddenByTour && !raceDisallowed;
        rt.seatedRig.group.visible = isOnboard && !hiddenByTour;
      }
      if (onboardId) {
        const spec = getPassengerById(onboardId);
        const dropH = getRenderedGroundHeight(spec.dropoffX, spec.dropoffZ);
        dropoffGroup.visible = true;
        dropoffGroup.position.set(spec.dropoffX, dropH + 0.05, spec.dropoffZ);
      } else {
        dropoffGroup.visible = false;
      }
      void state;
    },
    sit: (next) => {
      seat = next;
      seatFare();
    },
    resetAll: () => {
      onboardId = null;
      arthurTourDriving = false;
      dropoffGroup.visible = false;
      for (const rt of runtimes) {
        rt.cooldownUntilElapsed = -1;
        rt.seatedRig.group.visible = false;
        rt.waitingAnchor.visible = true;
      }
    },
    getSeatedAuditRigs: () =>
      runtimes.map((rt) => ({
        id: rt.spec.id,
        group: rt.seatedRig.group,
      })),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
