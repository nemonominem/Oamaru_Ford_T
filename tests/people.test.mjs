// C-141 street people: the walk keeps planted feet still, standing poses stay on the ground, neighbours differ, and
// every figure stays inside its drawing budget. The people modules are plain numbers, so nothing here needs a renderer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONE, BONE_COUNT, BONE_PARENT, BUILDS, jointsOf } from '../src/sim/people/builds.ts';
import { ACTION_IDS, GAITS, GAIT_OF, MANNERS, PersonMotion, POSE, POSE_LENGTH, STANCES, footAt, stancePose, strideM, walkPose } from '../src/sim/people/motion.ts';
import { abroad, alongErrand, bearing, DAILY_MIX, errandFor, Movers, pastime, RACE_MIX } from '../src/sim/people/crowd.ts';
import { STYLES, dressFor } from '../src/sim/people/outfits.ts';
import { buildFigure } from '../src/sim/people/figure.ts';
import { DRAW_RULES } from '../src/sim/render/drawBudget.ts';

// Forward kinematics with the same rotation order as streetPerson.ts (Z, then X, then Y).
const mul = (A, B) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0);
  return o;
};
const T = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const Rx = (a) => [1, 0, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, 0, Math.sin(a), Math.cos(a), 0];
const Ry = (a) => [Math.cos(a), 0, Math.sin(a), 0, 0, 1, 0, 0, -Math.sin(a), 0, Math.cos(a), 0];
const Rz = (a) => [Math.cos(a), -Math.sin(a), 0, 0, Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0];
const zxy = (x, y, z) => mul(Rz(z), mul(Rx(x), Ry(y)));
function bones(j, p) {
  const R = [];
  R[BONE.body] = Rz(p[POSE.bodyRoll]);
  R[BONE.pelvis] = zxy(p[POSE.pelvisPitch], p[POSE.pelvisYaw], p[POSE.pelvisRoll]);
  R[BONE.chest] = zxy(p[POSE.chestPitch], p[POSE.chestYaw], p[POSE.chestRoll]);
  R[BONE.head] = zxy(p[POSE.headPitch], p[POSE.headYaw], p[POSE.headRoll]);
  for (const s of [0, 1]) {
    const a = POSE.arm[s], l = POSE.leg[s];
    R[BONE.arm[s]] = zxy(p[a], p[a + 1], p[a + 2]);
    R[BONE.elbow[s]] = Rx(p[a + 3]);
    R[BONE.hand[s]] = Rx(p[a + 4]);
    R[BONE.leg[s]] = zxy(p[l], p[l + 5], p[l + 1]);
    R[BONE.knee[s]] = Rx(p[l + 2]);
    R[BONE.ankle[s]] = zxy(p[l + 3], p[l + 4], 0);
  }
  const W = [];
  for (let i = 0; i < BONE_COUNT; i++) {
    const q = BONE_PARENT[i];
    const at = (b, k) => (b < 0 ? 0 : j.rest[b * 3 + k]);
    const move = i === BONE.body ? [p[POSE.bodyX], p[POSE.bodyY], p[POSE.bodyZ]] : [0, 0, 0];
    const M = mul(T(at(i, 0) - at(q, 0) + move[0], at(i, 1) - at(q, 1) + move[1], at(i, 2) - at(q, 2) + move[2]), R[i]);
    W[i] = q < 0 ? M : mul(W[q], M);
  }
  return W;
}
const point = (M, v) => [0, 1, 2].map((r) => M[r * 4] * v[0] + M[r * 4 + 1] * v[1] + M[r * 4 + 2] * v[2] + M[r * 4 + 3]);
/** Heel, ball and toe under one ankle, in figure space. */
const sole = (j, M) => [-j.heel, j.ball, j.ball * 1.42].map((z) => point(M, [0, -j.ankleY, z]));

/** Is the middle of a hand inside the trunk? */
function handInside(b, j, W, s) {
  const hand = point(W[BONE.hand[s]], [0, -0.08 * (b.height / 1.73), 0]);
  const chest = W[BONE.chest];
  return Math.hypot((hand[0] - chest[3]) / (b.waist * 0.8), (hand[2] - chest[11]) / (b.depth * 0.75)) < 1 && hand[1] > j.hipY && hand[1] < j.shoulderY;
}

const SPEEDS = { man: 1.35, stout: 1.2, old: 1.05, lady: 1.15, child: 1.6 };

test('walk: a foot on the ground stays on its spot, through the real joints, for every build', () => {
  for (const [id, b] of Object.entries(BUILDS)) {
    const j = jointsOf(b);
    for (const [gaitId, speed] of [[GAIT_OF[id], SPEEDS[GAIT_OF[id]]], ['run', 4.2]]) {
      const g = GAITS[gaitId];
      const stride = strideM(b, g, speed);
      const pose = new Float32Array(POSE_LENGTH);
      const f = { z: 0, y: 0, pitch: 0, planted: false };
      let worst = 0;
      let lowest = Infinity;
      let last = null;
      const N = 240;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        walkPose(b, j, g, u, stride, pose);
        const pts = sole(j, bones(j, pose)[BONE.ankle[0]]);
        lowest = Math.min(lowest, ...pts.map((q) => q[1]));
        footAt(j, g, stride, u % 1, f);
        if (f.planted && last && i < N) {
          // Whatever part of the sole touches the ground (the lowest) must move back exactly as fast as the body moves on.
          let slip = Infinity;
          pts.forEach((q, k) => { if (q[1] < 0.012 && last[k][1] < 0.012) slip = Math.min(slip, Math.abs(q[2] - last[k][2] + stride / N)); });
          assert.ok(slip < Infinity, `${id} ${gaitId}: planted foot off the ground at ${u.toFixed(2)}`);
          worst = Math.max(worst, slip * N / stride);
        }
        last = f.planted ? pts : null;
        for (const s of [0, 1]) assert.ok(pose[POSE.leg[s] + 2] >= -1e-6, 'knees never bend forward');
      }
      // Slip as a share of the walking speed: the old legs swung on a sine and slid at up to 57% of it.
      assert.ok(worst < 0.12, `${id} ${gaitId}: planted foot slides at ${(worst * 100).toFixed(0)}% of walking speed`);
      assert.ok(lowest > -0.02, `${id} ${gaitId}: sole ${(-lowest * 100).toFixed(1)} cm under the ground`);
    }
  }
});

test('walk: driven by distance only; long skirts take shorter steps', () => {
  const m = new PersonMotion('man', 'gentleman', 'nothing', 3);
  const from = m.phase;
  const stride = strideM(m.build, m.gait, 1.3);
  for (let i = 0; i < 100; i++) m.step({ action: 'walk', dt: 1 / 60, elapsed: i / 60, movedM: stride / 100, speedMps: 1.3 });
  assert.ok(Math.abs(m.phase - from - 1) < 1e-6, 'one stride of ground is one cycle');
  const stopped = m.phase;
  for (let i = 0; i < 60; i++) m.step({ action: 'walk', dt: 1 / 60, elapsed: 2 + i / 60, movedM: 0, speedMps: 1.3 });
  assert.equal(m.phase, stopped, 'no ground covered, no steps');
  // A figure posed less often keeps every metre.
  const far = new PersonMotion('man', 'gentleman', 'nothing', 3);
  for (let i = 0; i < 120; i++) far.step({ action: 'walk', dt: 1 / 60, elapsed: i / 60, movedM: 0.02, speedMps: 1.2 }, 0.1);
  far.step({ action: 'walk', dt: 0.2, elapsed: 2.2, movedM: 0, speedMps: 1.2 }, 0.1);
  assert.ok(Math.abs((far.phase - from) * strideM(far.build, far.gait, 1.2) - 2.4) < 1e-6);
  assert.ok(strideM(BUILDS.woman, GAITS.lady, 1.15) / BUILDS.woman.height < 0.9 * strideM(BUILDS.man, GAITS.man, 1.15) / BUILDS.man.height);
});

test('a speed that wavers about the change from walk to run does not freeze the legs', () => {
  const m = new PersonMotion('man', 'worker', 'nothing', 2);
  let low = 9, high = -9;
  for (let i = 0; i < 180; i++) {
    m.step({ action: 'walk', dt: 1 / 60, elapsed: i / 60, movedM: 2.25 / 60, speedMps: i % 2 ? 2.2 : 2.35 });
    if (i > 40) { low = Math.min(low, m.pose[POSE.leg[0]]); high = Math.max(high, m.pose[POSE.leg[0]]); }
  }
  assert.ok(high - low > 0.7, `legs swing only ${(high - low).toFixed(2)} rad`);
});

test('standing and every reaction: both soles on the ground, hands clear of the inside of the body', () => {
  const pose = new Float32Array(POSE_LENGTH);
  for (const [id, b] of Object.entries(BUILDS)) {
    const j = jointsOf(b);
    for (const stance of Object.keys(STANCES)) {
      for (const side of [0, 1]) {
        stancePose(b, j, stance, side, 3, pose);
        const W = bones(j, pose);
        for (const s of [0, 1]) {
          for (const q of sole(j, W[BONE.ankle[s]])) assert.ok(Math.abs(q[1]) < 0.012, `${id} ${stance}: sole at ${q[1].toFixed(3)} m`);
          assert.ok(!handInside(b, j, W, s), `${id} ${stance}: hand ${s} inside the body`);
        }
      }
    }
    for (const action of ACTION_IDS) for (const holds of ['nothing', 'cane', 'bag']) {
      const m = new PersonMotion(id, 'worker', holds, 5);
      for (let i = 0; i < 90; i++) {
        m.step({ action, dt: 1 / 30, elapsed: i / 30, movedM: action === 'walk' ? 0.04 : 0.1, speedMps: action === 'walk' ? 1.2 : 3 });
        assert.ok(m.pose.every(Number.isFinite), `${id} ${action}: not a number`);
        const W = bones(j, m.pose);
        const low = Math.min(...[0, 1].flatMap((s) => sole(j, W[BONE.ankle[s]]).map((q) => q[1])));
        if (i > 30) for (const s of [0, 1]) assert.ok(!handInside(b, j, W, s), `${id} ${action} ${holds}: hand ${s} inside the body`);
        if (i > 20) assert.ok(low > -0.03 && (low < 0.03 || action === 'chase'), `${id} ${action}: feet at ${low.toFixed(3)} m`);
      }
    }
  }
});

test('nobody meets their twin: neighbours of a style differ in at least four things, and 24 in a row are all different', () => {
  for (const style of Object.keys(STYLES)) {
    const seen = new Set();
    let last = null;
    const plain = style === 'constable' || style === 'captain';
    for (let v = 0; v < 24; v++) {
      const d = dressFor(style, v);
      if (last && !plain) {
        const same = ['build', 'top', 'cloth', 'lower', 'hat', 'hatCloth', 'trim', 'face', 'prop', 'skin', 'hair'].filter((k) => d[k] !== last[k]);
        assert.ok(same.length >= 4, `${style} ${v - 1} and ${v} differ only in ${same}`);
        assert.notEqual(d.cloth, last.cloth);
      }
      seen.add(JSON.stringify(d));
      last = d;
    }
    assert.ok(seen.size >= (plain ? 6 : 18), `${style}: only ${seen.size} different people in 24`);
  }
  // C-141 keeps MANNERS and STANCES in step.
  for (const list of Object.values(MANNERS)) for (const s of list) assert.ok(STANCES[s]);
});

test('meshes: sound, inside the pedestrian budget, and cheaper with distance', () => {
  for (const style of Object.keys(STYLES)) {
    for (let v = 0; v < 6; v++) {
      const d = dressFor(style, v);
      const full = buildFigure(d, 0.0055, 0.004);
      const tris = full.indices.length / 3;
      const h = BUILDS[d.build].height;
      assert.ok(tris < 3000, `${style} ${v}: ${tris} triangles`);
      let low = Infinity, high = -Infinity;
      for (let i = 0; i < full.positions.length; i += 3) {
        low = Math.min(low, full.positions[i + 1]);
        high = Math.max(high, full.positions[i + 1]);
      }
      assert.ok(Math.abs(low) < 0.004, `${style} ${v}: stands ${low.toFixed(3)} m off the ground`);
      assert.ok(high > h - 0.02 && high < h + 0.12, `${style} ${v}: ${high.toFixed(2)} m tall with a hat`);
      for (const a of [full.positions, full.normals, full.colors, full.skinWeights]) assert.ok(a.every(Number.isFinite), `${style} ${v}`);
      for (let i = 0; i < full.skinWeights.length; i += 4) {
        const w = full.skinWeights[i] + full.skinWeights[i + 1] + full.skinWeights[i + 2] + full.skinWeights[i + 3];
        assert.ok(Math.abs(w - 1) < 1e-4, `${style} ${v}: weights add up to ${w}`);
      }
      const tiers = DRAW_RULES.tiers.map((t) => buildFigure(d, t.outlineErrorM, t.hiddenRadiusM).indices.length / 3);
      assert.ok(tiers[0] < tris && tiers[0] < 1500 && tiers[1] < 950 && tiers[1] < tiers[0], `${style} ${v}: ${tris} then ${tiers}`);
    }
  }
});

test('crowd: nobody cheers outside a race under way; in it most watch or talk, some clap, a few cheer, never together', () => {
  const tempers = Object.keys(RACE_MIX);
  for (const mix of [RACE_MIX, DAILY_MIX]) for (const t of tempers) assert.equal(Object.values(mix[t]).reduce((a, b) => a + b, 0), 100, t);
  const people = Array.from({ length: 150 }, (_, i) => ({ temper: tempers[i % 3], seed: i * 2.37 + 1 }));
  const share = (racerM) => {
    const n = { stand: 0, talk: 0, applaud: 0, cheer: 0 };
    let most = 0;
    for (let t = 0; t < 240; t += 0.5) {
      const now = people.map((p) => pastime(p.temper, p.seed, t, racerM));
      now.forEach((a) => n[a]++);
      most = Math.max(most, now.filter((a) => a === 'cheer').length / people.length);
    }
    const all = Object.values(n).reduce((a, b) => a + b, 0);
    return { ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / all])), most };
  };
  const daily = share(Infinity);
  assert.equal(daily.cheer + daily.applaud, 0);
  const race = share(5);
  assert.ok(race.stand + race.talk > 0.62, `watching or talking: ${race.stand + race.talk}`);
  assert.ok(race.applaud > 0.08 && race.applaud < 0.25 && race.cheer > 0.04 && race.cheer < 0.16, JSON.stringify(race));
  assert.ok(race.most < 0.22, `at one moment ${race.most} of the crowd cheer`);
  // The street wakes up person by person as a racer comes near.
  const wakes = [28, 24, 20, 16, 12].map((m) => people.filter((p) => ['cheer', 'applaud'].includes(pastime(p.temper, p.seed, 7, m))).length);
  assert.ok(wakes[0] < wakes[2] && wakes[2] < wakes[4], `${wakes}`);
});

test('crowd: only what moves turns heads, and only racers are worth a cheer', () => {
  const m = new Movers();
  assert.equal(m.near(0, 0).m, Infinity);
  m.add(3, 0, 0.2, true);
  m.add(0, 10, 5, false);
  m.add(0, -20, 5, true);
  const seen = m.near(0, 0);
  assert.deepEqual([seen.m, seen.z, seen.racerM], [10, 10, 20]);
  assert.ok(Math.abs(bearing(0, 1, 0) - Math.PI / 2) < 1e-9 && Math.abs(bearing(3, Math.sin(3.2), Math.cos(3.2)) - 0.2) < 1e-9);
});

test('cheering: in bursts, each person in their own time, and no straight arm held up', () => {
  const b = BUILDS.man, j = jointsOf(b);
  const crowd = Array.from({ length: 24 }, (_, i) => new PersonMotion('man', ['worker', 'gentleman', 'farmer', 'lady', 'child', 'officer'][i % 6], 'nothing', i + 1));
  let most = 0, raisedSteps = 0;
  const perPerson = crowd.map(() => 0);
  const N = 1200;
  for (let i = 0; i < N; i++) {
    let up = 0;
    crowd.forEach((m, k) => {
      m.step({ action: 'cheer', dt: 1 / 30, elapsed: i / 30 });
      const W = bones(j, m.pose);
      let raised = false;
      for (const s of [0, 1]) {
        const [sh, el, hand] = [BONE.arm[s], BONE.elbow[s], BONE.hand[s]].map((q) => [W[q][3], W[q][7], W[q][11]]);
        if (hand[1] < sh[1] + 0.02) continue;
        raised = true;
        const u = el.map((v, q) => v - sh[q]), f = hand.map((v, q) => v - el[q]);
        const cos = u.reduce((a, v, q) => a + v * f[q], 0) / Math.hypot(...u) / Math.hypot(...f);
        assert.ok(cos < Math.cos(0.45), `arm stretched to ${((Math.acos(cos) * 180) / Math.PI).toFixed(0)} degrees of straight`);
      }
      if (raised) { up++; perPerson[k]++; }
    });
    most = Math.max(most, up);
    raisedSteps += up;
  }
  assert.ok(raisedSteps / N / crowd.length < 0.3, `arms are up ${(raisedSteps / N / crowd.length).toFixed(2)} of the time`);
  assert.ok(most <= 14, `${most} of 24 have an arm up at once`);
  assert.ok(perPerson.every((n) => n < 0.5 * N));
});

test('C-186 anger: runners after the car use either arm, one or both, each in their own time, and mostly just run', () => {
  const manners = ['worker', 'gentleman', 'farmer', 'lady', 'child', 'worker'];
  const crowd = Array.from({ length: 24 }, (_, i) => new PersonMotion('man', manners[i % 6], 'nothing', i + 1));
  const still = Array.from({ length: 24 }, (_, i) => new PersonMotion('man', manners[i % 6], 'nothing', i + 1));
  const j = jointsOf(BUILDS.man);
  const raised = (m, s) => {
    const W = bones(j, m.pose);
    return W[BONE.hand[s]][7] > W[BONE.arm[s]][7] - 0.05;
  };
  for (const [people, input, share] of [[crowd, { action: 'chase', movedM: 4 / 30, speedMps: 4 }, 0.45], [still, { action: 'threaten' }, 0.6]]) {
    const used = people.map(() => [0, 0]);
    let up = 0;
    let most = 0;
    for (let i = 0; i < 900; i++) {
      let now = 0;
      people.forEach((m, k) => {
        m.step({ dt: 1 / 30, elapsed: i / 30, ...input });
        const arms = [0, 1].map((s) => raised(m, s));
        arms.forEach((a, s) => (used[k][s] += a ? 1 : 0));
        if (arms.some(Boolean)) now++;
      });
      up += now;
      most = Math.max(most, now);
    }
    assert.ok(up / 900 / 24 > 0.06 && up / 900 / 24 < share, `${input.action}: arms up ${(up / 900 / 24).toFixed(2)} of the time`);
    assert.ok(most < 20, `${input.action}: ${most} of 24 at once`);
    assert.ok(used.filter(([l, r]) => l > r).length >= 4 && used.filter(([l, r]) => r > l).length >= 4, 'left and right');
  }
});

test('C-187 errands: a way clear of what stands about, out and back, and never the whole street at once', () => {
  const wall = (x, z) => z > -1.6 && z < 2 && !(x > 3 && x < 4);
  const e = errandFor(3, 10, 20, 0, true, (x, z) => wall(x - 10, z - 20));
  assert.ok(e, 'the other way is free');
  for (let m = 0; m <= e.lengthM; m += 0.1) {
    const p = alongErrand(e, m);
    assert.ok(Math.hypot(p.x, p.z) < 0.35 || wall(p.x, p.z), `${p.x}, ${p.z}`);
  }
  const end = alongErrand(e, e.lengthM);
  assert.ok(Math.hypot(end.x, end.z) > 3);
  assert.equal(errandFor(3, 0, 0, 0, true, () => false), null);
  for (let t = 0; t < 300; t += 7) {
    const out = Array.from({ length: 60 }, (_, i) => abroad(i * 2.1, t)).filter(Boolean).length;
    assert.ok(out > 12 && out < 42, `${out} of 60 away`);
  }
});

test('walks: neighbours swing their arms differently and one step is not the copy of the last', () => {
  const swing = (seed) => {
    const m = new PersonMotion('woman', 'lady', 'nothing', seed);
    const peaks = [];
    for (let i = 0; i < 900; i++) {
      m.step({ action: 'walk', dt: 1 / 60, elapsed: i / 60, movedM: 1.3 / 60, speedMps: 1.3 });
      const cycle = Math.floor(m.phase);
      peaks[cycle] = Math.min(peaks[cycle] ?? 9, m.pose[POSE.arm[0]]);
    }
    return Object.values(peaks).slice(2, -1);
  };
  const all = [1, 2, 3, 4, 5, 6, 7, 8].map(swing);
  const own = all.map((peaks) => peaks.reduce((x, y) => x + y, 0) / peaks.length);
  assert.ok(all.filter((peaks) => Math.max(...peaks) - Math.min(...peaks) > 0.02).length >= 6, 'every step the same');
  assert.ok(Math.max(...own) - Math.min(...own) > 0.06, `people swing alike: ${own.map((v) => v.toFixed(2))}`);
});
