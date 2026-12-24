/**
 * Long preparation (simplifying a model when it arrives) without a dropped frame: the work is a generator that yields at
 * every place where it may pause. `finish` runs it in one go (tests, tools); `finishInSlices` works for a few
 * milliseconds at a time and lets the game draw in between.
 */
export type Steps<T> = Generator<void, T, void>;

export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

export async function finishInSlices<T>(steps: Steps<T>, sliceMs = 5): Promise<T> {
  for (;;) {
    const until = performance.now() + sliceMs;
    while (performance.now() < until) {
      const r = steps.next();
      if (r.done) return r.value;
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
