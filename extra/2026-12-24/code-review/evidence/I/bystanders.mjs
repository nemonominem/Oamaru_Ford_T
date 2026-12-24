import './repo/tests/setup-node.mjs';
const T = await import('./repo/src/sim/terrain.ts');
const R = await import('./repo/src/sim/railway.ts');
const cols = T.getActiveWorldColliders('pre-race');
const inRect = (x, z, c, m = 0) => x > c.minX - m && x < c.maxX + m && z > c.minZ - m && z < c.maxZ + m;
T.SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
  const total = blk.spectatorCount + 3;
  const pose = T.blockadeOpenDrayPose(blk, idx);
  const dw = T.blockadeLocalToWorld(blk, pose.localX, pose.localZ);
  const near = R.isNearAnyTrack(dw.x, dw.z, 4);
  const line = [];
  for (let s = 0; s < total; s++) {
    const closedX = -4.3 + (s / Math.max(1, total - 1)) * 8.6;
    const cw = T.blockadeLocalToWorld(blk, closedX, s % 2 === 0 ? -0.65 : -1.25);
    const { localX, localZ } = T.blockadeOpenSpectatorPlace(blk, s, closedX);
    const w = T.blockadeLocalToWorld(blk, localX, localZ);
    const moved = Math.sign(localX) !== (closedX < 0 ? -1 : 1);
    const hits = cols.filter((c) => inRect(w.x, w.z, c, 0.3)).map((c) => c.label);
    const g = T.getTerrainSample ? T.getTerrainSample(w.x, w.z) : null;
    const closedNear = R.isNearAnyTrack(cw.x, cw.z);
    if (moved || hits.length || closedNear || blk.id === 'quay-north' || blk.id === 'wharf-gate')
      line.push(`  s${s} open local(${localX.toFixed(2)},${localZ}) world(${w.x.toFixed(2)},${w.z.toFixed(2)}) moved=${moved} surface=${g?.surface} h=${g?.height?.toFixed?.(2)} footpath=${T.isOnFootpath(w.x, w.z)} hits=[${hits}] closedPlace(${cw.x.toFixed(2)},${cw.z.toFixed(2)}) closedNearTrack=${closedNear}`);
  }
  if (line.length) console.log(blk.id, 'dray world', dw.x.toFixed(2), dw.z.toFixed(2), 'horse', JSON.stringify(T.blockadeOpenHorsePlace(blk, idx)), '\n' + line.join('\n'));
});
// closed blockade in race: wharf-gate & quay-north closed positions of dray/horses vs tracks are covered by collider test only.
