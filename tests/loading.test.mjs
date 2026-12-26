// C-195: what a player waits for, held at three moments instead of one limit for the folder. The order of the files is src/sim/arrivals.ts.
import './setup-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { createFetchQueue } from '../src/sim/fetchQueue.ts';
import { CAR_AT_START, FIRST_SEEN, firstSeenM, thenByDistance } from '../src/sim/arrivals.ts';
import { DRIVERS, firstFigures } from '../src/sim/roster.ts';
import { createInitialVehicleState } from '../src/sim/physics.ts';

/** Bytes over the link. Agreed 26 Dec 2026: on weak 4G (1.4 Mbit/s) 1.9 MB is about 12 s. Do not raise one to get a model in: see its shares. */
const BUDGETS = {
  start: 1_900_000, // the page and whoever drives: "Free drive" can be pressed
  lesson: 2_600_000, // and Arthur: "Learn with Arthur" can be pressed
  game: 10_000_000, // every model that one game fetches, most of them while the player drives
};
/** The fonts of index.html come from Google, as measured in Chromium. */
const FONTS = 112_000;

const modelBytes = (id) => statSync(new URL(`../public/models/${id}.glb`, import.meta.url)).size;

/** Everything the start card needs, packed as a web server sends it: index.html, its script and style, what loads a model, the portraits. */
async function pageParts() {
  const { output } = await build({ logLevel: 'silent', build: { write: false } });
  const parts = { fonts: FONTS };
  for (const f of output) {
    if (!/^(index\.html|assets\/(index|GLTFLoader|meshopt_decoder)[^/]*\.(js|css))$/.test(f.fileName)) continue;
    parts[f.fileName.replace(/^assets\/|-[\w-]{8}(?=\.)/g, '')] = gzipSync(f.code ?? f.source).length;
  }
  const portraits = new URL('../public/portraits/', import.meta.url);
  parts.portraits = readdirSync(portraits).reduce((sum, f) => sum + statSync(new URL(f, portraits)).size, 0);
  assert.ok(parts['index.js'] > 100_000 && parts['index.css'] > 1000 && parts['GLTFLoader.js'], `the page's files were not found: ${Object.keys(parts)}`);
  return parts;
}

const kb = (n) => `${Math.round(n / 1000)} kB`.padStart(8);
/** The table a thread reads when its model does not fit: each file's share, the largest first. */
function shares(moment, parts) {
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const rows = Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([name, n]) => `${kb(n)} ${((100 * n) / total).toFixed(0).padStart(3)}%  ${name}`);
  return { total, text: [`${moment}: ${kb(total).trim()} of ${kb(BUDGETS[moment]).trim()}, ${kb(BUDGETS[moment] - total).trim()} left`, ...rows].join('\n') };
}

test('start, lesson and one game each stay within what a player may wait for', async (t) => {
  const page = await pageParts();
  const models = (ids) => Object.fromEntries(ids.map((id) => [id, modelBytes(id)]));
  const heaviest = (moment, partsFor) => DRIVERS.map((d) => shares(moment, partsFor(d.drives.id))).reduce((a, b) => (b.total > a.total ? b : a));
  const found = {
    start: heaviest('start', (d) => ({ ...page, ...models(firstFigures(d).slice(0, 1)) })),
    lesson: heaviest('lesson', (d) => ({ ...page, ...models(firstFigures(d).slice(0, 2)) })),
    game: heaviest('game', (d) => models([...firstFigures(d), ...thenByDistance(d)])),
  };
  for (const { text } of Object.values(found)) text.split('\n').forEach((line) => t.diagnostic(line));
  for (const [moment, { total, text }] of Object.entries(found)) assert.ok(total <= BUDGETS[moment], `too much to wait for\n${text}`);
});

test('every model file has its place in the order, the nearest to the car first, the kiwi last', () => {
  const files = readdirSync(new URL('../public/models/', import.meta.url)).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
  assert.deepEqual(files.sort(), Object.keys(FIRST_SEEN).sort());
  for (const [id, places] of Object.entries(FIRST_SEEN)) if (places !== 'night') assert.ok(places.length && Number.isFinite(firstSeenM(id)), `${id} is in no table`);
  const { x, z } = createInitialVehicleState();
  assert.deepEqual(CAR_AT_START, { x, z });
  for (const { drives } of DRIVERS) {
    const order = thenByDistance(drives.id);
    const metres = order.map(firstSeenM);
    assert.deepEqual(metres, [...metres].sort((a, b) => a - b));
    assert.equal(order[0], 'horse-draught-1914');
    assert.equal(order.at(-1), 'kiwi-brown');
    assert.deepEqual([...firstFigures(drives.id), ...order].sort(), files);
  }
});

test('the first files travel alone and in order, then two at once by the list, and a failed one holds nobody up', async () => {
  const asked = [];
  const under = new Map();
  const queue = createFetchQueue((file) => {
    asked.push(file);
    return new Promise((resolve, reject) => under.set(file, { resolve, reject }));
  });
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const end = async (file, how = 'resolve') => {
    under.get(file)[how]();
    under.delete(file);
    await settle();
  };
  queue.order({ alone: ['driver', 'arthur'], then: ['near', 'far'] });
  for (const f of ['other', 'far', 'arthur', 'near', 'driver']) queue.ask(f);
  await settle();
  assert.deepEqual(asked, ['driver']);
  await end('driver', 'reject');
  assert.deepEqual(asked, ['driver', 'arthur']);
  await end('arthur');
  assert.deepEqual(asked.slice(2), ['near', 'far']);
  await end('far');
  assert.deepEqual(asked.slice(4), ['other']);
  // Another driver is chosen while the rest is on its way: nothing new starts until that one is here.
  queue.order({ alone: ['second driver'], then: [] });
  queue.ask('second driver');
  queue.ask('last');
  await end('near');
  assert.deepEqual(asked.slice(5), []);
  await end('other');
  assert.deepEqual(asked.slice(5), ['second driver']);
});
