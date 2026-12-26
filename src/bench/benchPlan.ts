/**
 * The phone test (`?bench=1`, C-202): what it measures, in which order, and the sums. No DOM, no three.js.
 *
 * A phone's browser gives no graphics timer, so each step is measured in two ways. First as in play: one frame for each picture of the
 * screen, which gives the frame rate. Then frame by frame, waiting for the graphics chip after each: the time until the game has handed
 * the frame over is the main thread's, the wait after it the graphics chip's.
 */

export interface BenchPlace {
  id: string;
  label: string;
  x: number;
  z: number;
  yaw: number;
  hour: number;
  day: number;
}

/** The two street views of tools/visual/refshots.mjs that the limits in budget-baseline.json are about. */
export const PLACES = {
  thames: { id: 'thames', label: 'Thames Street', x: -105, z: -26, yaw: Math.PI, hour: 13, day: 330 },
  harbour: { id: 'harbour', label: 'Harbour Street', x: 80, z: 0, yaw: -Math.PI / 2, hour: 14, day: 45 },
} satisfies Record<string, BenchPlace>;

export interface BenchStep {
  place: keyof typeof PLACES;
  label: string;
  /** On top of what the street draws: triangles on its figures, small still things (one draw call each). */
  triangles?: number;
  calls?: number;
  /** Share of the pixels drawn. */
  pixels?: number;
}

export const BENCH_STEPS: BenchStep[] = [
  { place: 'thames', label: 'as it is' },
  { place: 'thames', label: '+100,000 triangles', triangles: 100_000 },
  { place: 'thames', label: '+200,000 triangles', triangles: 200_000 },
  { place: 'thames', label: '+400,000 triangles', triangles: 400_000 },
  { place: 'thames', label: '+200 draw calls', calls: 200 },
  { place: 'thames', label: '+400 draw calls', calls: 400 },
  { place: 'thames', label: '+800 draw calls', calls: 800 },
  { place: 'thames', label: 'half the pixels', pixels: 0.5 },
  { place: 'thames', label: 'as it is, again' },
  { place: 'harbour', label: 'as it is' },
  { place: 'harbour', label: 'half the pixels', pixels: 0.5 },
  { place: 'harbour', label: '+200,000 triangles', triangles: 200_000 },
  // As far as the ceiling of Harbour Street goes (C-210, budget-baseline.json).
  { place: 'harbour', label: '+500,000 triangles', triangles: 500_000 },
  { place: 'harbour', label: 'as it is, again' },
];

export const BENCH_TIMES = {
  /** Frames drawn and not counted after each change: new shapes go to the graphics chip, the camera settles. */
  settleFrames: 20,
  /** As in play: for so long, and at least so many frames. */
  playMs: 1500,
  playFrames: 30,
  /** Frame by frame. */
  timedFrames: 24,
  /** The street has arrived when nothing was on its way for so long; after `longestLoadMs` the test starts with what there is. */
  quietMs: 2000,
  longestLoadMs: 120_000,
};

export interface BenchResult {
  step: number;
  fps: number;
  mainMs: number;
  cardMs: number;
  triangles: number;
  calls: number;
}

/** Mean of the middle 60%: single hitches drop out, and a clock that only knows whole milliseconds (Safari) still gives tenths. */
export function middleMean(values: number[]): number {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const cut = Math.floor(sorted.length * 0.2);
  const middle = sorted.slice(cut, sorted.length - cut);
  return middle.reduce((sum, v) => sum + v, 0) / middle.length;
}

export interface StepTimes {
  /** Milliseconds between two frames, as in play. */
  intervals: number[];
  /** Frame by frame: until the frame was handed over, and until the graphics chip had drawn it. */
  main: number[];
  whole: number[];
}

export function resultOf(step: number, times: StepTimes, drawn: { triangles: number; calls: number }): BenchResult {
  const mainMs = middleMean(times.main);
  return { step, fps: 1000 / middleMean(times.intervals), mainMs, cardMs: Math.max(0, middleMean(times.whole) - mainMs), ...drawn };
}
