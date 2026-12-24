const R = await import('/home/user/review-main/src/sim/railway.ts');
const FAR = { x: 0, z: 100 };
const DT = 1 / 120;
function sim(sec, hourFn, weekday, label) {
  const rw = R.createRailway();
  let last = null; const ev = [];
  let closedSec = 0, firstClose = null;
  for (let i = 0; i < sec / DT; i++) {
    const t = i * DT;
    const hour = hourFn(t);
    rw.step(DT, { hour, weekday, car: FAR });
    const tr = rw.train();
    if (tr && tr !== last) ev.push(`${t.toFixed(0)}s launch ${tr.movement.id} shown ${hour.toFixed(2)} clock ${rw.clock().toFixed(2)}`);
    if (!tr && last) ev.push(`${t.toFixed(0)}s gone`);
    const c = rw.crossings[0];
    if (c.closed) { closedSec += DT; if (firstClose === null || !sim.prevClosed) ev.push(`${t.toFixed(0)}s thames closes, shown hour ${hour.toFixed(2)}`); firstClose = t; }
    sim.prevClosed = c.closed;
    last = tr;
  }
  console.log('---', label, 'closed total', closedSec.toFixed(0), 's of', sec);
  console.log(ev.join('\n'));
}
sim(900, () => 14, 'Saturday', 'default Sat 14:00 standing');
sim(900, () => 14, 'Tuesday', 'Tue 14:00 standing');
sim(450, () => 20, 'Tuesday', 'Tue 20:00 standing');
sim(450, () => 10.2, 'Tuesday', 'Tue 10.2 standing');
// auto clock: hour advances 0.45 h per second, updated once per 1/60 s frame (2 ticks)
sim(600, (t) => (14 + Math.floor(t * 60) / 60 * 0.45) % 24, 'Tuesday', 'Tue auto time-lapse');
sim(300, (t) => (14 + Math.floor(t * 60) / 60 * 0.45) % 24, 'Sunday', 'Sun auto');
// menu: change hour while train on the crossing
sim(260, (t) => (t < 190 ? 14 : 22), 'Saturday', 'Sat 14 -> 22 at 190 s');
console.log('lead S', (338.6858-20.04)/6/150, 'len', R.MAIN_LINE.length);
