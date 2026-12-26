import { createFetchQueue, type FetchOrder } from './fetchQueue';

/** What the page sends: files to bring (full addresses), or a new order. What it gets back: the file, or why there is none. */
export type FetcherAsk = { ask: string } | { order: FetchOrder };
export type FetcherAnswer = { ready: true } | { file: string; bytes: ArrayBuffer } | { file: string; error: string };

const page = self as unknown as { onmessage: ((e: MessageEvent<FetcherAsk>) => void) | null; postMessage: (answer: FetcherAnswer, transfer?: Transferable[]) => void };

const queue = createFetchQueue(async (file) => {
  try {
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(String(answer.status));
    const bytes = await answer.arrayBuffer();
    page.postMessage({ file, bytes }, [bytes]);
  } catch (e) {
    page.postMessage({ file, error: String(e) });
  }
});

page.onmessage = ({ data }) => ('ask' in data ? queue.ask(data.ask) : queue.order(data.order));
page.postMessage({ ready: true });
