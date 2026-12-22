// C-097 part 1: the generated Model T engine and bulb horn, measured on the loops themselves. The whole audio graph
// (cross-fade, load filter, gains) is rendered and measured in Chromium by tests/smoke.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureVoice } from './voiceAnalysis.mjs';

const V = await import('../src/sim/engineVoice.ts');
const SR = V.VOICE_SAMPLE_RATE;

test('C-097 engine loops: exhaust note near 120 Hz, mechanism in 500-2000 Hz, no seam, same every time', () => {
  for (const layer of V.ENGINE_LAYERS) {
    const [exhaust, mechanism] = V.renderEngineLayer(layer);
    assert.equal(exhaust.length, mechanism.length);
    assert.ok(Math.abs(exhaust.length / SR - (layer.cycles * 120) / layer.rpm) < 1e-3, 'whole engine cycles');
    const ex = measureVoice(exhaust, SR);
    const me = measureVoice(mechanism, SR);
    assert.ok(ex.toneHz > 95 && ex.toneHz < 260, `${layer.rpm} rpm exhaust tone ${ex.toneHz.toFixed(0)} Hz`);
    assert.ok(ex.share(80, 500) > 0.6, `${layer.rpm} rpm exhaust body ${ex.share(80, 500).toFixed(2)}`);
    assert.ok(me.share(500, 2000) > 0.7, `${layer.rpm} rpm mechanism band ${me.share(500, 2000).toFixed(2)}`);
    for (const loop of [exhaust, mechanism]) {
      let step = 0;
      for (let i = 1; i < loop.length; i++) step = Math.max(step, Math.abs(loop[i] - loop[i - 1]));
      assert.ok(Math.abs(loop[0] - loop[loop.length - 1]) <= step, `${layer.rpm} rpm loop clicks at the seam`);
    }
    assert.deepEqual(V.renderEngineLayer(layer)[0].slice(0, 500), exhaust.slice(0, 500));
  }
  const cruise = measureVoice(V.renderEngineLayer(V.ENGINE_LAYERS[1])[0], SR);
  assert.ok(cruise.toneHz > 110 && cruise.toneHz < 135, `cruise tone ${cruise.toneHz.toFixed(0)} Hz, target 120`);
});

test('C-097 idle lopes, flat out runs even', () => {
  // Spread of the energy from one firing to the next.
  const unevenness = ({ rpm, ...rest }) => {
    const [exhaust] = V.renderEngineLayer({ rpm, ...rest });
    const gap = (30 / rpm) * SR;
    const e = [];
    for (let k = 0; (k + 1) * gap < exhaust.length; k++) {
      let s = 0;
      for (let i = Math.round(k * gap); i < (k + 1) * gap; i++) s += exhaust[i] ** 2;
      e.push(Math.sqrt(s));
    }
    const mean = e.reduce((a, b) => a + b) / e.length;
    return Math.sqrt(e.reduce((a, b) => a + (b - mean) ** 2, 0) / e.length) / mean;
  };
  const idle = unevenness(V.ENGINE_LAYERS[0]);
  const flat = unevenness(V.ENGINE_LAYERS[2]);
  assert.ok(idle > 1.5 * flat, `idle ${idle.toFixed(2)} vs flat out ${flat.toFixed(2)}`);
});

test('C-097 targets: loops stay in step with the crank, load opens the exhaust, only a held drum whines', () => {
  for (const rpm of [180, 520, 700, 950, 1300, 1700, 2100]) {
    const t = V.engineVoiceTargets({ rpm, throttle: 0.3, gear: 'HIGH' });
    assert.ok(Math.abs(t.weights.reduce((a, b) => a + b) - 1) < 1e-9, `weights at ${rpm}`);
    const turns = t.rates.map((r, i) => r * V.ENGINE_LAYERS[i].rpm);
    assert.ok(turns.every((x) => Math.abs(x - turns[0]) < 1e-6), `loops out of step at ${rpm}`);
    assert.equal(t.whine, 0);
  }
  const shut = V.engineVoiceTargets({ rpm: 900, throttle: 0, gear: 'N' });
  const open = V.engineVoiceTargets({ rpm: 900, throttle: 1, gear: 'N' });
  assert.ok(open.exhaustCutoffHz > 2 * shut.exhaustCutoffHz && open.exhaust > shut.exhaust && open.level > shut.level);
  const low = V.engineVoiceTargets({ rpm: 900, throttle: 0.4, gear: 'LOW' });
  const rev = V.engineVoiceTargets({ rpm: 900, throttle: 0.4, gear: 'REV' });
  assert.equal(low.whineHz, 21 * 15);
  assert.equal(rev.whineHz, 30 * 15);
  assert.ok(low.whine > 0 && low.whine < 0.08);
});

test('C-097 bulb horn: three different squeezes of a reed near 310 Hz, ending in silence', () => {
  assert.ok(V.BULB_HORN_SQUEEZES.length >= 3);
  for (const squeeze of V.BULB_HORN_SQUEEZES) {
    const horn = V.renderBulbHorn(squeeze);
    const m = measureVoice(horn, SR);
    assert.ok(Math.abs(m.peak - 1) < 1e-6);
    assert.ok(Math.abs(m.toneHz - squeeze.hz) < 0.12 * squeeze.hz, `reed at ${m.toneHz.toFixed(0)} Hz, wanted ${squeeze.hz}`);
    assert.ok(m.share(500, 3000) > 0.35, `brass ${m.share(500, 3000).toFixed(2)}`);
    assert.ok(Math.abs(horn[horn.length - 1]) < 0.02, 'cut off');
  }
});
