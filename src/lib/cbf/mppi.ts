import { CbfFilter, makeFilterOutput } from './filter.ts';
import { penaltyCost } from './nominal.ts';
import { fillGaussian, mulberry32 } from './rng.ts';
import { WORLD, type Obstacle, type Params, type RobotState, type SafetyMode } from './types.ts';

/**
 * Lightweight MPPI (model predictive path integral) for the double integrator.
 *
 * Each replan samples K control sequences around the current mean U (Gaussian
 * noise), rolls each out for T steps, scores it, and replaces U with the
 * exp(-cost/lambda)-weighted average. The cost is goal distance plus control
 * effort, plus the repulsive obstacle penalty in penalty mode.
 *
 * In CBF mode the rollouts themselves run through the same CBF filter the
 * robot uses (safety-aware sampling, as in the Exact-Safe MPPI paper): every
 * sampled trajectory is one the filter would allow, so a sample that tries to
 * drive through an obstacle gets stopped short and scores badly. This is what
 * lets MPPI steer around an obstacle that deadlocks go-to-goal + CBF. With an
 * unfiltered planner, MPPI would aim straight at the goal and stall in exactly
 * the same place. The executed control still goes through the filter again.
 */
export interface MppiOptions {
  samples: number;
  horizon: number;
  /** Planning step (s). The planner replans once per step. */
  dt: number;
  /** Exploration noise std as a fraction of a_max. */
  noise: number;
  seed?: number;
}

export const MPPI_DEFAULTS: MppiOptions = {
  samples: 256,
  horizon: 30,
  dt: 0.05,
  noise: 0.6,
};

// Cost weights. Distance is linear (not squared) so far goals don't swamp the
// rest of the cost; the near-goal speed term makes it settle instead of
// orbiting the goal.
const W_GOAL = 1;
const W_GOAL_TERMINAL = 8;
const W_EFFORT = 0.02;
const W_ARRIVE_SPEED = 0.6;
const W_OUTSIDE = 40;
/** Penalty-mode obstacle cost multiplier, matched to the PD repulsion slider. */
export const MPPI_PENALTY_SCALE = 1.5;
/** How many sampled rollouts are kept for drawing. */
export const MPPI_VIZ_PATHS = 24;

export class Mppi {
  readonly K: number;
  readonly T: number;
  readonly dt: number;
  private readonly noise: number;
  private readonly rand: () => number;
  /** Mean control sequence, interleaved [ux0, uy0, ux1, uy1, ...]. */
  readonly U: Float64Array;
  private readonly eps: Float64Array;
  private readonly ctrl: Float64Array;
  private readonly cost: Float64Array;
  private readonly filter = new CbfFilter();
  private readonly fOut = makeFilterOutput();
  /** A few sampled rollouts (positions) for drawing, VIZ x (T+1) x 2. */
  readonly vizPaths: Float64Array;
  /** The rollout of the updated mean U, (T+1) x 2. */
  readonly planPath: Float64Array;

  constructor(opts: Partial<MppiOptions> = {}) {
    const o = { ...MPPI_DEFAULTS, ...opts };
    this.K = o.samples;
    this.T = o.horizon;
    this.dt = o.dt;
    this.noise = o.noise;
    this.rand = mulberry32(o.seed ?? 12345);
    this.U = new Float64Array(2 * this.T);
    this.eps = new Float64Array(2 * this.T * this.K);
    this.ctrl = new Float64Array(2 * this.T * this.K);
    this.cost = new Float64Array(this.K);
    this.vizPaths = new Float64Array(MPPI_VIZ_PATHS * (this.T + 1) * 2);
    this.planPath = new Float64Array((this.T + 1) * 2);
  }

  reset(): void {
    this.U.fill(0);
  }

  /** Advances the mean sequence one planning step (warm start for next plan). */
  shift(): void {
    const U = this.U;
    U.copyWithin(0, 2);
    // Repeat the last control rather than zeroing it: smoother warm start.
    U[U.length - 2] = U[U.length - 4] ?? 0;
    U[U.length - 1] = U[U.length - 3] ?? 0;
  }

  /** First control of the current plan. */
  firstControl(out: { x: number; y: number }): void {
    out.x = this.U[0];
    out.y = this.U[1];
  }

  plan(
    s: RobotState,
    gx: number,
    gy: number,
    obstacles: readonly Obstacle[],
    params: Params,
    safety: SafetyMode,
    penaltyWeight: number,
  ): void {
    const { K, T, dt } = this;
    const aMax = params.aMax;
    const vMax = params.vMax;
    const sigma = this.noise * aMax;
    const useCbf = safety === 'cbf';

    // Only obstacles reachable within the horizon can matter to a rollout.
    const reach = vMax * T * dt + 1.5;
    const near = obstacles.filter(
      (o) => Math.hypot(o.x - s.px, o.y - s.py) - o.r - params.robotRadius < reach,
    );

    fillGaussian(this.eps, this.rand);
    const eps = this.eps;
    const ctrl = this.ctrl;
    const U = this.U;
    const rr = params.robotRadius;
    const vizStride = Math.max(1, Math.floor(K / MPPI_VIZ_PATHS));

    let minCost = Infinity;
    for (let k = 0; k < K; k++) {
      let px = s.px;
      let py = s.py;
      let vx = s.vx;
      let vy = s.vy;
      let c = 0;
      const base = k * 2 * T;
      const viz = k % vizStride === 0 ? k / vizStride : -1;
      const vizBase = viz >= 0 && viz < MPPI_VIZ_PATHS ? viz * (T + 1) * 2 : -1;
      if (vizBase >= 0) {
        this.vizPaths[vizBase] = px;
        this.vizPaths[vizBase + 1] = py;
      }
      for (let t = 0; t < T; t++) {
        // Sample 0 is the unperturbed mean, so the plan can't get worse by chance.
        let ux = U[2 * t] + (k === 0 ? 0 : sigma * eps[base + 2 * t]);
        let uy = U[2 * t + 1] + (k === 0 ? 0 : sigma * eps[base + 2 * t + 1]);
        ux = Math.max(-aMax, Math.min(aMax, ux));
        uy = Math.max(-aMax, Math.min(aMax, uy));
        if (useCbf) {
          this.filter.apply(px, py, vx, vy, ux, uy, near, params, this.fOut, dt);
          ux = this.fOut.ux;
          uy = this.fOut.uy;
        }
        ctrl[base + 2 * t] = ux;
        ctrl[base + 2 * t + 1] = uy;

        vx += ux * dt;
        vy += uy * dt;
        const sp = Math.hypot(vx, vy);
        if (sp > vMax) {
          vx *= vMax / sp;
          vy *= vMax / sp;
        }
        px += vx * dt;
        py += vy * dt;

        const dist = Math.hypot(px - gx, py - gy);
        c += W_GOAL * dist + W_EFFORT * (ux * ux + uy * uy);
        c += W_ARRIVE_SPEED * (vx * vx + vy * vy) * Math.exp(-dist / 0.6);
        if (px < rr || py < rr || px > WORLD.w - rr || py > WORLD.h - rr) c += W_OUTSIDE;
        if (!useCbf && penaltyWeight > 0) {
          c += MPPI_PENALTY_SCALE * penaltyWeight * penaltyCost(px, py, near, rr);
        }
        if (vizBase >= 0) {
          this.vizPaths[vizBase + 2 * (t + 1)] = px;
          this.vizPaths[vizBase + 2 * (t + 1) + 1] = py;
        }
      }
      c += W_GOAL_TERMINAL * Math.hypot(px - gx, py - gy);
      this.cost[k] = c;
      if (c < minCost) minCost = c;
    }

    // Temperature relative to the cost spread, so weighting behaves the same
    // whether the goal is 1 m or 10 m away.
    let mean = 0;
    for (let k = 0; k < K; k++) mean += this.cost[k];
    mean /= K;
    const lambda = Math.max(1e-6, 0.15 * (mean - minCost));

    U.fill(0);
    let wSum = 0;
    for (let k = 0; k < K; k++) {
      const w = Math.exp(-(this.cost[k] - minCost) / lambda);
      if (w < 1e-12) continue;
      wSum += w;
      const base = k * 2 * T;
      for (let i = 0; i < 2 * T; i++) U[i] += w * ctrl[base + i];
    }
    for (let i = 0; i < 2 * T; i++) U[i] /= wSum;

    // Roll out the new mean for drawing.
    let px = s.px;
    let py = s.py;
    let vx = s.vx;
    let vy = s.vy;
    this.planPath[0] = px;
    this.planPath[1] = py;
    for (let t = 0; t < T; t++) {
      let ux = U[2 * t];
      let uy = U[2 * t + 1];
      if (useCbf) {
        this.filter.apply(px, py, vx, vy, ux, uy, near, params, this.fOut, dt);
        ux = this.fOut.ux;
        uy = this.fOut.uy;
      }
      vx += ux * dt;
      vy += uy * dt;
      const sp = Math.hypot(vx, vy);
      if (sp > vMax) {
        vx *= vMax / sp;
        vy *= vMax / sp;
      }
      px += vx * dt;
      py += vy * dt;
      this.planPath[2 * (t + 1)] = px;
      this.planPath[2 * (t + 1) + 1] = py;
    }
  }
}
