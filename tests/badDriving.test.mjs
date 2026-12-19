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
  rearSlip: 0,
  hornFired: false,
  sheepPanicIntensity: 0,
  badDrivingMomentum: 0,
  ...over,
});

const SURFACE_WORDS = /carriageway|\broad\b|gravel|shingle|macadam|cobble|tarmac|street/i;

test('U-061: wheelspin on grass or mud at 5-15 mph is offroad, never skid', () => {
  for (const surface of ['grass', 'mud']) {
    for (let mph = 5; mph <= 15; mph += 0.5) {
      const r = classifyBadDriving(base({ surface, speedMph: mph, speedMps: mph * MPH, rearSlip: 0.65 }));
      assert.notEqual(r, 'skid', `${surface} ${mph} mph`);
      if (mph * MPH > 3.2) assert.equal(r, 'offroad', `${surface} ${mph} mph`);
    }
  }
});

test('U-061: the old gap (3.2-3.5 m/s on grass with slip) now speaks offroad', () => {
  assert.equal(classifyBadDriving(base({ surface: 'grass', speedMps: 3.35, speedMph: 7.5, rearSlip: 0.5 })), 'offroad');
  // no slip and under 3.5 m/s on grass: still quiet, as before
  assert.equal(classifyBadDriving(base({ surface: 'grass', speedMps: 3.35, speedMph: 7.5, rearSlip: 0.1 })), null);
});

test('U-061: on hard ground a slide still earns the skid pool', () => {
  for (const surface of ['macadam', 'gravel', 'cobbles']) {
    assert.equal(classifyBadDriving(base({ surface, speedMps: 5, speedMph: 11, rearSlip: 0.6 })), 'skid', surface);
  }
  assert.equal(classifyBadDriving(base({ surface: 'macadam', speedMps: 5, speedMph: 11, rearSlip: 0.2 })), null);
});

test('U-061: rank kept: impact over speeding over offroad over horn', () => {
  assert.equal(classifyBadDriving(base({ impactStrength: 0.5, surface: 'grass', rearSlip: 0.7 })), 'impact');
  assert.equal(classifyBadDriving(base({ speedMph: 25, speedMps: 25 * MPH, surface: 'grass' })), 'speeding');
  assert.equal(classifyBadDriving(base({ trialMode: 'race', speedMph: 25, speedMps: 25 * MPH, surface: 'grass' })), 'offroad');
  assert.equal(classifyBadDriving(base({ surface: 'grass', speedMph: 10, speedMps: 10 * MPH, rearSlip: 0.7, hornFired: true })), 'offroad');
  assert.equal(classifyBadDriving(base({ hornFired: true })), 'hornSpam');
  assert.equal(classifyBadDriving(base({ nearestCrowdDist: 40, surface: 'grass', rearSlip: 0.7 })), null);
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
