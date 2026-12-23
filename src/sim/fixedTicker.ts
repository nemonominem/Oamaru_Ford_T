/**
 * C-092: the simulation clock. Frames come at whatever rate the browser gives; the car and the traffic only
 * ever move in whole ticks of SIM_TICK_SEC, so a run gives the same result at 30, 60 or 144 frames a second.
 * No DOM, no three.js.
 */
export const SIM_TICK_SEC = 1 / 120;

/** Constants written as "per update" were tuned at 60 updates a second; multiply by this to keep them at any tick. */
export const updatesAt60Hz = (dt: number): number => dt * 60;

/** Longest stretch one frame may simulate (0.1 s). A longer frame is a stall: the rest is dropped, never owed. */
export const MAX_TICKS_PER_FRAME = 12;

export interface FixedTicker {
  /**
   * Run the ticks this frame owes. `simTime` is the clock at the end of the frame; each tick gets its own time.
   * Returns how many ran (0 is normal above 120 frames a second).
   */
  advance: (frameDt: number, simTime: number, tick: (dt: number, tickTime: number) => void) => number;
  reset: () => void;
}

export function createFixedTicker(): FixedTicker {
  let owed = 0;
  return {
    advance: (frameDt, simTime, tick) => {
      if (!(frameDt > 0)) return 0;
      owed += frameDt;
      // The small slack stops rounding from pushing a due tick to the next frame.
      let n = Math.floor(owed / SIM_TICK_SEC + 1e-6);
      if (n > MAX_TICKS_PER_FRAME) {
        owed = MAX_TICKS_PER_FRAME * SIM_TICK_SEC;
        n = MAX_TICKS_PER_FRAME;
      }
      for (let i = 0; i < n; i++) {
        owed -= SIM_TICK_SEC;
        tick(SIM_TICK_SEC, simTime - Math.max(0, owed));
      }
      return n;
    },
    reset: () => {
      owed = 0;
    },
  };
}
