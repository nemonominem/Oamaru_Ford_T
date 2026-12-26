import { createFetchQueue, type FetchOrder } from './fetchQueue';
import type { FetcherAnswer, FetcherAsk } from './fileFetcher.worker';

/**
 * The one door through which the large files come (models, the tree pictures), in the order of fetchQueue.ts. The queue runs in a worker,
 * which main.tsx gives it; a page that may not start one (and a test) runs it itself.
 */
const answers = new Map<string, { resolve: (bytes: ArrayBuffer) => void; reject: (e: Error) => void }>();
let send: ((ask: FetcherAsk) => void) | null = null;
let lastOrder: FetchOrder = { alone: [], then: [] };

const settle = (answer: Exclude<FetcherAnswer, { ready: true }>) => {
  const waiting = answers.get(answer.file);
  answers.delete(answer.file);
  if ('bytes' in answer) waiting?.resolve(answer.bytes);
  else waiting?.reject(new Error(`${answer.file}: ${answer.error}`));
};

function onThisPage(): (ask: FetcherAsk) => void {
  const queue = createFetchQueue(async (file) => {
    try {
      const answer = await fetch(file);
      if (!answer.ok) throw new Error(String(answer.status));
      settle({ file, bytes: await answer.arrayBuffer() });
    } catch (e) {
      settle({ file, error: String(e) });
    }
  });
  return (m) => ('ask' in m ? queue.ask(m.ask) : queue.order(m.order));
}

/** A worker that has not answered by then is not waited for. */
const STARTS_WITHIN_MS = 400;

/**
 * Hands the queue to a worker; settles when it runs. Wait for that before the town is built: a worker starts only while the page is idle, and
 * one made just before would bring its first file after the town.
 */
export function fetchInWorker(make: () => Worker): Promise<void> {
  return new Promise((ready) => {
    let worker: Worker;
    try {
      worker = make();
    } catch {
      return ready();
    }
    const giveUp = () => {
      worker.terminate();
      if (send === toWorker) {
        // Whatever is still owed is asked for from here.
        send = onThisPage();
        send({ order: lastOrder });
        for (const file of answers.keys()) send({ ask: file });
      }
      ready();
    };
    const toWorker = (m: FetcherAsk) => worker.postMessage(m);
    const late = setTimeout(giveUp, STARTS_WITHIN_MS);
    worker.onerror = giveUp;
    worker.onmessage = ({ data }: MessageEvent<FetcherAnswer>) => {
      if (!('ready' in data)) return settle(data);
      clearTimeout(late);
      send = toWorker;
      ready();
    };
  });
}

const sender = () => (send ??= onThisPage());

/** Files asked for that have neither arrived nor failed. */
export const filesPending = (): number => answers.size;

const full = (url: string) => (typeof location === 'undefined' ? url : new URL(url, location.href).href);

export function setFetchOrder(order: FetchOrder): void {
  lastOrder = { alone: order.alone.map(full), then: order.then.map(full) };
  sender()({ order: lastOrder });
}

const asked = new Map<string, Promise<ArrayBuffer>>();
/** Whoever asks for a file while it is on its way gets the same bytes. Nothing is kept once it is here: the models and the pictures keep their own. */
export function fetchFile(url: string): Promise<ArrayBuffer> {
  const file = full(url);
  let coming = asked.get(file);
  if (!coming) {
    coming = new Promise((resolve, reject) => answers.set(file, { resolve, reject }));
    asked.set(file, coming);
    const forget = () => asked.delete(file);
    coming.then(forget, forget);
    sender()({ ask: file });
  }
  return coming;
}
