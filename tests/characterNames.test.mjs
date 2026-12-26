// No two characters share a name, and every name used in the game has its row (U-080): src/sim/characterNames.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHARACTER_NAMES, REAL_NAMES, nameWords } from '../src/sim/characterNames.ts';
import { COMPANY } from '../src/sim/roster.ts';

const key = (word) => word.toLowerCase().replace(/[^a-z]/g, '');
const known = new Set([...CHARACTER_NAMES.flatMap(nameWords), ...REAL_NAMES].map(key));

/** Words that follow a title without being a name. */
const NOT_NAMES = /^(Mate|Survey) /;

/** The quoted text and the text between tags of every source file, without comments. */
const sources = readdirSync(new URL('../src', import.meta.url), { recursive: true })
  .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('characterNames.ts'))
  .map((file) => {
    const code = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/gm, '$1');
    return { file, code };
  });

function unlisted(pattern) {
  const found = [];
  for (const { file, code } of sources) {
    for (const match of code.matchAll(pattern)) if (!known.has(key(match[1]))) found.push(`${match[1]} (${file})`);
  }
  return found;
}

test('no first name, surname or nickname belongs to two characters', () => {
  const owner = new Map(REAL_NAMES.map((name) => [key(name), 'a real person or firm']));
  for (const row of CHARACTER_NAMES) {
    for (const word of nameWords(row)) {
      assert.ok(!owner.has(key(word)), `${word}: both ${owner.get(key(word))} and ${row.who}`);
      owner.set(key(word), row.who);
    }
  }
});

test('everybody of the cast has a row', () => {
  for (const { name } of COMPANY)
    for (const word of name.replace(/^Miss /, '').split(' ')) assert.ok(known.has(key(word)), `${name}: ${word} has no row in characterNames.ts`);
});

test('a name with a title in front has a row', () => {
  assert.deepEqual(unlisted(/\b(?:Mr|Mrs|Miss|Dr|Capt|Captain|Constable|Sergeant|Master|Piper|Mechanic|Cousin|cousin)\.? (?:'\w+' )?((?:O'|M'|Mac|Mc)?[A-Z][a-z]+)\b(?! ?(?:Tour|Driver|Rig))/g)
    .filter((hit) => !NOT_NAMES.test(hit)), []);
});

test('an animal or person called "Somebody the Something" has a row', () => {
  assert.deepEqual(unlisted(/name: ['"]([A-Z][a-z]+) the /g), []);
});

test('a common first name in the game has a row', () => {
  const common = 'Adam|Agnes|Albert|Alec|Alexander|Alf|Alfred|Alice|Andrew|Annie|Archibald|Bert|Bertie|Bessie|Betty|Billy|Bob|Bobby|Bruce|Cecil|Charles|Charlie|Clarence|Colin|Daisy|Donald|Dougal|Douglas|Duncan|Edith|Edward|Effie|Elsie|Emily|Eric|Ernest|Ernie|Ethel|Ewan|Fergus|Flora|Florence|Frank|Fred|George|Gladys|Hamish|Hannah|Harold|Harry|Hector|Herbert|Hilda|Horace|Hugh|Isabella|James|Jamie|Jane|Janet|Jean|Jessie|Jim|Jimmy|Joe|John|Johnny|Joseph|Kenneth|Lily|Lucy|Mabel|Maggie|Malcolm|Margaret|Martha|Mary|Mildred|Molly|Murdo|Nellie|Norman|Paddy|Patrick|Percy|Peter|Polly|Robert|Ronald|Rory|Ruby|Sandy|Sarah|Sid|Stanley|Tom|Victor|Violet|Walter|Wilfred|William|Willie|Winnie';
  assert.deepEqual(unlisted(new RegExp(`['"\`>\\s](${common})(?=[\\s,.!?'’"\`<])`, 'g')), []);
});
