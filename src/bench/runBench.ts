import { addLoad, type BenchStage } from './benchLoad';
import { BENCH_STEPS, BENCH_TIMES, PLACES, resultOf, type BenchPlace, type BenchResult, type StepTimes } from './benchPlan';
import { createBenchScreen } from './benchScreen';

/**
 * The phone test, `?bench=1` (C-202). Loaded only on that page. It drives the game through the same hooks as the picture checks, with the
 * street's clock held, and shows the results on the page. It sends nothing anywhere: how far it came stays in this tab, so that a page
 * the browser threw away half-way says so instead of starting over.
 */

interface BenchQa {
  captureState: () => unknown;
  loadScenario: (idOrState: unknown) => Promise<{ ok?: boolean; error?: string }>;
  contactEngine: () => Promise<string>;
  stillLoading: () => number;
  stage: () => BenchStage;
}

const KEPT = 'oamaru_1914_bench_run';
const qaNow = () => (window as unknown as { __oamaruQa?: BenchQa }).__oamaruQa;
const nextFrame = () => new Promise<number>((done) => requestAnimationFrame(() => done(performance.now())));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function goTo(qa: BenchQa, place: BenchPlace): Promise<void> {
  await qa.loadScenario('criterion-wall');
  const state = JSON.parse(JSON.stringify(qa.captureState()));
  Object.assign(state.car, { x: place.x, z: place.z, yaw: place.yaw, speedMps: 0, gear: 'N', handbrakePos: 1, ignitionOn: true, engineRunning: true, rpm: 520 });
  Object.assign(state.date, { dayOfYear: place.day });
  Object.assign(state.light, { timePreset: 'day', timeHour: place.hour });
  Object.assign(state.weather, { weather: 'sunny', autoWeather: false });
  Object.assign(state.view, { cameraMode: 'chase' });
  state.mode = { ...state.mode, trialMode: 'pre-race', startShieldOpen: false, hasStartedOnce: true, racePhase: 'idle' };
  const loaded = await qa.loadScenario(state);
  if (!loaded?.ok) throw new Error(`the street could not be set up: ${loaded?.error ?? 'no reason given'}`);
}

async function untilArrived(qa: BenchQa, tell: (seconds: number) => void): Promise<void> {
  const began = performance.now();
  for (let quietSince = began; performance.now() - quietSince < BENCH_TIMES.quietMs; ) {
    if (performance.now() - began > BENCH_TIMES.longestLoadMs) return;
    if (qa.stillLoading() > 0) quietSince = performance.now();
    tell(Math.round((performance.now() - began) / 1000));
    qa.stage().frame(1 / 60, false);
    await wait(100);
  }
}

async function measure(stage: BenchStage): Promise<StepTimes> {
  const times: StepTimes = { intervals: [], main: [], whole: [] };
  let last = await nextFrame();
  for (let i = 0; i < BENCH_TIMES.settleFrames; i++) {
    stage.frame(1 / 60, false);
    last = await nextFrame();
  }
  const began = last;
  let uiAt = last;
  let dt = 1 / 60;
  while (last - began < BENCH_TIMES.playMs || times.intervals.length < BENCH_TIMES.playFrames) {
    const pushUi = last - uiAt > 50; // as often as in play
    if (pushUi) uiAt = last;
    stage.frame(Math.min(0.08, dt), pushUi);
    const now = await nextFrame();
    times.intervals.push(now - last);
    dt = (now - last) / 1000;
    last = now;
  }
  const gl = stage.renderer.getContext();
  const pixel = new Uint8Array(4);
  const waitForChip = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  for (let i = 0; i < BENCH_TIMES.timedFrames; i++) {
    await nextFrame();
    waitForChip();
    const start = performance.now();
    stage.frame(1 / 60, false);
    const handedOver = performance.now();
    waitForChip();
    times.main.push(handedOver - start);
    times.whole.push(performance.now() - start);
  }
  return times;
}

function device(stage: BenchStage): string {
  const gl = stage.renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const system = /(iPhone OS|CPU OS|Android|Mac OS X) ([\d_.]+)/.exec(navigator.userAgent);
  const { width, height } = stage.renderer.domElement;
  return [system ? `${system[1]} ${system[2].replace(/_/g, '.')}` : '', chip, `${width} x ${height} pixels`].filter(Boolean).join(' · ');
}

interface Kept {
  device: string;
  results: BenchResult[];
  finished: boolean;
  underWay: string;
}

/** The test drives through the player's own game: what it reaches there (badges, records) must not be written down. */
function saveNothing(): void {
  const write = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (this !== window.localStorage) write.call(this, key, value);
  };
}

const keep = (run: Kept) => {
  try {
    sessionStorage.setItem(KEPT, JSON.stringify(run));
  } catch {
    // A private tab may refuse; the test works without.
  }
};

const kept = (): Kept | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null;
  } catch {
    return null;
  }
};

export async function runBench(): Promise<void> {
  saveNothing();
  const screen = createBenchScreen(() => {
    sessionStorage.removeItem(KEPT);
    window.location.reload();
  });
  const before = kept();
  if (before && !before.finished) {
    screen.results(before.results, before.device, `The browser closed the page at: ${before.underWay}. That is a result too.`);
    return;
  }

  const run: Kept = { device: '', results: [], finished: false, underWay: 'loading the town' };
  let trouble = '';
  let quietLock: { release: () => Promise<void> } | null = null;
  const onHidden = () => {
    if (document.hidden) trouble ||= 'The page was left while it was measuring: please run it again.';
  };
  document.addEventListener('visibilitychange', onHidden);
  try {
    quietLock = await (navigator as unknown as { wakeLock?: { request: (kind: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').catch(() => null) ?? null;
    screen.progress('Loading the town', 0);
    keep(run);
    while (!qaNow()) await wait(100);
    const qa = qaNow()!;
    const stage = qa.stage();
    stage.quiet();
    stage.renderer.domElement.addEventListener('webglcontextlost', () => (trouble = `The phone took the graphics away at: ${run.underWay}. That is a result too.`));
    run.device = device(stage);
    await goTo(qa, PLACES[BENCH_STEPS[0].place]);
    await qa.contactEngine();
    await untilArrived(qa, (seconds) => screen.progress(`Loading the town, ${seconds} s`, 0));

    let place: keyof typeof PLACES = BENCH_STEPS[0].place;
    for (const [i, step] of BENCH_STEPS.entries()) {
      if (step.place !== place) {
        place = step.place;
        await goTo(qa, PLACES[place]);
      }
      run.underWay = `${PLACES[place].label}, ${step.label}`;
      screen.progress(run.underWay, i / BENCH_STEPS.length);
      keep(run);
      const takeOff = addLoad(stage, step);
      try {
        const times = await measure(stage);
        const { triangles, calls } = stage.renderer.info.render;
        if (trouble) break;
        run.results.push(resultOf(i, times, { triangles, calls }));
      } finally {
        takeOff();
      }
    }
  } catch (error) {
    trouble ||= `It stopped at: ${run.underWay} (${error instanceof Error ? error.message : String(error)})`;
  }
  run.finished = true;
  keep(run);
  document.removeEventListener('visibilitychange', onHidden);
  void quietLock?.release();
  screen.results(run.results, run.device, trouble);
}
