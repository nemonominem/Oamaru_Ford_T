import { APP_VERSION } from '../components/StartShieldModal';
import { BENCH_STEPS, PLACES, type BenchResult } from './benchPlan';

/** The page of the phone test: a strip while it measures, one screen of results at the end. Plain DOM over the game. */

const STYLE = `
.bench{position:fixed;z-index:2147483000;left:0;right:0;font-family:system-ui,sans-serif;color:#f4efe6;background:#141311}
.bench-strip{top:0;padding:calc(env(safe-area-inset-top) + 10px) 16px 10px;font-size:18px;line-height:1.3}
.bench-strip small{display:block;font-size:14px;opacity:.75}
.bench-bar{height:4px;margin-top:8px;background:#4a453c}.bench-bar i{display:block;height:100%;background:#e0b25a}
.bench-results{inset:0;overflow:auto;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 12px) 16px calc(env(safe-area-inset-bottom) + 12px)}
.bench-results h1{margin:0;font-size:21px;font-weight:700}
.bench-results p{margin:4px 0;font-size:13px;line-height:1.3}
.bench-trouble{color:#ffc36b;font-weight:700}
.bench-rates{display:flex;gap:24px;margin:4px 0}
.bench-rates div{font-size:14px;line-height:1.2}.bench-rates b{display:block;font-size:44px;line-height:1.05}
.bench table{width:100%;border-collapse:collapse;font-size:15px;line-height:19px;white-space:nowrap;font-variant-numeric:tabular-nums}
.bench th{font-weight:600;font-size:13px;text-align:right;vertical-align:bottom;opacity:.8}
.bench th:first-child,.bench td:first-child{text-align:left}
.bench td{padding:2px 0;text-align:right;border-top:1px solid #38342d}
.bench tr.bench-place td{padding-top:5px;font-weight:700;border:0}
.bench button{min-height:44px;margin-top:4px;padding:0 18px;font:inherit;font-size:16px;color:inherit;background:none;border:1px solid #8a8171;border-radius:6px}
@media (min-height:780px){.bench table{font-size:17px;line-height:22px}}
@media (orientation:landscape) and (max-height:500px){.bench-results{column-count:2;column-gap:24px}}
`;

function add<K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (text) made.textContent = text;
  if (className) made.className = className;
  to.append(made);
  return made;
}

const tenth = (ms: number) => ms.toFixed(1);

export function createBenchScreen(runAgain: () => void) {
  add(document.head, 'style', STYLE);
  const page = add(document.body, 'div', '', 'bench bench-strip');
  page.dataset.qa = 'bench';

  return {
    progress(what: string, share: number): void {
      page.replaceChildren();
      add(page, 'span', what);
      add(page, 'small', 'Phone test, about a minute. Leave the phone alone until the numbers come.');
      add(add(page, 'div', '', 'bench-bar'), 'i').style.width = `${Math.round(share * 100)}%`;
    },

    results(results: BenchResult[], device: string, trouble: string): void {
      page.className = 'bench bench-results';
      page.dataset.done = trouble ? 'trouble' : 'yes';
      page.replaceChildren();
      add(page, 'h1', trouble ? 'Phone test: not complete' : 'Done. Please take a screenshot.');
      if (trouble) add(page, 'p', trouble, 'bench-trouble');

      const rates = add(page, 'div', '', 'bench-rates');
      for (const place of Object.keys(PLACES) as (keyof typeof PLACES)[]) {
        const first = results.find((r) => BENCH_STEPS[r.step].place === place);
        if (!first) continue;
        const box = add(rates, 'div');
        add(box, 'b', String(Math.round(first.fps)));
        box.append(`frames a second, ${PLACES[place].label}`);
      }

      if (results.length) {
        const table = add(page, 'table');
        const head = add(table, 'tr');
        for (const title of ['', 'frames/s', 'game ms', 'graphics ms']) add(head, 'th', title);
        let place = '';
        for (const r of results) {
          const step = BENCH_STEPS[r.step];
          if (step.place !== place) {
            place = step.place;
            const row = add(table, 'tr', '', 'bench-place');
            add(row, 'td', `${PLACES[step.place].label}: ${r.triangles.toLocaleString('en')} triangles, ${r.calls.toLocaleString('en')} calls`).colSpan = 4;
          }
          const row = add(table, 'tr');
          for (const cell of [step.label, String(Math.round(r.fps)), tenth(r.mainMs), tenth(r.cardMs)]) add(row, 'td', cell);
        }
      }
      add(page, 'p', `${device} · ${APP_VERSION}. Nothing was sent anywhere.`);
      add(page, 'button', 'Run it again').addEventListener('click', runAgain);
    },
  };
}
