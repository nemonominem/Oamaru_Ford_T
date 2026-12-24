import * as A from './copy/src/sim/openAirSounds.ts';
const SR = 24000;
const param = () => { const p: any = { value: 0, setValueAtTime: (v: number) => ((p.value = v), p), setTargetAtTime: (v: number) => ((p.value = v), p), cancelScheduledValues: () => p }; return p; };
const node = (more: any) => ({ connect(this: any, to: any) { this.to = to; }, disconnect() {}, ...more });
const ctx: any = { currentTime: 0, started: [] as any[],
  createGain: () => node({ gain: param() }), createBiquadFilter: () => node({ frequency: param(), Q: param() }), createStereoPanner: () => node({ pan: param() }),
  createBuffer: (_: number, length: number) => ({ length, getChannelData: () => ({ set() {} }) }),
  createBufferSource: () => { const s: any = node({ playbackRate: param(), loop: false, buffer: null }); s.playbackRate.value = 1; s.start = (t: number) => ctx.started.push({ t, s, secs: s.buffer.length / SR / s.playbackRate.value }); s.stop = () => { s.stopped = true; }; return s; } };
const coast = (x: number, z: number) => (x > 107 && !(x <= 168 && Math.abs(z) <= 7.2) ? 'water' : 'macadam') as any;
const air = new A.OpenAir(ctx, {} as any);
const at = (x: number, z: number) => ({ listener: { x, z, yaw: 0 }, hour: 12, weekday: 'Wednesday', windMps: 8, raining: false, surfaceAt: coast });
let worst = 0, worstLoud = 0, jumps = 0;
for (let k = 0; k < 40; k++) {
  const t0 = k * 30;
  for (let t = t0; t < t0 + 20 + (k % 7); t += 1 / 30) { ctx.currentTime = t; air.update(at(150, -5)); } // alongside the steamer on the wharf
  const jumpAt = ctx.currentTime;
  ctx.currentTime += 1 / 30; air.update(at(-104, -40)); // scene jump to Thames Street
  const still = ctx.started.filter((e: any) => !e.s.loop && !e.s.stopped && e.t + e.secs > jumpAt);
  for (const e of still) { const left = e.t + e.secs - jumpAt; if (left > worst) { worst = left; worstLoud = e.s.to.gain.value; } }
  jumps++;
  for (let t = ctx.currentTime; t < t0 + 30; t += 1 / 30) { ctx.currentTime = t; air.update(at(-104, -40)); }
}
console.log('after', jumps, 'jumps wharf -> Thames St: longest wharf sound still sounding', worst.toFixed(1), 's at gain', worstLoud.toFixed(3), '(Thames St levels: breaker <', (0.2 * A.seaStateFor(8) * A.near(212, 320)).toFixed(3), ')');
