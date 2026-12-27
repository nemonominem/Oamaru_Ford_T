// What refshots.mjs says about the counts of a run against tools/visual/budget-baseline.json (C-210). Numbers in, lines out.
//
// Two limits with two jobs. The ceiling of a view (`limits.<view>.triangles`) follows from frame time: what a device can draw at
// 20 frames a second. It is far above what most streets draw, so it does not notice a lost saving. The shares (`shares.<street>`)
// do: each kind of thing (tagKind(), renderBreakdown()) has its own limit, close above what it draws. New things pay from their own share.

const KEYS = ['drawCalls', 'triangles', 'programs', 'textures'];

/** Triangles of each share: the kinds with a row of their own, and all the rest together as `other`. `kinds` is renderBreakdown().kinds. */
export function sharesDrawn(shares, kinds) {
  const drawn = Object.fromEntries(Object.keys(shares).map((k) => [k, 0]));
  for (const k of kinds) drawn[k.key in shares ? k.key : 'other'] += k.triangles + k.shadowTriangles;
  return drawn;
}

/** One line for everything over its limit; empty when all is well. */
export function overBudget(base, views, breakdown) {
  const over = [];
  for (const [name, now] of Object.entries(views)) {
    const was = base.views[name];
    if (!was) continue;
    const limits = base.limits[name] ?? {};
    for (const key of KEYS) {
      const limit = limits[key] ?? was[key] * 1.05;
      if (now[key] > limit) over.push(`${name} ${key}: ${now[key]} > limit ${Math.round(limit)} (measured before: ${was[key]})`);
    }
    if (!limits.shares) continue;
    const shares = base.shares[limits.shares];
    const kinds = breakdown[name]?.kinds;
    if (!kinds) {
      over.push(`${name}: no count by kind, so the shares of ${limits.shares} cannot be checked`);
      continue;
    }
    for (const [kind, drawn] of Object.entries(sharesDrawn(shares, kinds))) {
      if (drawn > shares[kind]) over.push(`${name} triangles of ${kind}: ${drawn} > its share ${shares[kind]}`);
    }
  }
  return over;
}
