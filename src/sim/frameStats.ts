// C-096: frame-rate targets and the frame-time readout.
// Targets (agreed with Gilles, 14 Dec 2026): 60 fps on desktop hardware GL, 30 fps floor on phones and weak
// machines. 24 fps is for recordings only (C-033), never for play. This module is DOM-free: the viewport feeds it
// one sample per live frame and reads summaries for the `?fps=1` overlay and `__oamaruQa.frameStats()`.

export const FRAME_TARGET_MS = 1000 / 60; // 16.7 ms
export const FRAME_FLOOR_MS = 1000 / 30; // 33.3 ms

export type FrameVerdict = 'target' | 'floor' | 'below-floor' | 'no-data';

export interface FrameStatsSummary {
  /** Live frames in the window. */
  frames: number;
  /** Mean frames per second over the window, from the frame-to-frame intervals. */
  fps: number;
  /** Frame-to-frame interval percentiles (ms): what the player sees, capped by the display refresh. */
  intervalP50Ms: number;
  intervalP95Ms: number;
  intervalP99Ms: number;
  /** Time spent in our own frame work (sim + render submit), percentiles (ms): the headroom left. */
  workP50Ms: number;
  workP95Ms: number;
  /** Share of frames slower than the 60 fps and 30 fps budgets (0..1). */
  overTargetShare: number;
  overFloorShare: number;
  /** p95 interval against the targets: 'target' if ≤ 16.7 ms (with 10% vsync jitter), 'floor' if ≤ 33.3 ms. */
  verdict: FrameVerdict;
}

const JITTER = 1.1;

function percentile(sorted: Float64Array, n: number, p: number): number {
  if (n === 0) return 0;
  const idx = Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1));
  return sorted[idx];
}

export class FrameStats {
  private readonly intervals: Float64Array;
  private readonly work: Float64Array;
  private count = 0;
  private head = 0;

  constructor(readonly capacity = 600) {
    this.intervals = new Float64Array(capacity);
    this.work = new Float64Array(capacity);
  }

  /** One live frame: wall time since the previous frame and time spent in this frame's work, both in ms. */
  push(intervalMs: number, workMs: number): void {
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;
    this.intervals[this.head] = intervalMs;
    this.work[this.head] = Number.isFinite(workMs) && workMs > 0 ? workMs : 0;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
  }

  /** Pauses, tab switches and loading spikes are not play: drop the window so they don't count. */
  reset(): void {
    this.count = 0;
    this.head = 0;
  }

  summary(): FrameStatsSummary {
    const n = this.count;
    if (n === 0) {
      return {
        frames: 0,
        fps: 0,
        intervalP50Ms: 0,
        intervalP95Ms: 0,
        intervalP99Ms: 0,
        workP50Ms: 0,
        workP95Ms: 0,
        overTargetShare: 0,
        overFloorShare: 0,
        verdict: 'no-data',
      };
    }
    const iv = this.intervals.slice(0, n).sort();
    const wk = this.work.slice(0, n).sort();
    let sum = 0;
    let overTarget = 0;
    let overFloor = 0;
    for (let i = 0; i < n; i += 1) {
      sum += iv[i];
      if (iv[i] > FRAME_TARGET_MS * JITTER) overTarget += 1;
      if (iv[i] > FRAME_FLOOR_MS * JITTER) overFloor += 1;
    }
    const p95 = percentile(iv, n, 0.95);
    const verdict: FrameVerdict =
      p95 <= FRAME_TARGET_MS * JITTER ? 'target' : p95 <= FRAME_FLOOR_MS * JITTER ? 'floor' : 'below-floor';
    const r = (v: number) => Math.round(v * 10) / 10;
    return {
      frames: n,
      fps: r(1000 / (sum / n)),
      intervalP50Ms: r(percentile(iv, n, 0.5)),
      intervalP95Ms: r(p95),
      intervalP99Ms: r(percentile(iv, n, 0.99)),
      workP50Ms: r(percentile(wk, n, 0.5)),
      workP95Ms: r(percentile(wk, n, 0.95)),
      overTargetShare: Math.round((overTarget / n) * 1000) / 1000,
      overFloorShare: Math.round((overFloor / n) * 1000) / 1000,
      verdict,
    };
  }
}

/** The `?fps=1` overlay is a plain URL switch so it works on the published game, without QA mode. */
export function isFpsOverlayRequested(search: string): boolean {
  try {
    return new URLSearchParams(search).get('fps') === '1';
  } catch {
    return false;
  }
}

export function formatFrameStats(s: FrameStatsSummary): string {
  if (s.verdict === 'no-data') return 'fps —';
  const label = s.verdict === 'target' ? '60 ok' : s.verdict === 'floor' ? '30 ok' : 'below 30';
  return `${s.fps.toFixed(0)} fps · p95 ${s.intervalP95Ms.toFixed(1)} ms · work ${s.workP95Ms.toFixed(1)} ms · ${label}`;
}
