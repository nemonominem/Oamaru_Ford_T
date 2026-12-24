import './repo/tests/setup-node.mjs';
const T = await import('./repo/src/sim/terrain.ts');
console.log(JSON.stringify(T.FOOTPATH_RECTS.filter((r) => (r.maxX ?? r.xMax) > 80 && (r.minX ?? r.xMin) < 104 && (r.maxZ ?? r.zMax) > -30 && (r.minZ ?? r.zMin) < 12)));
for (const [x, z] of [[87.55, -10.65], [86.9, -11.9], [86.25, -10.65], [89.75,-11.9],[89.1,-10.65],[88.45,-11.9]]) {
  const near = T.STATIC_PROP_COLLIDERS.filter((c) => Math.hypot(c.x - x, c.z - z) < 2.5).map((c) => `${c.label ?? c.kind ?? ''}(${c.x},${c.z},r${c.radius}) d=${Math.hypot(c.x - x, c.z - z).toFixed(2)}`);
  console.log(x, z, T.getTerrainHeightAndSurface(x, z).surface, 'footpath', T.isOnFootpath(x, z), 'promenade', T.isOnHarbourPromenade?.(x, z), near.join('; '));
}
console.log(JSON.stringify(T.STATIC_PROP_COLLIDERS.slice(0,3)));
