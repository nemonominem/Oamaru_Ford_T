const T: any = await import('/home/user/review-evening/src/sim/terrain.ts');
const names = Object.keys(T).filter((k) => /collid|Collid|COLLID/.test(k)); console.log(names.join(' '));
let all: any[] = [];
for (const k of names) { const v = T[k]; if (Array.isArray(v)) all.push(...v.map((b: any) => ({ ...b, from: k }))); }
try { all.push(...T.getActiveWorldColliders('pre-race').map((b: any) => ({ ...b, from: 'active pre-race' }))); } catch (e) { console.log('no getActive', String(e).slice(0, 80)); }
const cat = { minX: -111.6, maxX: -109.4, minZ: -12, maxZ: 2 };
const seen = new Set();
for (const b of all) { if (b.minX === undefined) continue; const ox = Math.min(b.maxX, cat.maxX) - Math.max(b.minX, cat.minX), oz = Math.min(b.maxZ, cat.maxZ) - Math.max(b.minZ, cat.minZ);
  if (ox > 0 && oz > 0 && !seen.has(b.label)) { seen.add(b.label); console.log('OVERLAPS CAT STRIP:', b.label, `x ${b.minX.toFixed(2)}..${b.maxX.toFixed(2)} z ${b.minZ.toFixed(2)}..${b.maxZ.toFixed(2)}`, 'overlap', ox.toFixed(2), 'x', oz.toFixed(2), 'm', '(' + b.from + ')'); } }
