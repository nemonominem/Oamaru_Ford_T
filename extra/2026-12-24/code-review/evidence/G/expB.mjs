import { measureVoice } from './copy/tests/voiceAnalysis.mjs';
const S = await import('./copy/src/sim/streetSounds.ts');
const { GROUNDS, renderTyres } = await import('./copy/src/sim/streetSoundSynth.ts');
const SR = 24000;
const hoof = (g) => measureVoice(Float32Array.from([0, 1, 2].flatMap((v) => [...S.STREET_SOUNDS.hoof.render(g, v)])), SR);
const tyre = (g) => measureVoice(renderTyres(g), SR);
for (const g of GROUNDS) {
  const h = hoof(g), t = tyre(g);
  console.log(g.padEnd(8), 'hoof 20-700', h.share(20, 700).toFixed(2), '200-700', h.share(200, 700).toFixed(2), '700-6000', h.share(700, 6000).toFixed(2), '| tyre 20-700', t.share(20, 700).toFixed(2), '700-6000', t.share(700, 6000).toFixed(2));
}
// white noise reference
const wn = Float32Array.from({ length: 24000 }, () => Math.random() * 2 - 1);
const m = measureVoice(wn, SR);
console.log('white noise: 20-700', m.share(20, 700).toFixed(2), '200-700', m.share(200, 700).toFixed(2), '700-6000', m.share(700, 6000).toFixed(2));
