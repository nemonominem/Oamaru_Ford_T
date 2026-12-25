// Who sits where in a vehicle. Plain data and one pure function, so it holds for any vehicle: the seats are a list (the
// Model T's is MODEL_T_SEATS in carSeats.ts) and how many ride follows from its length. The driver is whoever holds the
// wheel, a seat of its own that is not on the list of those who ride. Who claims which row is claims() in roster.ts.

/** What a seat has room for. A person's seat has a floor in front of it; an animal takes the cushion. */
export type RiderKind = 'person' | 'sheep' | 'dog';
/** Beside the driver, or anywhere behind. */
export type SeatRow = 'front' | 'back';

export interface SeatRule {
  id: string;
  row: SeatRow;
  /** Who fits here. */
  accepts: readonly RiderKind[];
}

export interface Rider {
  id: string;
  kind: RiderKind;
}

export interface Claim extends Rider {
  /** The rows they may sit in, the one they would rather have first. */
  rows: readonly SeatRow[];
}

/**
 * Seat of each rider by id, or null when they do not all fit. `claims` is in the order of claim: whoever comes first takes the
 * first free seat of their row that will have them, so somebody with a better claim moves the others along.
 */
export function assignSeats(seats: readonly SeatRule[], claims: readonly Claim[]): Record<string, string> | null {
  const free = [...seats];
  const out: Record<string, string> = {};
  for (const rider of claims) {
    const seat = rider.rows.flatMap((row) => free.filter((s) => s.row === row && s.accepts.includes(rider.kind)))[0];
    if (!seat) return null;
    out[rider.id] = seat.id;
    free.splice(free.indexOf(seat), 1);
  }
  return out;
}
