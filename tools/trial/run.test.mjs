import test from 'node:test';
const { raceStart } = await import('./race.mjs');
const { loadRapier, createRapierWorld } = await import('../../src/sim/contacts/rapierWorld.ts');
await loadRapier();
test('trial', async () => {
  const r = await raceStart(createRapierWorld, 'racer', 1914, 130, true);
  console.log('T', r.insideStatic, r.insideStaticWhat);
});
