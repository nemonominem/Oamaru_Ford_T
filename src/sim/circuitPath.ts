import { CIRCUIT_CHECKPOINTS, CIRCUIT_LEGS, CIRCUIT_LOOP_POINTS, type CircuitLeg } from './terrain';

export interface CircuitSample {
  x: number;
  z: number;
  yaw: number;
  fx: number;
  fz: number;
  nx: number;
  nz: number;
}

export interface CircuitProjection {
  dist: number;
  laneOffset: number;
  yaw: number;
  fx: number;
  fz: number;
  nx: number;
  nz: number;
}

type CircuitPiece =
  | {
      kind: 'straight';
      x1: number;
      z1: number;
      x2: number;
      z2: number;
      len: number;
      yaw: number;
      fx: number;
      fz: number;
      nx: number;
      nz: number;
    }
  | {
      kind: 'arc';
      cx: number;
      cz: number;
      radius: number;
      yaw0: number;
      deltaYaw: number;
      turnSign: number;
      len: number;
    };

export function wrapCircuitAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Corner fillet radius tuned to keep all lane offsets [-5.5..+5.5] cleanly inside
// Oamaru's 14m-wide paved street intersections and clear of building/footpath kerbs.
export const CIRCUIT_CORNER_RADIUS = 8.0;

// Distance origin shifted 8m east of vertex 0 (-104, 0) so straight-away Harbour St
// progress coordinates (e.g., Start/Finish banner at dist = 48 -> x = -56) stay unchanged.
const CIRCUIT_DIST_ORIGIN = 8.0;

const CIRCUIT_PIECES: CircuitPiece[] = [];
let COMPUTED_TOTAL_LEN = 0;

{
  const pts = CIRCUIT_LOOP_POINTS;
  const n = pts.length;
  const edges = pts.map(([x1, z1], i) => {
    const [x2, z2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const fx = dx / len;
    const fz = dz / len;
    const nx = -fz;
    const nz = fx;
    const yaw = Math.atan2(dx, dz);
    return { x1, z1, x2, z2, len, fx, fz, nx, nz, yaw };
  });

  const setbacks = edges.map((_, i) => {
    const prev = edges[(i - 1 + n) % n];
    const curr = edges[i];
    const absTurn = Math.abs(wrapCircuitAngle(curr.yaw - prev.yaw));
    const maxAllowed = Math.min(prev.len, curr.len) * 0.42;
    const tanHalf = Math.tan(absTurn * 0.5);
    const desired = tanHalf > 1e-4 ? CIRCUIT_CORNER_RADIUS * tanHalf : 0;
    return Math.min(desired, maxAllowed);
  });

  for (let i = 0; i < n; i++) {
    const curr = edges[i];
    const next = edges[(i + 1) % n];
    const sbStart = setbacks[i];
    const sbEnd = setbacks[(i + 1) % n];

    const sx = curr.x1 + curr.fx * sbStart;
    const sz = curr.z1 + curr.fz * sbStart;
    const ex = curr.x2 - curr.fx * sbEnd;
    const ez = curr.z2 - curr.fz * sbEnd;
    const sLen = Math.hypot(ex - sx, ez - sz);

    if (sLen > 0.05) {
      CIRCUIT_PIECES.push({
        kind: 'straight',
        x1: sx,
        z1: sz,
        x2: ex,
        z2: ez,
        len: sLen,
        yaw: curr.yaw,
        fx: curr.fx,
        fz: curr.fz,
        nx: curr.nx,
        nz: curr.nz,
      });
      COMPUTED_TOTAL_LEN += sLen;
    }

    const deltaYaw = wrapCircuitAngle(next.yaw - curr.yaw);
    const absTurn = Math.abs(deltaYaw);
    if (absTurn > 0.01 && sbEnd > 0.05) {
      const turnSign = deltaYaw >= 0 ? 1 : -1;
      const radius = sbEnd / Math.tan(absTurn * 0.5);
      const cx = ex - turnSign * radius * curr.nx;
      const cz = ez - turnSign * radius * curr.nz;
      const arcLen = radius * absTurn;
      CIRCUIT_PIECES.push({
        kind: 'arc',
        cx,
        cz,
        radius,
        yaw0: curr.yaw,
        deltaYaw,
        turnSign,
        len: arcLen,
      });
      COMPUTED_TOTAL_LEN += arcLen;
    }
  }
}

export const TOTAL_CIRCUIT_LEN = COMPUTED_TOTAL_LEN;

export function sampleCircuitLoop(distAlong: number, laneOffset: number): CircuitSample {
  let d =
    (((distAlong - CIRCUIT_DIST_ORIGIN) % TOTAL_CIRCUIT_LEN) + TOTAL_CIRCUIT_LEN) %
    TOTAL_CIRCUIT_LEN;
  for (let i = 0; i < CIRCUIT_PIECES.length; i++) {
    const piece = CIRCUIT_PIECES[i];
    if (d <= piece.len || i === CIRCUIT_PIECES.length - 1) {
      const u = Math.min(1, Math.max(0, d / piece.len));
      if (piece.kind === 'straight') {
        return {
          x: piece.x1 + (piece.x2 - piece.x1) * u + piece.nx * laneOffset,
          z: piece.z1 + (piece.z2 - piece.z1) * u + piece.nz * laneOffset,
          yaw: piece.yaw,
          fx: piece.fx,
          fz: piece.fz,
          nx: piece.nx,
          nz: piece.nz,
        };
      }
      const yaw = wrapCircuitAngle(piece.yaw0 + piece.deltaYaw * u);
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const nx = -fz;
      const nz = fx;
      const radialOffset = piece.turnSign * piece.radius + laneOffset;
      return {
        x: piece.cx + radialOffset * nx,
        z: piece.cz + radialOffset * nz,
        yaw,
        fx,
        fz,
        nx,
        nz,
      };
    }
    d -= piece.len;
  }
  return { x: -96, z: 0, yaw: Math.PI / 2, fx: 1, fz: 0, nx: 0, nz: 1 };
}

export function projectToCircuitLoop(px: number, pz: number): CircuitProjection {
  let bestDistSq = Infinity;
  let bestLocalDist = 0;
  let bestLane = 0;
  let bestYaw = 0;
  let bestFx = 1;
  let bestFz = 0;
  let bestNx = 0;
  let bestNz = 1;
  let accum = 0;

  for (let i = 0; i < CIRCUIT_PIECES.length; i++) {
    const piece = CIRCUIT_PIECES[i];
    if (piece.kind === 'straight') {
      const dx = piece.x2 - piece.x1;
      const dz = piece.z2 - piece.z1;
      const lenSq = piece.len * piece.len || 1;
      const t = Math.max(0, Math.min(1, ((px - piece.x1) * dx + (pz - piece.z1) * dz) / lenSq));
      const projX = piece.x1 + dx * t;
      const projZ = piece.z1 + dz * t;
      const ex = px - projX;
      const ez = pz - projZ;
      const dSq = ex * ex + ez * ez;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestLocalDist = accum + t * piece.len;
        bestLane = ex * piece.nx + ez * piece.nz;
        bestYaw = piece.yaw;
        bestFx = piece.fx;
        bestFz = piece.fz;
        bestNx = piece.nx;
        bestNz = piece.nz;
      }
    } else {
      const rx = px - piece.cx;
      const rz = pz - piece.cz;
      const rMag = Math.hypot(rx, rz);
      let u = 0.5;
      if (rMag > 1e-4) {
        // Point on centerline arc satisfies (P - C) = turnSign * R * N(yaw), with N = (-cos yaw, sin yaw)
        const ux = (rx * piece.turnSign) / rMag;
        const uz = (rz * piece.turnSign) / rMag;
        const candYaw = Math.atan2(uz, -ux);
        const relYaw = wrapCircuitAngle(candYaw - piece.yaw0);
        u = Math.max(0, Math.min(1, relYaw / piece.deltaYaw));
      }
      const yaw = wrapCircuitAngle(piece.yaw0 + piece.deltaYaw * u);
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const nx = -fz;
      const nz = fx;
      const projX = piece.cx + piece.turnSign * piece.radius * nx;
      const projZ = piece.cz + piece.turnSign * piece.radius * nz;
      const ex = px - projX;
      const ez = pz - projZ;
      const dSq = ex * ex + ez * ez;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestLocalDist = accum + u * piece.len;
        bestLane = ex * nx + ez * nz;
        bestYaw = yaw;
        bestFx = fx;
        bestFz = fz;
        bestNx = nx;
        bestNz = nz;
      }
    }
    accum += piece.len;
  }

  const dist =
    (((bestLocalDist + CIRCUIT_DIST_ORIGIN) % TOTAL_CIRCUIT_LEN) + TOTAL_CIRCUIT_LEN) %
    TOTAL_CIRCUIT_LEN;
  return {
    dist,
    laneOffset: bestLane,
    yaw: bestYaw,
    fx: bestFx,
    fz: bestFz,
    nx: bestNx,
    nz: bestNz,
  };
}

/** Where the start and finish line lies along the circuit, m: at the first checkpoint. */
export const START_LINE_DIST = Math.round(projectToCircuitLoop(CIRCUIT_CHECKPOINTS[0].x, CIRCUIT_CHECKPOINTS[0].z).dist * 1000) / 1000;

/**
 * Where a place of a leg lies along the circuit, m: `share` 0 at the corner where the leg begins, 1 at the one where it ends. Say
 * places on the circuit like this, never as a number of metres: they stay in their street when the circuit changes.
 */
export function circuitDist(leg: CircuitLeg, share: number): number {
  const i = CIRCUIT_LEGS.indexOf(leg);
  const [x1, z1] = CIRCUIT_LOOP_POINTS[i];
  const [x2, z2] = CIRCUIT_LOOP_POINTS[(i + 1) % CIRCUIT_LOOP_POINTS.length];
  return projectToCircuitLoop(x1 + (x2 - x1) * share, z1 + (z2 - z1) * share).dist;
}

/** Metres driven from the start line to a place on the circuit, on the first lap. */
export const metresFromStart = (dist: number): number => (dist - START_LINE_DIST + TOTAL_CIRCUIT_LEN) % TOTAL_CIRCUIT_LEN;

/**
 * The nearest place on the circuit, going backwards from `distAlong`, whose centre is at least `clearM` from every
 * point in `keepClear`. Used when the traffic is put back on its starting marks around a car that is already standing
 * somewhere (a QA scenario jump, C-135): the start marks do not know where the car is.
 */
export function clearCircuitDistance(
  distAlong: number,
  laneOffset: number,
  keepClear: readonly { x: number; z: number }[],
  clearM: number
): number {
  for (let back = 0; back < TOTAL_CIRCUIT_LEN; back += 1) {
    const p = sampleCircuitLoop(distAlong - back, laneOffset);
    if (keepClear.every((k) => Math.hypot(p.x - k.x, p.z - k.z) >= clearM)) return distAlong - back;
  }
  return distAlong;
}
