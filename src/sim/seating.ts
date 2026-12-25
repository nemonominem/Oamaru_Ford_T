// Who sits where in a vehicle. Plain data and one pure function, so it holds for any vehicle: the seats are a list (the
// Model T's is MODEL_T_SEATS in carSeats.ts) and how many ride follows from its length. The driver is whoever holds the
// wheel, a seat of its own that is not on the list of those who ride.

/** What a seat has room for. A person's seat has a floor in front of it; an animal takes the cushion. */
export type RiderKind = 'person' | 'sheep' | 'dog';

export interface SeatRule {
  id: string;
  /** Who fits here. */
  accepts: readonly RiderKind[];
}

export interface Rider {
  id: string;
  kind: RiderKind;
}

/**
 * Seat of each rider by id, or null when they do not all fit. Seats are filled in the order of the list and `aboard` in the
 * order of claim: whoever comes first takes the first seat that will have them, so somebody with a better claim moves the
 * others along (a fare in front sends a friend to the rear bench).
 */
export function assignSeats(seats: readonly SeatRule[], aboard: readonly Rider[]): Record<string, string> | null {
  const free = [...seats];
  const out: Record<string, string> = {};
  for (const rider of aboard) {
    const at = free.findIndex((s) => s.accepts.includes(rider.kind));
    if (at < 0) return null;
    out[rider.id] = free[at].id;
    free.splice(at, 1);
  }
  return out;
}
