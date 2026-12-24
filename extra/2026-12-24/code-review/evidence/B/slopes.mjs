import '/home/user/review-main/tests/setup-node.mjs';
const T = await import('/home/user/review-main/src/sim/terrain.ts');
const { ROAD_OBSTRUCTIONS, getRenderedGroundHeight, WORLD_EDGE } = T;
for (const o of ROAD_OBSTRUCTIONS) {
  const h = getRenderedGroundHeight(o.x, o.z);
  const d = 2.0;
  const gx = (getRenderedGroundHeight(o.x + d, o.z) - getRenderedGroundHeight(o.x - d, o.z)) / (2 * d);
  const gz = (getRenderedGroundHeight(o.x, o.z + d) - getRenderedGroundHeight(o.x, o.z - d)) / (2 * d);
  console.log(o.id.padEnd(24), 'h', h.toFixed(2), 'slope x', gx.toFixed(3), 'z', gz.toFixed(3));
}
// steepest road-ish slope sample: max height in map
let maxH = -1e9, minH = 1e9;
for (let x = WORLD_EDGE.minX; x <= WORLD_EDGE.maxX; x += 2) for (let z = WORLD_EDGE.minZ; z <= WORLD_EDGE.maxZ; z += 2) { const h = getRenderedGroundHeight(x, z); if (h > maxH) maxH = h; if (h < minH) minH = h; }
console.log('height range', minH.toFixed(2), maxH.toFixed(2));
// outside the edge
console.log('outside edge', getRenderedGroundHeight(-400, 0), getRenderedGroundHeight(500, 500), getRenderedGroundHeight(130, 30));
