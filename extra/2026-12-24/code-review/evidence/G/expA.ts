import * as S from './copy/src/sim/streetSounds.ts';
import * as A from './copy/src/sim/openAirSounds.ts';
const SR = 24000;
function standInContext() {
  const live = new Set<any>();
  const param = () => { const p: any = { value: 0, setValueAtTime: (v: number) => ((p.value = v), p), setTargetAtTime: (v: number) => ((p.value = v), p), cancelScheduledValues: () => p }; return p; };
  const node = (more: any) => ({ connect() {}, disconnect() {}, ...more });
  const ctx: any = {
    currentTime: 0, started: [] as any[], most: 0,
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createBuffer: (_: number, length: number) => ({ length, getChannelData: () => ({ set() {} }) }),
    createBufferSource: () => {
      const s: any = node({ playbackRate: param(), loop: false, buffer: null });
      s.start = (t: number) => { ctx.started.push({ t, source: s, at: ctx.currentTime }); };
      s.stop = (t = ctx.currentTime) => (s.stopAt = t);
      return s;
    },
  };
  return ctx;
}
const QUIET = { listener: { x: -104, z: 0, yaw: 0 }, hour: 10, weekday: 'Monday', wetness: 0, snowCover: 0, surfaceAt: () => 'cobbles' as const };

// A: the first update of StreetSound
{
  const ctx = standInContext();
  const sound: any = new S.StreetSound(ctx, {} as any);
  const before = [...sound.nextCallAt];
  ctx.currentTime = 1 / 60;
  sound.update({ ...QUIET, emitters: [] });
  const after = [...sound.nextCallAt];
  console.log('A: BACKGROUND next call before first update:', before.map((v: number) => v.toFixed(1)).join(' '));
  console.log('A: after the first update (now = 0.017):     ', after.map((v: number) => v.toFixed(1)).join(' '));
  // average first event time over seeds cannot vary (fixed seed); report how many were pushed later
  console.log('A: pushed later:', after.filter((v: number, i: number) => v > before[i] + 1e-9 && S.BACKGROUND[i].every).length, 'of', S.BACKGROUND.filter((b) => b.every).length);
}

// C: packed street: how many tyre loops are started over 10 s, and how many cut
{
  const ctx = standInContext();
  const sound: any = new S.StreetSound(ctx, {} as any);
  const emitters = Array.from({ length: 40 }, (_, i) => ({ key: {}, kind: (i % 5 === 4 ? 'bicycle' : 'cart') as any, x: -104 + 3 + i, z: (i % 7) - 3, speedMps: 1.2 + (i % 4) }));
  let loopStarts = 0, n0 = 0;
  for (let i = 0; i < 600; i++) {
    ctx.currentTime += 1 / 60;
    sound.update({ ...QUIET, emitters, dog: { strength: 1, pan: 0.3 }, snort: { strength: 1, pan: -0.3 } });
  }
  const loops = ctx.started.filter((s: any) => s.source.loop);
  const carts = emitters.filter((e) => e.kind === 'cart').length;
  console.log('C: packed street, 10 s:', carts, 'carts,', loops.length, 'loop sources started,', ctx.started.length, 'sources in all; loops stopped early:', loops.filter((s: any) => s.source.stopAt !== undefined).length);
  // per-second loop starts in the last 5 s
  console.log('C: loop starts in the last 5 s:', loops.filter((s: any) => s.at > 5).length);
}
// C2: a moderately busy street: 6 carts within 20 m
{
  const ctx = standInContext();
  const sound: any = new S.StreetSound(ctx, {} as any);
  const emitters = Array.from({ length: 6 }, (_, i) => ({ key: {}, kind: 'cart' as any, x: -104 + 3 + 3 * i, z: (i % 3) - 1, speedMps: 2.5 + 0.1 * i }));
  for (let i = 0; i < 600; i++) { ctx.currentTime += 1 / 60; sound.update({ ...QUIET, emitters }); }
  const loops = ctx.started.filter((s: any) => s.source.loop);
  console.log('C2: 6 carts, 10 s: loop sources started', loops.length, '(6 tyres + farCarts expected = 7); stopped early', loops.filter((s: any) => s.source.stopAt !== undefined).length, 'all sources', ctx.started.length);
}
