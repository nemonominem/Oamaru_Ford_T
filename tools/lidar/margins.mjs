/** Null-safe numeric margin rules shared by exports and tests. */
function present(value) {
  return value !== null && value !== undefined;
}

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite when present`);
  return value;
}

/** Returns null when either input is null; never coerces a missing margin to zero. */
export function withinMargin(delta, margin) {
  if (!present(delta) || !present(margin)) return null;
  return Math.abs(finite(delta, 'delta')) <= finite(margin, 'margin');
}

/** Returns abs(delta) - margin, or null when either input is null. */
export function marginExcess(delta, margin) {
  if (!present(delta) || !present(margin)) return null;
  return Math.abs(finite(delta, 'delta')) - finite(margin, 'margin');
}

/** "within", "beyond", or null for an evidence-insufficient comparison. */
export function marginClass(delta, margin) {
  const within = withinMargin(delta, margin);
  return within === null ? null : within ? 'within' : 'beyond';
}
