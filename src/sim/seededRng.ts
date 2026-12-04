/**
 * Deterministic 32-bit Mulberry32 PRNG shared across the Oamaru 1914 simulation.
 * All simulation-visible randomness must draw from `simRng` so identical seeds
 * and state records replay identically across sessions.
 */
export const DEFAULT_SIM_SEED = 0x19140214; // 14 Feb 1914

export interface SeededRng {
  getSeed: () => number;
  getState: () => number;
  setSeed: (seed: number) => void;
  setState: (state: number) => void;
  next: () => number;
  range: (min: number, max: number) => number;
  int: (maxExclusive: number) => number;
}

export function normalizeSeed(seed: number): number {
  const s = Math.floor(seed) >>> 0;
  return s === 0 ? DEFAULT_SIM_SEED : s;
}

export function createSeededRng(initialSeed: number = DEFAULT_SIM_SEED): SeededRng {
  let baseSeed = normalizeSeed(initialSeed);
  let state = baseSeed;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    getSeed: () => baseSeed,
    getState: () => state >>> 0,
    setSeed: (seed: number) => {
      baseSeed = normalizeSeed(seed);
      state = baseSeed;
    },
    setState: (nextState: number) => {
      const s = Math.floor(nextState) >>> 0;
      state = s === 0 ? DEFAULT_SIM_SEED : s;
    },
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    int: (maxExclusive: number) => (maxExclusive <= 0 ? 0 : Math.floor(next() * maxExclusive)),
  };
}

export const simRng: SeededRng = createSeededRng(DEFAULT_SIM_SEED);
