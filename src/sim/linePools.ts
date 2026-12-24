// Varied lines (Gilles, 15 Dec 2026; TOUCHES.md "Varied lines"): a line that can recur comes from a pool of differently
// worded variants, and the same variant never plays twice in a row. Callers keep a cursor and take pool[cursor % n];
// when several pools share one cursor, that alone lets a pool land on the line it gave last. This is the one rule that
// stops it, whatever the cursor does.

const lastSaid = new Map<string, string>();

/**
 * The line at `cursor`, or the next one if that is what this speaker said last. `key` names who is speaking about
 * what (one key for each pool); `at` gives the pool's line for a cursor.
 */
export function variedLine(key: string, at: (cursor: number) => string, cursor: number): string {
  let line = at(cursor);
  if (line === lastSaid.get(key)) line = at(cursor + 1);
  lastSaid.set(key, line);
  return line;
}

/** For tests: forget what was said. */
export function forgetLines(): void {
  lastSaid.clear();
}
