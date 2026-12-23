// The real traffic in plain Node, for tests that need it whole.
import './setup-node.mjs';

const { simRng } = await import('../src/sim/seededRng.ts');

// The traffic still draws its canvases while it builds (its state is not split from its meshes yet).
const ctx = new Proxy(
  {},
  {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'getImageData' || k === 'createImageData')
        return (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => ({ addColorStop() {} });
    },
    set: (t, k, v) => ((t[k] = v), true),
  }
);

export async function withTraffic(run, seed = 1914) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? { width: 64, height: 64, getContext: () => ctx } : {}) },
  });
  simRng.setSeed(seed);
  const { buildOamaruTraffic } = await import('../src/sim/oamaruTraffic.ts');
  const traffic = buildOamaruTraffic();
  try {
    return run(traffic);
  } finally {
    traffic.dispose();
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  }
}
