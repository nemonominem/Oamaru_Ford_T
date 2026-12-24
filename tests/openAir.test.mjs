// C-153: the sea, the gulls and dogs out of sight, and the rule that keeps a spoken line from coming twice running, in
// plain Node: the generated samples, the tables, the search for water and the scheduling, with a stand-in audio context
// that only keeps count. The real graph is rendered and measured in Chromium by tests/smoke.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const A = await import('../src/sim/openAirSounds.ts');
const Y = await import('../src/sim/openAirSynth.ts');
const { resonate, VOICE_SAMPLE_RATE: SR } = await import('../src/sim/soundSynth.ts');
const { variedLine, forgetLines } = await import('../src/sim/linePools.ts');
const V = await import('../src/sim/streetVoices.ts');

// The game's coast, as terrain.ts has it: sea east of x = 107, with the timber wharf running out over it.
const coast = (x, z) => (x > 107 && !(x <= 168 && Math.abs(z) <= 7.2) ? 'water' : 'macadam');
const QUAY = { x: 95, z: 30 };
const WHARF = { x: 150, z: 0 };
const THAMES = { x: -104, z: 0 };
const HILL = { x: 95, z: 150 };
const at = (place, more = {}) => ({ listener: { ...place, yaw: 0 }, hour: 12, weekday: 'Wednesday', windMps: 5, raining: false, surfaceAt: coast, ...more });
const airAt = (place, more) => {
  const input = at(place, more);
  return A.airFor(input, A.findWater(input.listener.x, input.listener.z, coast));
};
const call = (name) => A.OPEN_AIR.find((c) => c.name === name);

const peakOf = (samples) => samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rmsOf = (samples) => Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length);
/** Seconds at which the energy of a band is centred. */
function centreOf(samples, hz) {
  const band = resonate(samples, [[hz, 1.5, 1]], SR, false);
  let sum = 0;
  let moment = 0;
  band.forEach((v, i) => {
    sum += v * v;
    moment += v * v * i;
  });
  return moment / sum / SR;
}
/** Hz, from how often the wave crosses zero. */
const pitchOf = (samples) => {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 !== samples[i] < 0) crossings++;
  return (crossings / 2) * (SR / samples.length);
};
/** Separate sounds in a buffer: stretches louder than a tenth of the peak, parted by at least `gapS` of quiet. */
function notesIn(samples, gapS = 0.03) {
  const top = peakOf(samples);
  let notes = 0;
  let quiet = Infinity;
  for (const v of samples) {
    if (Math.abs(v) > top * 0.1) {
      if (quiet > gapS * SR) notes++;
      quiet = 0;
    } else quiet++;
  }
  return notes;
}

/** Counts what plays; `advance` moves its clock. */
function standInContext() {
  const param = () => {
    const p = { value: 0, setValueAtTime: (v) => ((p.value = v), p), setTargetAtTime: (v) => ((p.value = v), p), cancelScheduledValues: () => p };
    return p;
  };
  const node = (more) => ({ connect(to) { this.to = to; }, disconnect() {}, ...more });
  const made = [];
  const ctx = {
    currentTime: 0,
    started: [],
    made,
    createGain: () => node({ gain: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createBuffer: (_, length) => {
      const buffer = { length, n: made.length, getChannelData: () => ({ set() {} }) };
      made.push(buffer);
      return buffer;
    },
    createBufferSource: () => {
      const s = node({ playbackRate: param(), loop: false, buffer: null });
      s.playbackRate.value = 1;
      s.start = (t) => ctx.started.push({ t, s, secs: s.buffer.length / SR / s.playbackRate.value, at: ctx.currentTime });
      s.stop = () => {};
      return s;
    },
  };
  return ctx;
}

/** Run a place for `seconds`; every sound started, with the call it came from. */
function run(input, seconds, each) {
  const ctx = standInContext();
  const air = new A.OpenAir(ctx, {});
  // Buffers are made sound by sound, variant by variant: which sound and variant a buffer is.
  const which = [];
  for (const [id, spec] of Object.entries(A.OPEN_AIR_SOUNDS)) for (let v = 0; v < spec.variants; v++) which.push({ id, variant: v });
  let most = 0;
  for (let t = 0; t < seconds; t += 1 / 30) {
    ctx.currentTime = t;
    air.update(typeof input === 'function' ? input(t) : input);
    most = Math.max(most, air.playing().length);
    each?.(air, ctx, t);
  }
  const started = ctx.started.map((e) => {
    const gain = e.s.to;
    const filter = gain.to;
    const panner = filter.to;
    return { ...which[e.s.buffer.n], t: e.t, secs: e.secs, at: e.at, loud: gain.gain.value, cutoff: filter.frequency.value, pan: panner.pan.value, loop: e.s.loop };
  });
  return { started, most, by: (id) => started.filter((e) => e.id === id) };
}

test('C-153 every sound is generated clean, and no two variants are alike', () => {
  for (const [id, spec] of Object.entries(A.OPEN_AIR_SOUNDS)) {
    const all = Array.from({ length: spec.variants }, (_, v) => spec.render(v));
    all.forEach((samples, v) => {
      assert.ok(samples.every(Number.isFinite), `${id} ${v}`);
      assert.deepEqual(Array.from(spec.render(v).slice(0, 400)), Array.from(samples.slice(0, 400)), `${id} ${v} is the same every time`);
      if (spec.loop) {
        assert.ok(Math.abs(rmsOf(samples) - 0.2) < 1e-3, `${id} rms`);
        const n = samples.length;
        const step = (i) => Math.abs(samples[(i + n) % n] - samples[(i - 1 + n) % n]);
        const around = Math.max(...Array.from({ length: 200 }, (_, k) => step(k - 100 === 0 ? 1 : k - 100)));
        assert.ok(step(0) <= around * 1.5 + 1e-6, `${id} seam`);
      } else {
        assert.ok(Math.abs(peakOf(samples) - 1) < 1e-3, `${id} ${v} peak`);
        assert.ok(Math.abs(samples[0]) < 0.05 && Math.abs(samples[samples.length - 1]) < 0.05, `${id} ${v} starts and ends near nothing`);
      }
      for (let w = 0; w < v; w++) assert.ok(all[w].length !== samples.length || all[w].some((x, i) => x !== samples[i]), `${id} ${w} and ${v} differ`);
    });
  }
});

test('C-153 a wave gathers low, breaks, then runs up the shingle; water on the piles is short', () => {
  for (let v = 0; v < 4; v++) {
    const wave = Y.renderBreaker(v);
    const low = centreOf(wave, 110);
    const high = centreOf(wave, 3400);
    assert.ok(high - low > 0.5, `breaker ${v}: the hiss of the run-up comes ${(high - low).toFixed(2)} s after the rumble`);
    assert.ok(wave.length / SR > 5, 'a breaker takes its time');
    // Quiet at both ends, loud in the middle: an event, not a level.
    const third = Math.floor(wave.length / 6);
    assert.ok(rmsOf(wave.slice(0, third)) < 0.5 * rmsOf(wave.slice(third, 3 * third)), `breaker ${v} builds`);
    assert.ok(rmsOf(wave.slice(5 * third)) < 0.5 * rmsOf(wave.slice(third, 3 * third)), `breaker ${v} dies away`);
    const lap = Y.renderLap(v);
    assert.ok(lap.length / SR < 2, 'a lap is short');
    // It closes by itself: the last fifth is far quieter than the slap that opens it.
    const fifth = Math.floor(lap.length / 5);
    assert.ok(rmsOf(lap.slice(4 * fifth)) < 0.12 * rmsOf(lap.slice(0, fifth)), `lap ${v} is cut off: ${(rmsOf(lap.slice(4 * fifth)) / rmsOf(lap.slice(0, fifth))).toFixed(2)}`);
  }
});

test('C-153 gulls call in runs of notes, mew or cry alarm; the howl is long and low, the whistle short and pure', () => {
  const kinds = Y.GULL_CALLS.map((kind, v) => ({ kind, notes: notesIn(Y.renderGull(v)), secs: Y.renderGull(v).length / SR }));
  for (const k of kinds.filter((x) => x.kind === 'long call')) assert.ok(k.notes >= 5 && k.secs > 1.8, `long call: ${k.notes} notes in ${k.secs.toFixed(1)} s`);
  for (const k of kinds.filter((x) => x.kind === 'mew')) assert.ok(k.notes === 1 && k.secs < 1, `mew: ${k.notes} note`);
  for (const k of kinds.filter((x) => x.kind === 'alarm')) assert.ok(k.notes === 4, `alarm: ${k.notes} notes`);
  for (let v = 0; v < 3; v++) {
    const howl = Y.renderHowl(v);
    assert.ok(howl.length / SR >= 2 && notesIn(howl, 0.1) === 1, `howl ${v} is one long note`);
    const whistle = Y.renderWhistle(v);
    const hz = pitchOf(whistle);
    assert.ok(whistle.length / SR < 1 && hz > 1300 && hz < 3200, `whistle ${v} at ${hz.toFixed(0)} Hz`);
  }
  assert.deepEqual([0, 1, 2].map((v) => notesIn(Y.renderWhistle(v))), [1, 2, 3], 'one call, two notes, three pips');
  assert.deepEqual([0, 1, 2].map((v) => notesIn(Y.renderSteamWhistle(v), 0.2)), [1, 2, 3], "the steamer's whistle: one long blast, a long and a short, three short");
  const blast = Y.renderSteamWhistle(0);
  assert.ok(blast.length / SR > 3 && pitchOf(blast) < 1500, `a long low blast, ${pitchOf(blast).toFixed(0)} Hz by its crossings`);
});

test('C-153 the sea is found where the water is', () => {
  const quay = A.findWater(QUAY.x, QUAY.z, coast);
  assert.ok(Math.abs(quay.distM - 12) < 1, `the quay is 12 m from the water, found ${quay.distM}`);
  assert.ok(quay.dirX > 0.95 && Math.abs(quay.dirZ) < 0.3 && quay.around < 0.6, JSON.stringify(quay));
  const wharf = A.findWater(WHARF.x, WHARF.z, coast);
  assert.ok(wharf.distM <= 8 && wharf.around > 0.6, `on the wharf the water is all round: ${JSON.stringify(wharf)}`);
  const thames = A.findWater(THAMES.x, THAMES.z, coast).distM;
  assert.ok(thames > 205 && thames < 235, `Thames Street is 211 m from the water, found ${thames}`);
  assert.equal(A.findWater(-400, 0, coast).distM, Infinity);
  // The sea lies east: on the left facing one way, on the right facing the other, on neither side out on the wharf.
  const facing = (yaw) => A.airFor(at(QUAY, { listener: { ...QUAY, yaw } }), quay).sea.pan;
  assert.ok(Math.abs(facing(0) + facing(Math.PI)) < 1e-9 && Math.abs(facing(0)) > 0.9);
  assert.ok(Math.abs(airAt(WHARF).sea.pan) < Math.abs(facing(0)) * 0.7);
});

test('C-153 the table: the sea by distance and wind, gulls by daylight and rain, dogs by hour and place', () => {
  const sea = call('the sea, far');
  const wave = call('a wave breaking');
  const lap = call('water on the piles');
  const gull = call('a gull');
  for (const c of [sea, wave]) {
    assert.ok(c.level(airAt(QUAY)) > 8 * c.level(airAt(THAMES)), `${c.name}: far louder on the quay than in Thames Street`);
    assert.ok(c.level(airAt(THAMES)) < 0.02, `${c.name} is faint in Thames Street`);
    assert.equal(c.level(airAt({ x: -400, z: 0 })), 0);
    assert.ok(c.level(airAt(QUAY, { windMps: 14 })) > 1.5 * c.level(airAt(QUAY, { windMps: 0 })), `${c.name} rises with the wind`);
    assert.ok(c.cutoffHz(airAt(QUAY)) > 2 * c.cutoffHz(airAt(THAMES)), `${c.name} is duller from far`);
  }
  assert.ok(lap.level(airAt(WHARF)) > 0.05 && lap.level(airAt({ x: 55, z: 0 })) === 0, 'laps only by the water');
  assert.ok(lap.level(airAt(QUAY)) > 0.05 && lap.level(airAt(HILL)) === 0, 'laps on the quay, none on the hill road: no piles there');
  assert.ok(wave.level(airAt(HILL)) > 0.1, 'the hill road hears the breakers from below');
  assert.equal(gull.chance(airAt(WHARF, { hour: 17.5, sun: 0 })), 0, 'no gulls after a winter sunset, whatever the clock says');
  assert.equal(gull.chance(airAt(WHARF, { hour: 1 })), 0);
  assert.ok(gull.chance(airAt(WHARF)) > 0.8 && gull.chance(airAt(WHARF, { raining: true })) < 0.4);
  assert.ok(gull.chance(airAt(THAMES)) > 0.1 && gull.chance(airAt(THAMES)) < 0.4, 'a few gulls are carried up to Thames Street');
  assert.ok(gull.level(airAt(WHARF)) > 3 * gull.level(airAt(THAMES)));
  const howl = call('a dog howling');
  assert.equal(howl.chance(airAt(HILL)), 0);
  assert.ok(howl.chance(airAt(HILL, { hour: 1 })) > 0.5);
  const whistle = call("a shepherd's whistle");
  assert.ok(whistle.chance(airAt(HILL, { hour: 10 })) > 0.7);
  assert.equal(whistle.chance(airAt(THAMES, { hour: 10 })), 0);
  assert.equal(whistle.chance(airAt(HILL, { hour: 1 })), 0);
  assert.ok(whistle.chance(airAt(HILL, { hour: 10, weekday: 'Sunday' })) < 0.3, 'little work on the hill on a Sunday');
  // The moored steamer: her hawsers only alongside, her whistle over the whole town, duller with distance.
  const creak = call('hawsers creaking');
  const steamer = call("the steamer's whistle");
  const ALONGSIDE = { x: 148, z: -5 };
  assert.ok(creak.level(airAt(ALONGSIDE)) > 0.04 && creak.level(airAt(QUAY)) === 0 && creak.level(airAt(THAMES)) === 0, 'hawsers are heard only beside the ship');
  assert.ok(steamer.level(airAt(THAMES)) > 0.03 && steamer.level(airAt(ALONGSIDE)) > 1.5 * steamer.level(airAt(THAMES)), 'her whistle carries to Thames Street');
  assert.ok(steamer.cutoffHz(airAt(ALONGSIDE)) > 2 * steamer.cutoffHz(airAt(THAMES)));
  assert.ok(steamer.every[0] >= 120, 'a ship does not whistle every half minute');
  // On the quay road facing yaw 0 the ship lies on the same side as the sea.
  assert.ok(Math.sign(airAt(QUAY).ship.pan) === Math.sign(airAt(QUAY).sea.pan));
  // Every call that follows another exists, and every level stays far below full scale.
  for (const c of A.OPEN_AIR) {
    if (c.then) assert.ok(call(c.then) && !call(c.then).every, `${c.name} then ${c.then}`);
    for (const place of [QUAY, WHARF, THAMES, HILL]) assert.ok(c.level(airAt(place, { windMps: 30 })) <= 0.3, `${c.name} level`);
  }
});

test('C-153 ten minutes on the quay: waves every several seconds, laps between, gulls, never the same twice running', () => {
  const { by, most, started } = run(at(QUAY), 600);
  const gaps = (id) => by(id).slice(1).map((e, i) => e.t - by(id)[i].t);
  assert.ok(by('breaker').length >= 45 && by('breaker').length <= 95, `${by('breaker').length} breakers`);
  assert.ok(Math.min(...gaps('breaker')) >= 6.4, 'breakers come several seconds apart');
  assert.ok(by('lap').length >= 130, `${by('lap').length} laps`);
  assert.ok(by('gull').length >= 35, `${by('gull').length} gulls`);
  assert.equal(by('surfBed').length, 1);
  assert.ok(by('surfBed')[0].loop);
  assert.equal(by('howl').length + by('whistle').length + by('farBark').length, 0);
  assert.ok(by('steamWhistle').length >= 1 && by('steamWhistle').length <= 4, `${by('steamWhistle').length} steamer's whistles in ten minutes`);
  assert.equal(by('creak').length, 0, 'no hawsers 60 m from the ship');
  assert.ok(most <= A.OPEN_AIR_LIMIT + 1, `${most} at once`);
  for (const id of Object.keys(A.OPEN_AIR_SOUNDS)) {
    const order = by(id).map((e) => e.variant);
    assert.ok(order.every((v, i) => i === 0 || v !== order[i - 1] || A.OPEN_AIR_SOUNDS[id].variants === 1), `${id} never the same twice running`);
    if (order.length > 40) assert.equal(new Set(order).size, A.OPEN_AIR_SOUNDS[id].variants, `${id}: every variant is used`);
  }
  // The sea is on the driver's left there (facing yaw 0), the laps with it.
  assert.ok(by('breaker').every((e) => e.pan < -0.3) && by('lap').every((e) => e.pan < -0.5));
  assert.ok(started.every((e) => e.loop || (e.loud >= 0.002 && e.loud < 0.3 && Math.abs(e.pan) <= 0.95)));
});

test('C-153 places and hours: no laps in Thames Street, no gulls at night, a howl on the hill, a whistle and its dog by day', () => {
  const thames = run(at(THAMES), 600);
  assert.equal(thames.by('lap').length, 0);
  assert.ok(thames.by('gull').length >= 3 && thames.by('gull').length < 30, `${thames.by('gull').length} gulls in Thames Street`);
  assert.ok(thames.by('gull').every((e) => e.loud < 0.03 && e.cutoff < 3000), 'far gulls are faint and dull');

  const night = run(at(HILL, { hour: 1 }), 1200);
  assert.equal(night.by('gull').length + night.by('whistle').length, 0);
  assert.ok(night.by('howl').length >= 3 && night.by('howl').length <= 30, `${night.by('howl').length} howls`);
  assert.ok(night.by('breaker').length > 60, 'the sea does not sleep');

  const day = run(at(HILL, { hour: 10 }), 1200);
  assert.equal(day.by('howl').length, 0);
  assert.ok(day.by('whistle').length >= 8, `${day.by('whistle').length} whistles`);
  const barks = day.by('farBark');
  assert.ok(barks.length >= 6, `${barks.length} barks from the working dog`);
  for (const bark of barks) {
    // Each bark follows a whistle (or another bark of the run) from the same side.
    const before = day.started.filter((e) => (e.id === 'whistle' || e.id === 'farBark') && e.t < bark.t && bark.t - (e.t + e.secs) < 1.75);
    assert.ok(before.some((e) => Math.abs(e.pan - bark.pan) < 1e-9), `bark at ${bark.t.toFixed(1)} follows its whistle`);
  }
});

test('C-153 a dog barking at the car is answered from the other side, after a moment, and not every time', () => {
  const quiet = run(at(THAMES), 300);
  assert.equal(quiet.by('farBark').length, 0, 'no answer without a dog');
  const barking = (t) => at(THAMES, { dog: { strength: t > 20 && t < 80 ? 0.6 : 0, pan: 0.7 } });
  const { by } = run(barking, 300);
  const barks = by('farBark');
  assert.ok(barks.length >= 4 && barks.length <= 24, `${barks.length} answering barks in a minute of barking`);
  assert.ok(barks.every((e) => e.t >= 21.1 && e.at < 80 && e.pan < -0.35 && e.cutoff < 2000 && e.loud < 0.05), 'late, from the other side, dull and faint');
  // Runs of two to four, then a rest of ten seconds or more.
  const runs = [];
  for (const b of barks) {
    if (runs.length && b.at === runs[runs.length - 1][0].at) runs[runs.length - 1].push(b);
    else runs.push([b]);
  }
  assert.ok(runs.every((r) => r.length >= 2 && r.length <= 4), runs.map((r) => r.length).join(','));
  assert.ok(runs.slice(1).every((r, i) => r[0].at - runs[i][0].at >= 10));
  assert.ok(new Set(runs.map((r) => r[0].secs)).size === runs.length || runs.length < 2, 'another dog each time');
});

test('C-153 a stopped clock sounds nothing, and nothing bursts out after a hidden tab', () => {
  const ctx = standInContext();
  const air = new A.OpenAir(ctx, {});
  for (let t = 0; t < 60; t += 1 / 30) {
    ctx.currentTime = t;
    air.update(at(WHARF));
  }
  const before = ctx.started.length;
  for (let i = 0; i < 100; i++) air.update(at(WHARF));
  assert.equal(ctx.started.length, before);
  ctx.currentTime += 900;
  air.update(at(WHARF));
  assert.ok(ctx.started.length - before <= 1, `${ctx.started.length - before} sounds at once after 15 minutes away`);
});

test('varied lines: a pool never gives the line it gave last, whatever its cursor does', () => {
  forgetLines();
  const pool = ['a', 'b', 'c'];
  const said = [];
  // A cursor shared with other pools comes back a multiple of the pool's length later: the same line without the rule.
  for (let cursor = 0; cursor < 300; cursor += 3) said.push(variedLine('test', (c) => pool[c % pool.length], cursor));
  assert.ok(said.every((line, i) => i === 0 || line !== said[i - 1]), said.slice(0, 8).join(' '));
  assert.equal(new Set(said).size, pool.length, 'and it walks through the whole pool, not back and forth between two lines');
  assert.equal(variedLine('other speaker', (c) => pool[c % pool.length], 0), 'a', 'each pool has its own memory');
  assert.equal(variedLine('one line', () => 'only', 0) + variedLine('one line', () => 'only', 1), 'onlyonly', 'a pool of one still speaks');
});

test('varied lines: scolding, the keeper and the street never repeat back to back on a shared cursor', () => {
  forgetLines();
  const reasons = ['impact', 'speeding', 'skid', 'offroad', 'hornSpam', 'livestock'];
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const last = new Map();
  const used = new Map();
  let cursor = 0;
  for (let i = 0; i < 6000; i++) {
    // One cursor for every reason, as OamaruViewport.tsx keeps it, moved on by other speakers in between.
    const reason = reasons[Math.floor(random() * reasons.length)];
    const mode = random() < 0.2 ? 'race' : 'pre-race';
    const line = V.pickScoldingLine(reason, cursor, mode);
    cursor += 1 + Math.floor(random() * 9);
    const key = mode === 'race' && reason === 'speeding' ? 'raceConstable' : reason;
    assert.ok(line.text && line.role, `${reason} gives a line`);
    assert.notEqual(line.text, last.get(key), `${key} repeated itself at pick ${i}`);
    last.set(key, line.text);
    used.set(key, (used.get(key) ?? new Set()).add(line.text));
  }
  for (const [key, lines] of used) assert.ok(lines.size >= 4, `${key}: ${lines.size} different lines heard`);
  for (const kind of ['hold', 'ran']) {
    let before = '';
    for (let c = 0; c < 200; c += kind === 'hold' ? 7 : 6) {
      const line = V.pickCrossingKeeperLine(kind, c);
      assert.notEqual(line, before);
      before = line;
    }
  }
  let before = '';
  for (let c = 0; c < 400; c += 5) {
    const line = V.pickCasualStreetLine(c, c % 2 ? 'race' : 'pre-race').text;
    assert.notEqual(line, before);
    before = line;
  }
});
