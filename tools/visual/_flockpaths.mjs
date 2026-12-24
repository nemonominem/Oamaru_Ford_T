// Temporary (C-145): the sheep's paths, as numbers, for comparing two versions.
const { withTraffic } = await import('../../tests/trafficHarness.mjs');
await withTraffic((t) => {
  t.setTrialMode('pre-race');
  const player = { x: 60, z: 118, yaw: -Math.PI / 2, speedMps: 9, badDrivingIntensity: 0, hornJustFired: false, surface: 'gravel', trialMode: 'pre-race' };
  for (let i = 0; i < 120 * 30; i++) {
    player.x = 60 - (i / 120) * 9;
    if (i > 120 * 12) { player.x = 60 - ((i / 120) * 9) % 100; player.z = 196; }
    t.beginFrame();
    t.update(1 / 120, i / 120, 2, false, player);
    if (i % 60 === 0) console.log(i, t.getObstacles().filter((o) => o.actorType === 'sheep').map((o) => `${o.x.toFixed(5)},${o.z.toFixed(5)},${o.vx.toFixed(4)},${o.vz.toFixed(4)}`).join(' '), t.getSpatialAudioHints(player.x, player.z, player.yaw).sheepPanicIntensity.toFixed(5));
  }
});
