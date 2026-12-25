// A `document` whose canvases take every drawing call and keep nothing, for the builders that paint their own textures.
// Returns what puts the old one back.
export function stubDocument() {
  const ctx = new Proxy({}, {
    get: (_t, k) => {
      if (k === 'measureText') return (s) => ({ width: String(s).length * 8 });
      if (k === 'getImageData' || k === 'createImageData')
        return (a, b, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, (w || a) * (h || b)) * 4) });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  });
  const canvas = () => ({ width: 128, height: 128, style: {}, getContext: () => ctx });
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, writable: true,
    value: { createElement: (tag) => (tag === 'canvas' ? canvas() : {}) },
  });
  return () => {
    if (prev) Object.defineProperty(globalThis, 'document', prev);
    else delete globalThis.document;
  };
}
