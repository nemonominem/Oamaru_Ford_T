// The figure check, part 2: every pose the game shows a figure in (poses.mjs), measured (measure.mjs) against LIMITS.
//   npx tsx tools/assets/figureCheck/check.mjs <id> [--dump file.json]
// prints {pose: {what was measured, "problems": [...]}} as its last line. build.py runs it after each build and writes the result to
// tools/assets/manifest.json; tests/figureCheck.test.mjs runs it on the committed models, so CI needs no Blender.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { armBuild, armsAtWheel, buriedHands, jointAngles, looks, pulledSkin } from './measure.mjs';
import { eachPose, FIGURES, withoutCanvas } from './poses.mjs';

const both = (name, make) => ({ [`${name}_L`]: make('L'), [`${name}_R`]: make('R') });

/** Bones above, at and below each joint, which way it folds, and the least and most bend in degrees. */
export const JOINTS = {
  person: {
    ...both('knee', (s) => ({ bones: [`thigh_${s}`, `shin_${s}`, `foot_${s}`], folds: 1, least: -5, most: 145 })),
    ...both('elbow', (s) => ({ bones: [`upperarm_${s}`, `forearm_${s}`, `hand_${s}`], least: 0, most: 145 })),
    ...both('wrist', (s) => ({ bones: [`forearm_${s}`, `hand_${s}`, `middle1_${s}`], least: 0, most: 70 })),
  },
  animal: {
    ...both('stifle', (s) => ({ bones: [`hind_${s}_upper`, `hind_${s}_lower`, `hind_${s}_cannon`], folds: 1, least: -5, most: 150 })),
    ...both('hock', (s) => ({ bones: [`hind_${s}_lower`, `hind_${s}_cannon`, `hind_${s}_pastern`], folds: -1, least: -5, most: 150 })),
    ...both('elbow', (s) => ({ bones: [`front_${s}_upper`, `front_${s}_lower`, `front_${s}_cannon`], folds: -1, least: -5, most: 150 })),
    ...both('carpus', (s) => ({ bones: [`front_${s}_lower`, `front_${s}_cannon`, `front_${s}_pastern`], folds: 1, least: -30, most: 160 })),
  },
};

/**
 * For a person or an animal of a person's size; the two areas shrink with the square of a smaller animal's size. Set on 25 Dec 2026 between the figures
 * accepted by eye (the driver at the wheel, the schoolboy, two dogs: at most 38, 60, 92, 13) and two skirts torn at the knees
 * (crumpled 390 to 558, pulled 156 to 179). Raise one only with a picture that shows why.
 */
export const LIMITS = { insideCm2: 40, crumpledCm2: 150, pulledM: 0.1, buriedM: 0.02 };
/** A kilt has metres of cloth in its pleats, and a step opens them: between two of its bones an edge may grow by this much (metres; seen on the piper's run). */
export const PLEATS = { bones: /^kilt/, openM: 0.15 };
/**
 * How a person's arms are built (measure.mjs, armBuild), looked at in the pose "idle". A forearm is 0.78 of the upper arm and a hanging wrist is at 0.485 of
 * the height (Drillis and Contini). Set on 26 Dec 2026, when Gilles found his figure's arms too long (1.02 and 0.449; Amanda's about the same):
 * the figures nobody has complained of have 0.79 to 0.94 and 0.46 to 0.52.
 */
export const ARMS = { forearm: [0.65, 0.96], wristAt: [0.455, 0.53], sides: 0.03 };
/**
 * The arms of a driver at the wheel, straight on and at full lock (measure.mjs, armsAtWheel): degrees, and shares of thickness. Set on 26 Dec 2026, when Gilles
 * found Archie's elbows "all broken" in a figure that passed every other rule: his bent 82 to 87 degrees and stood out 40 to 45, Miss Upperlip's 65 to 69 and
 * 35 to 37. In the drivers Gilles has accepted (himself, Amanda, Arthur) the elbows bend 40 to 53 and stand out 21 to 32. Mostly a matter of where the figure
 * sits (`sitsForward`, `pressBack`), then of `elbowPole`; a sleeve too thick below the elbow is `sleeveSlim`.
 */
export const AT_WHEEL = { bend: 64, sideways: 34, forearm: 0.92, elbowKept: [0.85, 1.15] };
const WHEEL_POSES = ['at the wheel', 'wheel hard left', 'wheel hard right'];
const MAN_M = 1.7;

/** Largest side of the resting figure over a man's height, at most 1. */
function sizeOf(skin) {
  let most = 0;
  for (let axis = 0; axis < 3; axis++) {
    let lo = Infinity, hi = -Infinity;
    for (const i of skin.index) { lo = Math.min(lo, skin.rest[3 * i + axis]); hi = Math.max(hi, skin.rest[3 * i + axis]); }
    most = Math.max(most, hi - lo);
  }
  return Math.min(1, (most * skin.scale) / MAN_M);
}

const round = (x, digits = 0) => Math.round(x * 10 ** digits) / 10 ** digits;

/** What is wrong with the arms themselves, whatever the pose. */
export function armProblems({ forearm, wristAt, sides }, limits = ARMS) {
  const problems = [];
  const within = (x, [least, most]) => x >= least && x <= most;
  if (!within(forearm, limits.forearm)) problems.push(`the forearm is ${round(forearm, 2)} of the upper arm (${limits.forearm.join(' to ')})`);
  if (!within(wristAt, limits.wristAt)) problems.push(`a hanging wrist is at ${round(wristAt, 3)} of the height (${limits.wristAt.join(' to ')})`);
  if (sides > limits.sides) problems.push(`one arm is ${round(sides * 100, 1)} % longer than the other (at most ${limits.sides * 100})`);
  return problems;
}

/** What is wrong with the arms of somebody at the wheel. */
export function wheelArmProblems({ bend, sideways, forearm, elbowKept }, limits = AT_WHEEL) {
  const problems = [];
  if (bend > limits.bend) problems.push(`an elbow is bent ${round(bend)} degrees at the wheel (at most ${limits.bend}): sits too near it`);
  if (sideways > limits.sideways) problems.push(`an elbow stands out ${round(sideways)} degrees sideways (at most ${limits.sideways})`);
  if (forearm > limits.forearm) problems.push(`the sleeve is ${round(forearm, 2)} as thick on the forearm as on the upper arm (at most ${limits.forearm})`);
  if (elbowKept < limits.elbowKept[0] || elbowKept > limits.elbowKept[1]) problems.push(`the bent elbow is ${round(elbowKept, 2)} as thick as the straight one (${limits.elbowKept.join(' to ')})`);
  return problems;
}

/** Measures one pose; `problems` says in words what is past its limit. */
export function checkPose(skin, kind, limits = LIMITS) {
  const { inside, crumpled } = looks(skin);
  const pleated = (bone) => PLEATS.bones.test(bone);
  const pleats = pulledSkin(skin, pleated);
  const pulled = pulledSkin(skin, (bone) => !pleated(bone));
  const hands = kind === 'person' ? buriedHands(skin) : null;
  const joints = jointAngles(skin.joints, JOINTS[kind]);
  const share = kind === 'animal' ? sizeOf(skin) ** 2 : 1;
  const most = { inside: Math.max(4, round(limits.insideCm2 * share)), crumpled: Math.max(4, round(limits.crumpledCm2 * share)) };
  const problems = [];
  if (inside.cm2 > most.inside) problems.push(`${round(inside.cm2)} cm2 of its inside shows at ${inside.at}, seen from ${inside.view} (at most ${most.inside})`);
  if (crumpled.cm2 > most.crumpled) problems.push(`${round(crumpled.cm2)} cm2 of crumpled surface at ${crumpled.at}, seen from ${crumpled.view} (at most ${most.crumpled})`);
  if (pulled.m > limits.pulledM) problems.push(`skin pulled ${round(pulled.m * 1000)} mm at ${pulled.at} (at most ${limits.pulledM * 1000})`);
  if (pleats.m > PLEATS.openM) problems.push(`pleats opened ${round(pleats.m * 1000)} mm at ${pleats.at} (at most ${PLEATS.openM * 1000})`);
  for (const side of ['L', 'R']) if (hands && hands[side] > limits.buriedM) problems.push(`hand_${side} is ${round(hands[side] * 1000)} mm inside the body (at most ${limits.buriedM * 1000})`);
  for (const [name, deg] of Object.entries(joints)) {
    const { least, most } = JOINTS[kind][name];
    if (deg < least || deg > most) problems.push(`${name} bends ${round(deg)} degrees (${least} to ${most})`);
  }
  return {
    measured: {
      insideCm2: round(inside.cm2), crumpledCm2: round(crumpled.cm2), pulledMm: round(pulled.m * 1000),
      ...(pleats.at ? { pleatsMm: round(pleats.m * 1000) } : {}),
      ...(hands ? { buriedMm: round(Math.max(hands.L, hands.R) * 1000) } : {}),
    },
    problems,
  };
}

export async function checkFigure(id, onSkin = () => {}) {
  const { kind } = FIGURES[id];
  const poses = {};
  await eachPose(id, async (name, skin) => {
    const { measured, problems: found } = checkPose(skin, kind);
    if (kind === 'person' && /^idle( 1\/|$)/.test(name)) {
      const arms = armBuild(skin);
      Object.assign(measured, { forearmShare: round(arms.forearm, 2), wristAt: round(arms.wristAt, 3), armsDiffer: round(arms.sides, 3) });
      found.push(...armProblems(arms));
    }
    if (kind === 'person' && WHEEL_POSES.includes(name)) {
      const arms = armsAtWheel(skin);
      Object.assign(measured, { elbowBends: round(arms.bend), elbowSideways: round(arms.sideways), forearmThick: round(arms.forearm, 2), elbowKept: round(arms.elbowKept, 2) });
      found.push(...wheelArmProblems(arms));
    }
    poses[name] = { ...measured, problems: found };
    await onSkin(name, skin);
  });
  return poses;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const id = process.argv[2];
  const dumpTo = process.argv[process.argv.indexOf('--dump') + 1 || Infinity];
  if (!FIGURES[id]) {
    console.error(`no row for ${id} in tools/assets/figureCheck/poses.mjs: say there in which poses the game shows it`);
    process.exitCode = 2;
  } else {
    withoutCanvas();
    const dump = {};
    const mm = (a) => Array.from(a, (x) => round(x, 5));
    const out = await checkFigure(id, (name, s) => {
      if (dumpTo) dump[name] = { posed: mm(s.posed), index: s.index, uv: mm(s.uv), colour: mm(s.colour), joints: s.joints };
    });
    if (dumpTo) writeFileSync(dumpTo, JSON.stringify(dump));
    console.log(JSON.stringify(out));
  }
}
