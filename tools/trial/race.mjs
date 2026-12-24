const { raceStart } = await import('../contactTrial/race.mjs');
const { loadRapier, createRapierWorld } = await import('../../src/sim/contacts/rapierWorld.ts');
await loadRapier();
for (const seed of process.env.SEEDS.split(',').map(Number)) {
  const r = await raceStart(createRapierWorld, 'rammer', seed, 200, true);
  console.log(`RACE seed ${seed}: in wall ${r.insideStatic.toFixed(4)} ${r.insideStaticWhat} | in vehicle ${r.insideVehicle.toFixed(4)} ${r.insideVehicleWhat} | drawn ${r.insideVehicleAfterTraffic.toFixed(4)} (${r.insideVehicleAfterTrafficTicks} ticks) ${r.insideVehicleAfterTrafficWhat}`);
}
