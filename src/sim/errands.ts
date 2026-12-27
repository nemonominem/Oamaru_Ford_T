import { stopBefore } from './historicalBuildings';
import { STREET_NAMES, occupantOf, storePlace } from './harbourStreet';
import { behindKerb } from './thamesStreet';

export interface ErrandStop {
  label: string;
  x: number;
  z: number;
  prompt: string;
}

export interface ChauffeurErrand {
  id: string;
  title: string;
  pickup: ErrandStop;
  dropoff: ErrandStop;
  rewardNote: string;
}

export interface ActiveErrandState {
  errandIndex: number;
  phase: 'idle' | 'to-pickup' | 'to-dropoff' | 'completed';
  completedCount: number;
  cleanStreak: number;
  statusMessage: string | null;
}

/** The kerb outside a store, by its row in the street table. */
const outside = (id: string) => {
  const { approachX: x, approachZ: z } = storePlace(id);
  return { label: occupantOf(id), x, z };
};

export const OAMARU_ERRANDS: ChauffeurErrand[] = [
  {
    id: 'post-wharf',
    title: 'Royal Mail Dispatch',
    pickup: {
      label: 'Chief Post Office',
      ...stopBefore('chief-post-office'),
      prompt: 'Stop by the Chief Post Office on Thames St to collect the mail sacks.',
    },
    dropoff: {
      label: 'Sumpter Wharf Gate',
      x: 98,
      z: 0,
      prompt: 'Deliver the Royal Mail sacks to the Union Company steamer gate at East Harbour.',
    },
    rewardNote: 'Mail aboard the coastal steamer right on schedule!',
  },
  {
    id: 'harbour-wanbrow',
    title: 'Harbour Master Survey',
    pickup: {
      label: 'Oamaru Harbour Board',
      x: 82,
      z: -4,
      prompt: 'Collect the Harbour Master outside the Harbour Board offices.',
    },
    dropoff: {
      label: 'Cape Wanbrow Signal Ridge',
      x: -8,
      z: 118,
      prompt: 'Drive smoothly up Cape Wanbrow Ridge without spooking the Merino flock.',
    },
    rewardNote: 'Harbour Master inspected the bay in grand comfort!',
  },
  {
    id: 'grain-courthouse',
    title: 'Otago Wheat Sample',
    pickup: {
      ...outside('national-mortgage-store'),
      prompt: `Pick up the graded Otago wheat sample outside the ${occupantOf('national-mortgage-store')} store in ${STREET_NAMES.harbour}.`,
    },
    dropoff: {
      label: 'Oamaru Courthouse',
      x: behindKerb('west', -8),
      z: stopBefore('oamaru-courthouse').z,
      prompt: 'Deliver the sealed grain ledger to the Oamaru Courthouse on Thames St.',
    },
    rewardNote: 'Wheat sample lodged with the Magistrate!',
  },
  {
    id: 'wanbrow-survey-run',
    title: 'Cape Wanbrow Signal Station Run',
    pickup: {
      ...outside('townsend'),
      prompt: `Collect coastal survey stores outside ${occupantOf('townsend')}'s in Tyne Street.`,
    },
    dropoff: {
      label: 'Cape Wanbrow Signal Station',
      ...stopBefore('cape-wanbrow-lookout'),
      prompt: 'Climb the 12% Cape Wanbrow grade in Low gear to reach the Cape Wanbrow Signal Station.',
    },
    rewardNote: 'Survey stores delivered safely to the Cape Wanbrow Signal Station!',
  },
];

const STORAGE_KEY = 'oamaru_1914_records_v1';

export interface StoredTrialRecords {
  bestLapSec: number | null;
  bestCourtesy: number;
  errandsCompleted: number;
}

export function loadTrialRecords(): StoredTrialRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestLapSec: null, bestCourtesy: 100, errandsCompleted: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredTrialRecords>;
    return {
      bestLapSec: typeof parsed.bestLapSec === 'number' && parsed.bestLapSec > 5 ? parsed.bestLapSec : null,
      bestCourtesy: typeof parsed.bestCourtesy === 'number' ? parsed.bestCourtesy : 100,
      errandsCompleted: typeof parsed.errandsCompleted === 'number' ? parsed.errandsCompleted : 0,
    };
  } catch {
    return { bestLapSec: null, bestCourtesy: 100, errandsCompleted: 0 };
  }
}

export function saveTrialRecords(records: StoredTrialRecords): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

const ERRAND_COUNTS_STORAGE_KEY = 'oamaru_1914_errand_counts_v1';

export function startOrAdvanceErrandState(
  prev: ActiveErrandState,
  targetIndex?: number
): ActiveErrandState {
  const hasExplicitIndex =
    typeof targetIndex === 'number' &&
    Number.isInteger(targetIndex) &&
    targetIndex >= 0 &&
    targetIndex < OAMARU_ERRANDS.length;
  const nextIdx = hasExplicitIndex
    ? targetIndex
    : prev.phase === 'idle'
      ? prev.errandIndex
      : (prev.errandIndex + 1) % OAMARU_ERRANDS.length;
  return {
    ...prev,
    errandIndex: nextIdx,
    phase: 'to-pickup',
    statusMessage: null,
  };
}

export function cancelErrandState(prev: ActiveErrandState): ActiveErrandState {
  return {
    ...prev,
    phase: 'idle',
    statusMessage: null,
  };
}

export function loadErrandCompletionCounts(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(ERRAND_COUNTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const errand of OAMARU_ERRANDS) {
      const val = parsed[errand.id];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        out[errand.id] = Math.floor(val);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveErrandCompletionCounts(counts: Record<string, number>): void {
  try {
    window.localStorage.setItem(ERRAND_COUNTS_STORAGE_KEY, JSON.stringify(counts));
  } catch {
    // ignore storage quota errors
  }
}

export function formatErrandBestTime(seconds: number | null): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return mins > 0 ? `${mins}:${secs.toFixed(1).padStart(4, '0')}` : `${secs.toFixed(1)} s`;
}

