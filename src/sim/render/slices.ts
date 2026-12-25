/**
 * Long preparation (simplifying a model when it arrives) without a dropped frame: the work is a generator that yields at
 * every place where it may pause. `finish` runs it in one go (tests, tools); `finishInSlices` works for a few
 * milliseconds at a time and lets the game draw in between. Where a frame takes long (software rendering), a slice may take a quarter of the time the
 * last frame took, up to MAX_SLICE_MS, so slow machines are not kept waiting for ever.
 */
export type Steps<T> = Generator<void, T, void>;

const MAX_SLICE_MS = 40;
let unfinished = 0;
/** How many preparations are still under way. For QA: a picture taken now may lack what they prepare. */
export const slicesUnderWay = (): number => unfinished;

export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

export async function finishInSlices<T>(steps: Steps<T>, sliceMs = 5): Promise<T> {
  let budget = sliceMs;
  unfinished++;
  try {
    for (;;) {
      const start = performance.now();
      while (performance.now() - start < budget) {
        const r = steps.next();
        if (r.done) return r.value;
      }
      const paused = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 0));
      budget = Math.min(MAX_SLICE_MS, Math.max(sliceMs, (performance.now() - paused) / 4));
    }
  } finally {
    unfinished--;
  }
}
