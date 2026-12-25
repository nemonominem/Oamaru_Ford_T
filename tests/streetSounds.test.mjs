// C-097 part 2 and C-059: the street's sounds, in plain Node: the generated samples, the tables, the footfalls and the
// limit on voices, with a stand-in audio context that only keeps count. The real graph is rendered and measured in
// Chromium by tests/smoke.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureVoice } from './voiceAnalysis.mjs';

const S = await import('../src/sim/streetSounds.ts');
const { GROUNDS, renderTyres } = await import('../src/sim/streetSoundSynth.ts');
const { VOICE_SAMPLE_RATE: SR } = await import('../src/sim/soundSynth.ts');
const { PIVOT_GAITS, pivotGaitPhase, pivotPhaseOf } = await import('../src/sim/gait.ts');

/** Counts what plays; `advance` moves its clock. */
function standInContext() {
  const live = new Set();
  const param = () => {
    const p = { value: 0, setValueAtTime: (v) => ((p.value = v), p), setTargetAtTime: (v) => ((p.value = v), p), cancelScheduledValues: () => p };
    return p;
  };
  const node = (more) => ({ connect() {}, disconnect() {}, ...more });
  const ctx = {
    currentTime: 0,
    started: [],
    most: 0,
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createBuffer: (_, length) => ({ length, getChannelData: () => ({ set() {} }) }),
    createBufferSource: () => {
      const s = node({ playbackRate: param(), loop: false, buffer: null });
      s.start = (t) => {
        ctx.started.push({ t, source: s });
        live.add({ s, from: t, get to() { return Math.min(s.stopAt ?? Infinity, s.loop ? Infinity : t + s.buffer.length / SR / s.playbackRate.value); } });
      };
      s.stop = (t = ctx.currentTime) => (s.stopAt = t);
      return s;
    },
    advance(dt) {
      ctx.currentTime += dt;
      for (const v of live) if (v.to <= ctx.currentTime) live.delete(v);
      ctx.most = Math.max(ctx.most, [...live].filter((v) => v.from <= ctx.currentTime).length);
    },
    live,
  };
  return ctx;
}

const QUIET = { listener: { x: -104, z: 0, yaw: 0 }, hour: 3, weekday: 'Sunday', wetness: 0, snowCover: 0, surfaceAt: () => 'cobbles' };

test('C-059 every sound is generated clean: heard, no jump at the seam or the end, the same every time', () => {
  for (const [id, spec] of Object.entries(S.STREET_SOUNDS)) {
    for (const ground of spec.byGround ? GROUNDS : ['shingle']) {
      for (let v = 0; v < spec.variants; v++) {
        const name = `${id} ${ground} ${v}`;
        const samples = spec.render(ground, v);
        const m = measureVoice(samples, SR);
        assert.ok(samples.every(Number.isFinite), name);
        if (spec.loop) {
          assert.ok(Math.abs(10 ** (m.rmsDb / 20) - 0.2) < 1e-3, `${name} rms`);
          // The step over the seam is like the steps just around it.
          const n = samples.length;
          const step = (i) => Math.abs(samples[(i + n) % n] - samples[(i - 1 + n) % n]);
          const around = Math.max(...Array.from({ length: 40 }, (_, k) => step(k < 20 ? k - 20 : k - 19)));
          assert.ok(step(0) <= 1.5 * around, `${name} clicks at the seam: ${step(0).toFixed(3)} against ${around.toFixed(3)}`);
        } else {
          assert.ok(Math.abs(m.peak - 1) < 1e-6, `${name} peak ${m.peak}`);
          assert.ok(Math.abs(samples.at(-1)) < 0.02, `${name} is cut off`);
        }
        assert.deepEqual(spec.render(ground, v).slice(0, 400), samples.slice(0, 400), name);
      }
    }
  }
});

test('C-097 the ground is heard: iron rings on setts, knocks on planks, crunches on shingle, thuds in mud', () => {
  // The three hooves of a ground, measured as one.
  const hoof = (g) => measureVoice(Float32Array.from([0, 1, 2].flatMap((v) => [...S.STREET_SOUNDS.hoof.render(g, v)])), SR);
  const tyre = (g) => measureVoice(renderTyres(g), SR);
  assert.ok(hoof('stone').share(700, 6000) > 0.25, `setts ${hoof('stone').share(700, 6000).toFixed(2)}`);
  assert.ok(hoof('timber').share(200, 700) > 0.25, `planks speak on small speakers ${hoof('timber').share(200, 700).toFixed(2)}`);
  for (const g of ['timber', 'soft']) assert.ok(hoof(g).share(20, 700) > 0.8, `${g} ${hoof(g).share(20, 700).toFixed(2)}`);
  assert.ok(tyre('shingle').share(700, 6000) > 0.5, `shingle ${tyre('shingle').share(700, 6000).toFixed(2)}`);
  assert.ok(tyre('timber').share(20, 700) > 0.75, `planks ${tyre('timber').share(20, 700).toFixed(2)}`);
  assert.ok(tyre('soft').share(20, 700) > 0.85, `mud ${tyre('soft').share(20, 700).toFixed(2)}`);
});

test('C-097 footfalls: four beats at a walk, paired beats at a trot, three at a canter, none standing or after a jump', () => {
  assert.equal(S.footfalls(0, 1, 1.4).length, 4);
  const trot = S.footfalls(0.1, 1.1, 3);
  assert.equal(trot.length, 4);
  assert.ok(trot[1].part - trot[0].part < 0.05 && trot[2].part - trot[1].part > 0.4);
  assert.equal(S.footfalls(0, 1, 7).length, 3);
  assert.equal(S.footfalls(2.3, 2.3, 0).length, 0);
  assert.equal(S.footfalls(0, 40, 3).length, 0);
  // Frame by frame gives the same beats as in one piece.
  let beats = 0;
  for (let i = 0; i < 600; i++) beats += S.footfalls(i / 100, (i + 1) / 100, 1.4).length;
  assert.equal(beats, 24);
});

test('C-097 the hooves keep time with the legs: a dray horse is heard as often as gait.ts plants its feet', () => {
  // The horse has been walking for a while when the sound is first switched on, from a phase of its own.
  for (const [speed, hz, seed] of [[1.4, 60, 0], [1.4, 60, 2], [2.7, 60, 1.3], [2.7, 24, 5]]) {
    const ctx = standInContext();
    const sound = new S.StreetSound(ctx, {});
    const horse = {};
    const hooves = [];
    let strides = 0;
    for (let i = 0; i < 6 * hz; i++) {
      const before = pivotPhaseOf(horse) ?? 0;
      const phase = pivotGaitPhase(horse, speed / hz, 1 / hz, PIVOT_GAITS.draughtHorse, 1, seed);
      strides += (phase - (i ? before : seed)) / (2 * Math.PI);
      ctx.advance(1 / hz);
      const n = ctx.started.length;
      sound.update({ ...QUIET, emitters: [{ key: horse, kind: 'horse', x: -100, z: 3, speedMps: speed, phase }] });
      const down = ctx.started.slice(n).filter((s) => !s.source.loop && s.source.buffer.length === Math.round(0.2 * SR));
      hooves.push(...down.map((s) => s.t));
      // Legs swing as sin(phase): a foot is furthest forward, about to take the weight, at 1/4 and 3/4 of a stride.
      if (speed > 1.9 && down.length > 0) {
        const part = (phase / Math.PI) % 1; // twice a stride: 0.5 at either foot
        const frame = (phase - before) / Math.PI;
        assert.ok(part > 0.49 && part < 0.58 + frame, `a hoof is heard at ${part.toFixed(2)} of the leg's swing (seed ${seed}, ${hz} Hz)`);
      }
    }
    assert.ok(Math.abs(hooves.length - 4 * strides) <= 4, `${speed} m/s: ${hooves.length} footfalls in ${strides.toFixed(1)} strides`);
    if (speed < 1.9) {
      // Even beats, however the frames fall.
      const gaps = hooves.slice(5).map((t, i) => t - hooves[i + 4]);
      assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.004, `walk gaps ${Math.min(...gaps).toFixed(3)} to ${Math.max(...gaps).toFixed(3)} s`);
    }
    sound.update({ ...QUIET, emitters: [] });
  }
});

test('C-059 the limit holds in a packed street, and the loudest win', () => {
  const ctx = standInContext();
  const sound = new S.StreetSound(ctx, {});
  const emitters = Array.from({ length: 40 }, (_, i) => ({ key: {}, kind: i % 5 === 4 ? 'bicycle' : 'cart', x: -104 + 3 + i, z: (i % 7) - 3, speedMps: 1.2 + (i % 4) }));
  for (let i = 0; i < 600; i++) {
    ctx.advance(1 / 60);
    for (const e of emitters) if (e.kind === 'bicycle') e.x -= 0.01;
    sound.update({ ...QUIET, hour: 10, weekday: 'Monday', emitters, dog: { strength: 1, pan: 0.3 }, snort: { strength: 1, pan: -0.3 } });
    assert.ok(sound.playing().length <= S.VOICE_LIMIT, `${sound.playing().length} voices`);
  }
  assert.ok(sound.playing().length >= S.VOICE_LIMIT - 2, 'a packed street uses the room there is');
  // A few more sources may be fading out (12 ms) behind the ones that took their place.
  assert.ok(ctx.most <= S.VOICE_LIMIT + 6, `${ctx.most} sources at once`);
  const near = sound.playing().filter((v) => v.id === 'ironTyre');
  assert.ok(near.length > 0 && near.every((v) => v.loud > 0.05), 'the carts heard are the near ones');

  const { stop, start } = S.chooseVoices([{ loud: 0.1 }, { loud: 0.3 }], [{ loud: 0.11 }, { loud: 0.5 }], 2);
  assert.deepEqual([stop, start], [[{ loud: 0.1 }], [{ loud: 0.5 }]]);
  assert.deepEqual(S.chooseVoices([{ loud: 0.1 }], [{ loud: 0.11 }], 1), { stop: [], start: [] }, 'a tie does not cut a sound off');
});

test('C-059 a cyclist rings once on coming up to the car, not when the car catches them up', () => {
  const rings = (cyclist, car) => {
    const ctx = standInContext();
    const sound = new S.StreetSound(ctx, {});
    const e = { key: {}, kind: 'bicycle', x: -104, z: 30, speedMps: 4 };
    const listener = { x: -104, z: 0, yaw: 0 };
    let n = 0;
    for (let i = 0; i < 240; i++) {
      ctx.advance(1 / 60);
      e.z += cyclist / 60;
      listener.z += car / 60;
      sound.update({ ...QUIET, listener, emitters: [e] });
      n = Math.max(n, sound.playing().filter((v) => v.id === 'bicycleBell').length);
    }
    return [n, ctx.started.length];
  };
  assert.equal(rings(-6, 0)[0], 1);
  assert.equal(rings(4, 10)[0], 0);
});

test('C-059 back from a hidden tab: no burst of everything that fell due meanwhile', () => {
  const ctx = standInContext();
  const sound = new S.StreetSound(ctx, {});
  const input = { ...QUIET, listener: { x: 60, z: 0, yaw: 0 }, hour: 10, weekday: 'Monday', emitters: [] };
  for (let i = 0; i < 60; i++) {
    ctx.advance(1 / 60);
    sound.update(input);
  }
  const before = ctx.started.length;
  ctx.advance(300);
  sound.update(input);
  assert.equal(ctx.started.length, before);
});

test('C-059 the driver leaves: carts fall silent, nothing keeps playing', () => {
  const ctx = standInContext();
  const sound = new S.StreetSound(ctx, {});
  const cart = { key: {}, kind: 'cart', x: -100, z: 0, speedMps: 2.8 };
  const run = (secs, input) => {
    for (let i = 0; i < secs * 60; i++) {
      ctx.advance(1 / 60);
      sound.update({ ...QUIET, ...input });
    }
  };
  run(2, { emitters: [cart] });
  assert.ok(sound.playing().some((v) => v.id === 'ironTyre' && v.ground === 'stone'));
  run(1, { emitters: [cart], surfaceAt: () => 'wharf' });
  assert.deepEqual([...new Set(sound.playing().filter((v) => v.id === 'ironTyre').map((v) => v.ground))], ['timber'], 'the road changed under it');
  run(1, { emitters: [{ ...cart, speedMps: 0 }] });
  assert.ok(!sound.playing().some((v) => v.id === 'ironTyre' || v.id === 'hoof'), 'a standing cart is silent');
  const before = ctx.started.length;
  for (let i = 0; i < 100; i++) sound.update({ ...QUIET, hour: 10, weekday: 'Monday', emitters: [cart] });
  assert.equal(ctx.started.length, before, 'nothing starts while the audio clock stands still');
});

test('C-059 the hour and the place: MOOD.md 4.1 and 4.2', () => {
  const r = S.streetRhythm;
  assert.ok(r(10, 'Monday').carts > 0.95 && r(3, 'Monday').carts === 0 && r(3, 'Monday').night === 1);
  assert.ok(r(12.6, 'Monday').work < 0.2 && r(12.6, 'Monday').carts < r(10, 'Monday').carts, 'midday lull');
  assert.ok(r(11, 'Sunday').shops === 0 && r(11, 'Sunday').work === 0 && r(11, 'Sunday').carts <= 0.1);
  assert.ok(r(11, 'Thursday').shops === 1 && r(15, 'Thursday').shops === 0 && r(15, 'Thursday').work === 1, 'half-holiday: shops only');
  assert.ok(r(21, 'Saturday').shops === 1 && r(21, 'Saturday').people > 0.9 && r(21, 'Tuesday').shops === 0);
  assert.deepEqual(r(24, 'Monday'), r(0, 'Monday'));

  const thames = S.placeWeights(-104, -40);
  const wharf = S.placeWeights(140, 0);
  const hill = S.placeWeights(0, 196);
  assert.ok(thames.thames === 1 && thames.harbour === 0 && thames.hill === 0);
  assert.ok(wharf.harbour === 1 && wharf.thames === 0);
  assert.ok(hill.hill === 1 && hill.stores === 0);
  for (const b of S.BACKGROUND) {
    assert.ok(Boolean(b.every) !== S.STREET_SOUNDS[b.sound].loop, `${b.sound}: a loop, or something heard now and then`);
    assert.ok(b.level <= 0.08, `${b.sound} stays behind the street`);
  }
});

test('C-097 the traffic gives the sound its real carts, horses and bicycles, with the phase that moves their legs', async () => {
  await import('./setup-node.mjs');
  const { withTraffic } = await import('./trafficHarness.mjs');
  await withTraffic((traffic) => {
    traffic.setTrialMode('pre-race');
    const drive = (from, secs) => {
      for (let i = 0; i < secs * 60; i++) {
        traffic.beginFrame();
        traffic.update(1 / 60, from + i / 60, 0, false, {
          x: 0, z: 60, yaw: 0, speedMps: 0, vehicle: 'model-t', badDrivingIntensity: 0, hornJustFired: false, surface: 'grass', trialMode: 'pre-race', nightFactor: 0, lapCount: 0,
        });
      }
      return traffic.getSpatialAudioHints(0, 60, 0).street.map((e) => ({ ...e }));
    };
    const before = drive(0, 2);
    const after = drive(2, 0.5);
    const carts = after.filter((e) => e.kind === 'cart');
    assert.equal(carts.length, 4, 'three drays and the brewery dray');
    assert.ok(after.some((e) => e.kind === 'bicycle'));
    assert.ok(!after.some((e) => e.kind === 'horse'), 'the race horse is not in the street before the race');
    for (const c of carts) {
      const was = before.find((e) => e.key === c.key);
      const moved = Math.hypot(c.x - was.x, c.z - was.z);
      const strides = (c.phase - was.phase) / (2 * Math.PI);
      if (c.speedMps > 0.5 && was.speedMps > 0.5) assert.ok(moved > 0.1 && strides > 0.1 && strides < 1, `moved ${moved.toFixed(2)} m in ${strides.toFixed(2)} strides`);
    }
  });
});
