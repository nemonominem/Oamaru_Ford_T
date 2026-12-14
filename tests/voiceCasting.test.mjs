// C-099: voice casting (src/sim/voiceCasting.ts). Pure: no browser, no audio.
// Voice lists mirror what Chrome and the Mac built-in browser report on macOS (14 Dec 2026 run: 180 voices).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { castVoices, castingPool, isNoveltyVoice, isPeriodVoice, voiceGender, CAST_ORDER } = await import(
  '../src/sim/voiceCasting.ts'
);

const v = (name, lang, localService = true) => ({ name, lang, localService });

// Default macOS voices (no downloads): one period male voice (Daniel), novelty and Eloquence voices, US and IN voices.
const MAC_DEFAULT = [
  v('Daniel', 'en-GB'),
  v('Rishi', 'en-IN'),
  v('Veena', 'en-IN'),
  v('Wobble', 'en-US'),
  v('Zarvox', 'en-US'),
  v('Bad News', 'en-US'),
  v('Jester', 'en-US'),
  v('Karen', 'en-AU'),
  v('Moira', 'en-IE'),
  v('Tessa', 'en-ZA'),
  v('Samantha', 'en-US'),
  v('Alex', 'en-US'),
  v('Fred', 'en-US'),
  v('Aaron', 'en-US'),
  v('Nicky', 'en-US'),
  v('Eddy (English (UK))', 'en-GB'),
  v('Reed (English (UK))', 'en-GB'),
  v('Grandpa (English (UK))', 'en-GB'),
  v('Flo (English (UK))', 'en-GB'),
  v('Thomas', 'fr-FR'),
];

// Google Chrome on the same Mac adds its network voices, including a male en-GB one.
const MAC_CHROME = [
  ...MAC_DEFAULT,
  v('Google US English', 'en-US', false),
  v('Google UK English Female', 'en-GB', false),
  v('Google UK English Male', 'en-GB', false),
];

const MALE_ROLES = ['mechanic', 'captain', 'constable', 'dockworker', 'gentleman'];

function assertPeriodClean(cast, label) {
  for (const role of CAST_ORDER) {
    const voice = cast[role];
    assert.ok(voice, `${label}: ${role} has no voice`);
    assert.ok(!isNoveltyVoice(voice), `${label}: ${role} got novelty voice ${voice.name}`);
    assert.ok(isPeriodVoice(voice), `${label}: ${role} got ${voice.name} ${voice.lang}, not en-NZ/AU/GB/IE/Scottish`);
  }
}

test('C-099: novelty, Eloquence and out-of-period voices are classified', () => {
  for (const n of ['Wobble', 'Zarvox', 'Bad News', 'Jester', 'Fred', 'Eddy (English (UK))', 'Reed (English (UK))'])
    assert.ok(isNoveltyVoice(v(n, 'en-US')), n);
  for (const n of ['Daniel', 'Karen', 'Moira', 'Morgan', 'Freddie', 'Google UK English Male'])
    assert.ok(!isNoveltyVoice(v(n, 'en-GB')), n);
  assert.ok(!isPeriodVoice(v('Rishi', 'en-IN')));
  assert.ok(!isPeriodVoice(v('Alex', 'en-US')));
  assert.ok(isPeriodVoice(v('Fiona', 'en-GB-u-sd-gbsct')));
  assert.equal(voiceGender(v('Google UK English Female', 'en-GB')), 'female');
  assert.equal(voiceGender(v('Google UK English Male', 'en-GB')), 'male');
});

test('C-099: default macOS list: no role gets en-IN, en-US or a novelty voice; Arthur is not Rishi', () => {
  const cast = castVoices(MAC_DEFAULT);
  assertPeriodClean(cast, 'mac default');
  assert.deepEqual(
    castingPool(MAC_DEFAULT).map((x) => x.name).sort(),
    ['Daniel', 'Karen', 'Moira']
  );
  // Daniel is the only period male voice: every man's role takes it (pitch and rate split them in audio.ts)
  // rather than dropping to Rishi en-IN, Alex en-US or a woman's voice.
  for (const role of MALE_ROLES) assert.equal(cast[role].name, 'Daniel', role);
  assert.equal(cast.lady.name, 'Karen');
  assert.notEqual(cast.schoolboy.name, cast.lady.name);
});

test('C-099: Mac Chrome list: Arthur and Pike get distinct male period voices', () => {
  const cast = castVoices(MAC_CHROME);
  assertPeriodClean(cast, 'mac chrome');
  assert.notEqual(cast.mechanic.name, cast.captain.name);
  assert.equal(voiceGender(cast.mechanic), 'male');
  assert.equal(voiceGender(cast.captain), 'male');
  assert.equal(cast.lady.name, 'Google UK English Female');
});

test('C-099: Edge on Windows: Arthur takes the NZ voice, Pike the British one', () => {
  const edge = [
    v('Microsoft David - English (United States)', 'en-US'),
    v('Microsoft Mark - English (United States)', 'en-US'),
    v('Microsoft Zira - English (United States)', 'en-US'),
    v('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false),
    v('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB', false),
    v('Microsoft Mitchell Online (Natural) - English (New Zealand)', 'en-NZ', false),
    v('Microsoft Molly Online (Natural) - English (New Zealand)', 'en-NZ', false),
    v('Microsoft William Online (Natural) - English (Australia)', 'en-AU', false),
    v('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN', false),
  ];
  const cast = castVoices(edge);
  assertPeriodClean(cast, 'edge');
  assert.match(cast.mechanic.name, /Mitchell/);
  assert.match(cast.captain.name, /Ryan/);
  assert.match(cast.lady.name, /Sonia/);
  assert.match(cast.schoolboy.name, /Molly/);
  assert.match(cast.constable.name, /William/);
});

test('C-099: with no period voice at all, casting falls back to clean English voices, never novelty', () => {
  const us = [v('Wobble', 'en-US'), v('Alex', 'en-US'), v('Samantha', 'en-US'), v('Rishi', 'en-IN')];
  const cast = castVoices(us);
  for (const role of CAST_ORDER) assert.ok(cast[role] && !isNoveltyVoice(cast[role]), role);
  assert.equal(cast.mechanic.name, 'Alex');
  // Only novelty voices: still cast something rather than stay silent.
  const only = castVoices([v('Wobble', 'en-US')]);
  assert.equal(only.mechanic.name, 'Wobble');
  assert.equal(castVoices([]).mechanic, null);
});
