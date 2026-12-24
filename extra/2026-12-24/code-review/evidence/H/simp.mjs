const { simplifyMesh } = await import('/home/user/review-scratch/H/copy/src/sim/render/meshSimplify.ts');
function sphere(nu, nv, wobble = 0) {
  const pos = [], idx = [];
  // closed sphere with shared poles and wrapped seam
  pos.push(0, 1, 0);
  for (let j = 1; j < nv; j++) for (let i = 0; i < nu; i++) {
    const th = (j / nv) * Math.PI, ph = (i / nu) * 2 * Math.PI;
    const r = 1 + wobble * Math.sin(ph * 5) * Math.sin(th * 7);
    pos.push(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph));
  }
  pos.push(0, -1, 0);
  const at = (j, i) => 1 + (j - 1) * nu + (i % nu);
  for (let i = 0; i < nu; i++) idx.push(0, at(1, i + 1), at(1, i));
  for (let j = 1; j < nv - 1; j++) for (let i = 0; i < nu; i++) idx.push(at(j, i), at(j, i + 1), at(j + 1, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i));
  const last = pos.length / 3 - 1;
  for (let i = 0; i < nu; i++) idx.push(last, at(nv - 1, i), at(nv - 1, i + 1));
  return { positions: Float32Array.from(pos), index: Uint32Array.from(idx) };
}
function check(name, src, errs) {
  const t0 = performance.now();
  const out = simplifyMesh(src, errs);
  const ms = performance.now() - t0;
  const p = src.positions;
  const vol = (ix) => { let v = 0; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]].map((k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; };
  console.log(name, 'tris', src.index.length / 3, 'time ms', ms.toFixed(0), 'full volume', vol(src.index).toFixed(4));
  out.forEach((ix, k) => {
    const uses = new Map(); let directed = new Map();
    for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = ix[i + e], b = ix[i + (e + 1) % 3];
      const key = a < b ? a + ',' + b : b + ',' + a;
      uses.set(key, (uses.get(key) ?? 0) + 1);
      directed.set(a + '>' + b, (directed.get(a + '>' + b) ?? 0) + 1);
    }
    const bad = [...uses.values()].filter((n) => n !== 2).length;
    const dup = [...directed.values()].filter((n) => n > 1).length; // same direction twice: inconsistent winding
    console.log('  err', errs[k], 'tris', ix.length / 3, 'edges not used twice', bad, 'winding clashes', dup, 'volume', vol(ix).toFixed(4));
  });
}
check('sphere 90x45 (8010 tris)', sphere(90, 45), [0.015, 0.033, 0.067, 0.12]);
check('lumpy sphere', sphere(90, 45, 0.08), [0.015, 0.033, 0.067, 0.12]);
// degenerate inputs
try { check('empty', { positions: new Float32Array(0), index: new Uint32Array(0) }, [0.01]); } catch (e) { console.log('empty throws', String(e)); }
// two triangles sharing an edge, open
check('quad', { positions: Float32Array.from([0,0,0, 1,0,0, 1,1,0, 0,1,0]), index: Uint32Array.from([0,1,2, 0,2,3]) }, [0.5]);
// seam: two copies of the seam vertices (UV seam style) on a cylinder
function seamCyl(n, m) { const pos = [], idx = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; pos.push(Math.cos(a), j / m * 3 + 0.2*Math.sin(j), Math.sin(a) * (1 + 0.1 * Math.sin(j * 1.3))); } const at = (j, i) => j * (n + 1) + i; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) idx.push(at(j, i), at(j + 1, i), at(j, i + 1), at(j, i + 1), at(j + 1, i), at(j + 1, i + 1)); return { positions: Float32Array.from(pos), index: Uint32Array.from(idx) }; }
{
  const src = seamCyl(40, 40); const out = simplifyMesh(src, [0.03, 0.12]);
  const p = src.positions; const n = 40;
  out.forEach((ix, k) => { const usedA = new Set(), usedB = new Set(); for (const v of ix) { if (v % (n + 1) === 0) usedA.add(Math.floor(v / (n + 1))); if (v % (n + 1) === n) usedB.add(Math.floor(v / (n + 1))); }
    const onlyA = [...usedA].filter((j) => !usedB.has(j)).length, onlyB = [...usedB].filter((j) => !usedA.has(j)).length;
    console.log('seam cylinder err', [0.03, 0.12][k], 'tris', ix.length / 3, 'of', src.index.length / 3, 'seam rows kept on side A', usedA.size, 'side B', usedB.size, 'rows kept on one side only (T-junctions):', onlyA + onlyB); });
}
