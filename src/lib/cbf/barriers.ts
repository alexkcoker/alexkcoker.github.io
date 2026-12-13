import { WORLD, type Obstacle, type Params } from './types.ts';

/**
 * Braking-distance barrier for a circular obstacle under double-integrator
 * dynamics (p' = v, v' = u):
 *
 *   h(p, v) = sqrt(2 * a_brake * (||p - c|| - R)) + n^T v,   n = (p - c)/||p - c||
 *
 * (implemented with a small shift inside the sqrt, see brakeTerm)
 *
 * where R = r + robotRadius (+ a small margin). n^T v is the approach rate
 * (negative while closing in), and the sqrt term is the fastest closing speed
 * from which braking at a_brake still stops the robot before contact. So
 * h >= 0 means "can still brake in time". Because h depends on v, the safe
 * set {h >= 0} at a given velocity stretches away from the direction of
 * travel and grows back as the robot slows. That's what the overlay shows.
 *
 * h has relative degree 1 in u (dh/dv = n), so the CBF condition
 * hdot + alpha*h >= 0 is linear in u:  n^T u >= -alpha*h - Lf h.
 *
 * Why a_brake = 0.8 * a_max and not a_max: when the robot sits exactly on
 * h = 0 and closing, holding h there needs about a_brake of deceleration
 * along n. If a_brake used the full actuator limit, there would be nothing
 * left for sideways acceleration (to steer around) or for a second obstacle,
 * and the QP would go infeasible right at the boundary. The 20% headroom is
 * what keeps the filter feasible in practice.
 *
 * The map edges get the same barrier as half-planes (no curvature term), so
 * in CBF mode the walls are handled by the same QP rather than by a clamp
 * the model doesn't know about.
 */

/**
 * Shift (m) in the square root, see brakeTerm. The plain sqrt(2 aB d) has an
 * infinite slope at d = 0, so Lf h = (aB / s) n^T v blows up as the robot
 * slides along the boundary; one 1/120 s step that overshoots to d < 0 then
 * makes the QP demand a huge push and go infeasible. That was measured, not
 * guessed: fallback rates went up ~7x in the randomized test without it.
 */
const SQRT_SHIFT = 0.02;
/** Below d = -SQRT_SHIFT/2 (deep inside), continue linearly. */
const D_KNEE = -SQRT_SHIFT / 2;

/** Scratch output for one barrier: value, unit normal, and drift term Lf h. */
export interface BarrierRow {
  h: number;
  nx: number;
  ny: number;
  /** Lf h = dh/dp . v (the part of hdot that does not depend on u). */
  lf: number;
}

export function aBrake(params: Params): number {
  return params.brakeFraction * params.aMax;
}

/**
 * The "can still brake" speed for clearance d, as a shifted square root:
 *
 *   s(d) = sqrt(2 aB (d + delta)) - sqrt(2 aB delta),   delta = SQRT_SHIFT
 *
 * s(0) = 0 still, and s(d) <= sqrt(2 aB d) for d >= 0, so this safe set is a
 * (slightly) smaller subset of the plain braking-distance set: never less
 * safe. Holding h = 0 still needs at most aB of deceleration along n, so the
 * a_max headroom argument above still holds. Its slope at contact is finite
 * (aB / sqrt(2 aB delta)), which keeps the QP well-conditioned. Inside the
 * obstacle it continues smoothly and negative (only the overlay sees that).
 * Returns the value; writes the slope ds/dd into slopeOut[0].
 */
const slopeOut = new Float64Array(1);
function brakeTerm(d: number, aB: number): number {
  const c = Math.sqrt(2 * aB * SQRT_SHIFT);
  if (d >= D_KNEE) {
    const root = Math.sqrt(2 * aB * (d + SQRT_SHIFT));
    slopeOut[0] = aB / root;
    return root - c;
  }
  const rootK = Math.sqrt(2 * aB * (D_KNEE + SQRT_SHIFT));
  slopeOut[0] = aB / rootK;
  return rootK - c + slopeOut[0] * (d - D_KNEE);
}

/** Evaluates h_i and its constraint data for one obstacle into `out`. */
export function evalBarrier(
  px: number,
  py: number,
  vx: number,
  vy: number,
  o: Obstacle,
  params: Params,
  aB: number,
  out: BarrierRow,
): void {
  let dx = px - o.x;
  let dy = py - o.y;
  let r = Math.hypot(dx, dy);
  if (r < 1e-9) {
    // Exactly at the center: any normal works; the state is deep inside anyway.
    dx = 1;
    dy = 0;
    r = 1e-9;
  }
  const nx = dx / r;
  const ny = dy / r;
  const s = brakeTerm(r - (o.r + params.robotRadius + params.margin), aB);
  const vn = nx * vx + ny * vy;
  const slope = slopeOut[0];
  const vt2 = Math.max(0, vx * vx + vy * vy - vn * vn);
  out.h = s + vn;
  out.nx = nx;
  out.ny = ny;
  // d/dp s(|p-c| - R) = s'(d) n ;  d/dp (n^T v) = (I - n n^T) v / r
  out.lf = slope * vn + vt2 / r;
}

/** Number of wall barriers (left, right, bottom, top). */
export const WALL_COUNT = 4;
const WALL_NX = [1, -1, 0, 0];
const WALL_NY = [0, 0, 1, -1];

function wallDistance(i: number, px: number, py: number, params: Params): number {
  const inset = params.robotRadius + params.margin;
  switch (i) {
    case 0:
      return px - inset;
    case 1:
      return WORLD.w - px - inset;
    case 2:
      return py - inset;
    default:
      return WORLD.h - py - inset;
  }
}

/** Half-plane version of the braking barrier for map edge i. */
export function evalWall(
  i: number,
  px: number,
  py: number,
  vx: number,
  vy: number,
  params: Params,
  aB: number,
  out: BarrierRow,
): void {
  const nx = WALL_NX[i];
  const ny = WALL_NY[i];
  const s = brakeTerm(wallDistance(i, px, py, params), aB);
  const slope = slopeOut[0];
  const vn = nx * vx + ny * vy;
  out.h = s + vn;
  out.nx = nx;
  out.ny = ny;
  out.lf = slope * vn;
}

/** Barrier value only, with no gradient. Cheap enough for the overlay grid. */
export function barrierValue(
  px: number,
  py: number,
  vx: number,
  vy: number,
  o: Obstacle,
  params: Params,
  aB: number,
): number {
  const dx = px - o.x;
  const dy = py - o.y;
  const r = Math.max(Math.hypot(dx, dy), 1e-9);
  const s = brakeTerm(r - (o.r + params.robotRadius + params.margin), aB);
  return s + (dx * vx + dy * vy) / r;
}

function wallValue(i: number, px: number, py: number, vx: number, vy: number, params: Params, aB: number): number {
  return brakeTerm(wallDistance(i, px, py, params), aB) + WALL_NX[i] * vx + WALL_NY[i] * vy;
}

/**
 * Soft-min: h_soft = -(1/kappa) log sum exp(-kappa h_i). It is always
 * <= min h_i, by up to ln(N)/kappa when N barriers tie (ln 2 / kappa for the
 * two walls of a gap). Computed around the true min for numerical stability.
 */
export function softMin(values: ArrayLike<number>, n: number, kappa: number): number {
  let m = Infinity;
  for (let i = 0; i < n; i++) if (values[i] < m) m = values[i];
  if (!Number.isFinite(m)) return m;
  let z = 0;
  for (let i = 0; i < n; i++) z += Math.exp(-kappa * (values[i] - m));
  return m - Math.log(z) / kappa;
}

const scratchVals = new Float64Array(256);

/**
 * Composite barrier at (p, v), the quantity the overlay shades and the
 * readout reports: exact min over every obstacle and wall barrier, or the
 * soft-min of them when that mode is selected.
 */
export function compositeBarrier(
  px: number,
  py: number,
  vx: number,
  vy: number,
  obstacles: readonly Obstacle[],
  params: Params,
  composition: Params['composition'] = params.composition,
): number {
  const aB = aBrake(params);
  const n = Math.min(obstacles.length, scratchVals.length - WALL_COUNT);
  let m = Infinity;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const h = barrierValue(px, py, vx, vy, obstacles[i], params, aB);
    scratchVals[k++] = h;
    if (h < m) m = h;
  }
  for (let i = 0; i < WALL_COUNT; i++) {
    const h = wallValue(i, px, py, vx, vy, params, aB);
    scratchVals[k++] = h;
    if (h < m) m = h;
  }
  return composition === 'soft' ? softMin(scratchVals, k, params.kappa) : m;
}

/** Signed clearance to the nearest inflated obstacle (< 0 means contact). */
export function minClearance(
  px: number,
  py: number,
  obstacles: readonly Obstacle[],
  robotRadius: number,
): number {
  let m = Infinity;
  for (const o of obstacles) {
    const d = Math.hypot(px - o.x, py - o.y) - (o.r + robotRadius);
    if (d < m) m = d;
  }
  return m;
}
