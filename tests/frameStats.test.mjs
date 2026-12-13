// C-096: the frame-time readout must classify frames against the 60 fps target and the 30 fps floor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameStats, formatFrameStats, isFpsOverlayRequested } from '../src/sim/frameStats.ts';

test('steady 60 Hz frames meet the 60 fps target', () => {
  const s = new FrameStats(120);
  for (let i = 0; i < 300; i += 1) s.push(16.7 + (i % 3) * 0.2, 6);
  const r = s.summary();
  assert.equal(r.frames, 120);
  assert.equal(r.verdict, 'target');
  assert.ok(r.fps > 58 && r.fps < 61, `fps ${r.fps}`);
  assert.equal(r.overTargetShare, 0);
  assert.equal(r.workP95Ms, 6);
});

test('30 Hz frames meet the floor, and 5% stutter at 50 ms falls below it', () => {
  const s = new FrameStats(200);
  for (let i = 0; i < 200; i += 1) s.push(33.3, 20);
  assert.equal(s.summary().verdict, 'floor');
  for (let i = 0; i < 12; i += 1) s.push(50, 45);
  const r = s.summary();
  assert.equal(r.verdict, 'below-floor');
  assert.ok(r.overFloorShare >= 0.05, `overFloorShare ${r.overFloorShare}`);
});

test('reset drops the window, bad samples are ignored, overlay switch and label', () => {
  const s = new FrameStats(10);
  s.push(Number.NaN, 1);
  s.push(-4, 1);
  assert.equal(s.summary().verdict, 'no-data');
  s.push(16, 4);
  s.reset();
  assert.equal(s.summary().frames, 0);
  assert.equal(isFpsOverlayRequested('?fps=1'), true);
  assert.equal(isFpsOverlayRequested('?qa=1'), false);
  s.push(16.6, 5);
  assert.match(formatFrameStats(s.summary()), /^60 fps · p95 16\.6 ms · work 5\.0 ms · 60 ok$/);
});
