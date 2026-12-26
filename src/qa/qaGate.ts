/** `?bench=1`: the phone test (src/bench/). It works through the same hooks, with the street's clock held. */
export function isBenchPage(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bench') === '1';
}

export function isQaModeEnabled(): boolean {
  if (import.meta.env.DEV || isBenchPage()) return true;
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('qa') === '1';
  } catch {
    return false;
  }
}

export function installOamaruQa<T>(buildQa: () => T): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as unknown as { __oamaruQa?: T };
  if (!isQaModeEnabled()) {
    if ('__oamaruQa' in win) {
      delete win.__oamaruQa;
    }
    return () => {};
  }
  win.__oamaruQa = buildQa();
  return () => {
    delete win.__oamaruQa;
  };
}
