// U-061: a slide on grass or mud earns the off-road warning, never the skid pool; on hard
// ground the skid pool still fires. Rules read from src/sim/badDriving.ts, the table the
// viewport uses; the line checks read the pools the game speaks from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyBadDriving } from '../src/sim/badDriving.ts';
import { pickScoldingLine } from '../src/sim/streetVoices.ts';
import { pickPassengerRideLine } from '../src/sim/passengers.ts';

const MPH = 0.44704;
const base = (over) => ({
  impactStrength: 0,
  trialMode: 'pre-race',
  nearestCrowdDist: 12,
  speedMph: 7,
  speedMps: 7 * MPH,
  surface: 'macadam',
  tyreSlip: 0,
  hornFired: false,
  sheepPanicIntensity: 0,
  badDrivingMomentum: 0,
  ...over,
});

const SURFACE_WORDS = /carriageway|\broad\b|gravel|shingle|macadam|cobble|tarmac|street/i;

test('U-061: wheelspin on grass or mud at 5-15 mph is offroad, never skid', () => {
  for (const surface of ['grass', 'mud']) {
    for (let mph = 5; mph <= 15; mph += 0.5) {
      const r = classifyBadDriving(base({ surface, speedMph: mph, speedMps: mph * MPH, tyreSlip: 0.65 }));
      assert.notEqual(r, 'skid', `${surface} ${mph} mph`);
      if (mph * MPH > 3.2) assert.equal(r, 'offroad', `${surface} ${mph} mph`);
    }
  }
});

test('U-061: the old gap (3.2-3.5 m/s on grass with slip) now speaks offroad', () => {
  assert.equal(classifyBadDriving(base({ surface: 'grass', speedMps: 3.35, speedMph: 7.5, tyreSlip: 0.5 })), 'offroad');
  // no slip and under 3.5 m/s on grass: still quiet, as before
  assert.equal(classifyBadDriving(base({ surface: 'grass', speedMps: 3.35, speedMph: 7.5, tyreSlip: 0.1 })), null);
});

test('U-061: on hard ground a slide still earns the skid pool', () => {
  for (const surface of ['macadam', 'gravel', 'cobbles']) {
    assert.equal(classifyBadDriving(base({ surface, speedMps: 5, speedMph: 11, tyreSlip: 0.6 })), 'skid', surface);
  }
  assert.equal(classifyBadDriving(base({ surface: 'macadam', speedMps: 5, speedMph: 11, tyreSlip: 0.2 })), null);
});

test('U-061: rank kept: impact over speeding over offroad over horn', () => {
  assert.equal(classifyBadDriving(base({ impactStrength: 0.5, surface: 'grass', tyreSlip: 0.7 })), 'impact');
  assert.equal(classifyBadDriving(base({ speedMph: 25, speedMps: 25 * MPH, surface: 'grass' })), 'speeding');
  assert.equal(classifyBadDriving(base({ trialMode: 'race', speedMph: 25, speedMps: 25 * MPH, surface: 'grass' })), 'offroad');
  assert.equal(classifyBadDriving(base({ surface: 'grass', speedMph: 10, speedMps: 10 * MPH, tyreSlip: 0.7, hornFired: true })), 'offroad');
  assert.equal(classifyBadDriving(base({ hornFired: true })), 'hornSpam');
  assert.equal(classifyBadDriving(base({ nearestCrowdDist: 40, surface: 'grass', tyreSlip: 0.7 })), null);
});

test('U-061: no skid line, street or passenger, names a road surface or street', () => {
  for (let i = 0; i < 40; i++) {
    const e = pickScoldingLine('skid', i);
    assert.doesNotMatch(e.text, SURFACE_WORDS, `street skid line: ${e.text}`);
  }
  const state = { speedMps: 5, speedMph: 11 };
  for (const id of ['mechanic', 'sheep', 'lady', 'schoolboy', 'captain']) {
    for (let i = 0; i < 8; i++) {
      const line = pickPassengerRideLine(id, 'skid', i, state, 'standard');
      assert.doesNotMatch(line, SURFACE_WORDS, `${id} skid line: ${line}`);
    }
  }
});

test('U-061: the viewport takes its warning from classifyBadDriving', () => {
  const src = readFileSync(new URL('../src/components/OamaruViewport.tsx', import.meta.url), 'utf8');
  assert.match(src, /const badReason: BadDrivingReason \| null = classifyBadDriving\(/);
  assert.doesNotMatch(src, /badReason = 'skid'/);
});

test('C-129: lines whose trigger is no object in sight name none', () => {
  // `offroad` fires on dry grass as well as in mud; Baa-bara's `race_pressure` fires late in the Race whenever the
  // player is among the first three, with or without a cask or a rival near: a line may warn of them, not say they are there.
  for (let i = 0; i < 20; i++) assert.doesNotMatch(pickScoldingLine('offroad', i).text, /\b(that|this|the|soft) mud\b/i);
  for (let i = 0; i < 20; i++) {
    const line = pickPassengerRideLine('sheep', 'race_pressure', i, { speedMps: 9, speedMph: 20 }, 'standard', 'race');
    assert.doesNotMatch(line, /\b(that|those|just shed|burgundy|dodging)\b/i, line);
  }
});
