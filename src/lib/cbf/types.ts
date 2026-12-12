/**
 * Shared types for the CBF sandbox. Everything under src/lib/cbf is plain
 * TypeScript with no React/DOM, so the same code runs in the browser and in
 * the Node verification script (scripts/verify-cbf.ts).
 *
 * Imports in this folder use explicit `.ts` extensions so Node can execute
 * the files directly via its built-in type stripping (no tsx/ts-node dep);
 * tsconfig's `allowImportingTsExtensions` makes that legal for tsc/Next.
 */

/** A circular obstacle: center (x, y) and physical radius r, in metres. */
export interface Obstacle {
  x: number;
  y: number;
  r: number;
}

/** Double-integrator state: position p = (px, py), velocity v = (vx, vy). */
export interface RobotState {
  px: number;
  py: number;
  vx: number;
  vy: number;
}

export type SafetyMode = 'cbf' | 'penalty';
export type NominalMode = 'pd' | 'mppi';
export type Composition = 'exact' | 'soft';

export interface Params {
  /** Per-axis acceleration bound: |u_x|, |u_y| <= aMax (a box, used everywhere). */
  aMax: number;
  /** Speed bound |v| <= vMax, enforced by saturating the integrator. */
  vMax: number;
  robotRadius: number;
  /**
   * Extra buffer added to every barrier (m). The filter lets the robot settle
   * right on h = 0, and 1/120 s steps can overshoot that by a hair; the buffer
   * keeps that hair outside the real obstacle.
   */
  margin: number;
  /**
   * a_brake = brakeFraction * aMax. The barrier assumes the robot can only
   * brake at a_brake, slightly less than it really can. See barriers.ts.
   */
  brakeFraction: number;
  /** Class-K gain in hdot + alpha*h >= 0 (1/s). */
  alpha: number;
  composition: Composition;
  /** Soft-min sharpness; soft-min underestimates by up to ln(N)/kappa. */
  kappa: number;
  /**
   * Exact-min mode enforces every barrier with h_i <= min h + activeBand.
   * Barriers further away than that are slack by a wide margin.
   */
  activeBand: number;
}

export const DEFAULT_PARAMS: Params = {
  aMax: 2,
  vMax: 2,
  robotRadius: 0.2,
  margin: 0.03,
  brakeFraction: 0.8,
  alpha: 1.5,
  composition: 'exact',
  kappa: 1,
  activeBand: 1.5,
};

/** Map size in metres. Course presets are laid out in these coordinates. */
export const WORLD = { w: 12, h: 8 } as const;
