// Varied lines (Gilles, 15 Dec 2026; TOUCHES.md "Varied lines"): a line that can recur comes from a pool of differently
// worded variants, and the same variant never plays twice in a row. Callers keep a cursor and take pool[cursor % n];
// when several pools share one cursor, that alone lets a pool land on the line it gave last. This is the one rule that
// stops it, whatever the cursor does.

interface Said {
  line: string;
  /** How far this pool has stepped past its caller's cursor to keep clear of its last line. */
  ahead: number;
}
const said = new Map<string, Said>();

/**
 * The line at `cursor`, or the next one on if that is what this speaker said last. `key` names who is speaking (one
 * memory for each speaker or pool); `at` gives the line for a cursor. Each step aside is kept, so a cursor that keeps
 * coming back to the same place walks through the whole pool instead of trading two lines.
 */
export function variedLine(key: string, at: (cursor: number) => string, cursor: number): string {
  const memory = said.get(key) ?? { line: '', ahead: 0 };
  let line = at(cursor + memory.ahead);
  if (line === memory.line) {
    memory.ahead += 1;
    line = at(cursor + memory.ahead);
  }
  memory.line = line;
  said.set(key, memory);
  return line;
}

/** For tests: forget what was said. */
export function forgetLines(): void {
  said.clear();
}
