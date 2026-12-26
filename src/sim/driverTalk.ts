// When a driver who talks to themselves speaks (U-078). The words are driverLines.ts. No three.js, no DOM, no names of people:
// who is passed comes from the `passing` pools of whoever drives.
import { DRIVER_LINES, type TalkEvent, type TalkerId } from './driverLines';
import { variedLine } from './linePools';
import type { RideEvent } from './roster';

/** Somebody in the street is passed once they are this near, and can be passed again after being this far away. */
export const PASS_WITHIN_M = 14;
export const PASS_AGAIN_M = 30;
/** Below this the car is standing beside them, not driving past. */
export const PASS_MIN_MPS = 1;

/** Whoever is passed calls after the car: this long after the driver began (their caption has been read), once nobody is speaking, unless it is far away by then. */
export const ANSWER_AFTER_SEC = 4.5;
export const ANSWER_WITHIN_M = 70;

/** The street does not chat over a driver's caption while it is up. */
export const CAPTION_SEC = 5.4;

/** After a bystander's scolding, a line on somebody passed waits this long, and anything else the driver has to say this long. */
export const AFTER_SCOLD_SEC = { pass: 2.5, other: 4.2 };

/** Seconds between two remarks of a driver: after something that has just happened, after a wander of the car, and on nothing in particular. */
export const TALK_PAUSE_SEC: Readonly<Record<'event' | 'drift' | 'idle', number>> = { event: 11, drift: 20, idle: 27 };

/** What a driver may speak of now, `silentSec` after their last word, or null. `happened` goes before a wander, a wander before small talk. */
export function talkEvent(now: { silentSec: number; happened: RideEvent | null; wandered: boolean; rolling: boolean }): TalkEvent | null {
  if (now.happened && now.silentSec > TALK_PAUSE_SEC.event) return now.happened;
  if (now.wandered && now.silentSec > TALK_PAUSE_SEC.drift) return 'drift';
  return now.rolling && now.silentSec > TALK_PAUSE_SEC.idle ? 'slow_cruise' : null;
}

const pick = (key: string, pool: readonly string[] | undefined, n: number): string | null =>
  pool?.length ? variedLine(key, (c) => pool[c % pool.length], n) : null;

/** What `who` says at the wheel, or null if they have nothing to say about it. */
export const drivingLine = (who: TalkerId, event: TalkEvent, n: number): string | null =>
  pick(`driver:${who}:${event}`, DRIVER_LINES[who].driving[event], n);

/** What `who` says on driving past `other`. */
export const passingLine = (who: TalkerId, other: TalkerId, n: number): string | null =>
  pick(`driver:${who}:past ${other}`, DRIVER_LINES[who].passing[other], n);

export interface PassWatch {
  /** Once a frame, with the distance to somebody in the street. True until the pass has been spoken of: see `spoken`. */
  due: (distM: number, speedMps: number) => boolean;
  /** The line for this pass was said. Kept apart from `due`, because somebody else may be speaking when the pass begins. */
  spoken: () => void;
}

/** One line for each time the car goes by, however long it lingers; it stays due while still in earshot, should a bystander be scolding meanwhile. */
export function createPassWatch(): PassWatch {
  let pass: 'none' | 'due' | 'spoken' = 'none';
  return {
    due: (distM, speedMps) => {
      if (distM > PASS_AGAIN_M) pass = 'none';
      else if (pass === 'none' && distM <= PASS_WITHIN_M && Math.abs(speedMps) >= PASS_MIN_MPS) pass = 'due';
      return pass === 'due';
    },
    spoken: () => {
      pass = 'spoken';
    },
  };
}
