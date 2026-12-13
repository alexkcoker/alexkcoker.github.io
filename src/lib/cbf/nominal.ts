import type { Obstacle, Params } from './types.ts';

/** PD go-to-goal gains. kd ≈ 2*sqrt(kp) gives near-critical damping. */
export const PD_GAINS = { kp: 1.2, kd: 2.2 } as const;

/** u_nom = kp (goal - p) - kd v, clipped to the input box. */
export function pdControl(
  px: number,
  py: number,
  vx: number,
  vy: number,
  gx: number,
  gy: number,
  aMax: number,
  out: { x: number; y: number },
): void {
  const ux = PD_GAINS.kp * (gx - px) - PD_GAINS.kd * vx;
  const uy = PD_GAINS.kp * (gy - py) - PD_GAINS.kd * vy;
  out.x = Math.max(-aMax, Math.min(aMax, ux));
  out.y = Math.max(-aMax, Math.min(aMax, uy));
}

/**
 * Influence distance of the penalty: obstacles further than this (measured
 * from the inflated boundary) contribute nothing.
 */
export const PENALTY_RANGE = 1.2;
/** Clearance floor so 1/d stays finite at and past contact. */
const D_FLOOR = 0.03;

/**
 * Classic repulsive potential (Khatib 1986), the standard cost-function
 * alternative to a filter:
 *   U(d) = 1/2 (1/d - 1/d0)^2  for d < d0,   force = -dU/dp = (1/d - 1/d0)/d^2 * n
 * Adds `weight * force` to `out`. Note it depends only on position, not on
 * velocity, which is why it can't tell a fast approach from a slow one.
 */
export function addRepulsion(
  px: number,
  py: number,
  obstacles: readonly Obstacle[],
  params: Params,
  weight: number,
  out: { x: number; y: number },
): void {
  for (const o of obstacles) {
    const dx = px - o.x;
    const dy = py - o.y;
    const r = Math.max(Math.hypot(dx, dy), 1e-9);
    const d = Math.max(r - (o.r + params.robotRadius), D_FLOOR);
    if (d >= PENALTY_RANGE) continue;
    const mag = (weight * (1 / d - 1 / PENALTY_RANGE)) / (d * d);
    out.x += (mag * dx) / r;
    out.y += (mag * dy) / r;
  }
}

/** The same potential as a scalar cost, for MPPI's penalty mode. */
export function penaltyCost(
  px: number,
  py: number,
  obstacles: readonly Obstacle[],
  robotRadius: number,
): number {
  let c = 0;
  for (const o of obstacles) {
    const r = Math.hypot(px - o.x, py - o.y);
    const d = Math.max(r - (o.r + robotRadius), D_FLOOR);
    if (d >= PENALTY_RANGE) continue;
    const t = 1 / d - 1 / PENALTY_RANGE;
    c += 0.5 * t * t;
  }
  return c;
}
