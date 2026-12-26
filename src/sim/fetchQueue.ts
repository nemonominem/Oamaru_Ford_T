/**
 * In which order files come over the link (C-197, U-086). Plain code: it runs in a worker of its own (fileFetcher.worker.ts), because the page
 * is busy for seconds while the town is built and would ask for the next file only after that.
 *
 * A phone's link brings one file in the time it takes to bring one file; asked for together, both come late. So those in `alone` travel one
 * after the other, in that order and before all else; the rest go two at once, by `then`, and what is in neither list comes last.
 */
export interface FetchOrder {
  alone: readonly string[];
  then: readonly string[];
}

const AT_ONCE = 2;

export interface FetchQueue {
  order: (order: FetchOrder) => void;
  ask: (file: string) => void;
}

/** `get` fetches one file and settles when it is here or has failed. */
export function createFetchQueue(get: (file: string) => Promise<unknown>): FetchQueue {
  let order: FetchOrder = { alone: [], then: [] };
  const waiting: string[] = [];
  const underWay = new Set<string>();
  let looking = false;

  const rank = (file: string) => {
    const at = [...order.alone, ...order.then].indexOf(file);
    return at < 0 ? Infinity : at;
  };
  const alone = (file: string) => order.alone.includes(file);
  const next = () => {
    looking = false;
    while (waiting.length && underWay.size < AT_ONCE) {
      const best = waiting.reduce((a, b) => (rank(b) < rank(a) ? b : a));
      if (underWay.size && (alone(best) || [...underWay].some(alone))) return;
      waiting.splice(waiting.indexOf(best), 1);
      underWay.add(best);
      const done = () => {
        underWay.delete(best);
        next();
      };
      get(best).then(done, done);
    }
  };
  /** What the same moment asks for is all in the queue before the first is chosen. */
  const look = () => {
    if (looking) return;
    looking = true;
    setTimeout(next);
  };
  return {
    order: (o) => {
      order = o;
      look();
    },
    ask: (file) => {
      waiting.push(file);
      look();
    },
  };
}
