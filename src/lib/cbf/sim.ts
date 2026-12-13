import { compositeBarrier, minClearance } from './barriers.ts';
import { CbfFilter, makeFilterOutput } from './filter.ts';
import { Mppi, type MppiOptions } from './mppi.ts';
import { addRepulsion, pdControl } from './nominal.ts';
import { getPreset, type PresetId } from './presets.ts';
import {
  DEFAULT_PARAMS,
  WORLD,
  type NominalMode,
  type Obstacle,
  type Params,
  type RobotState,
  type SafetyMode,
} from './types.ts';

export type Status = 'heading' | 'reached' | 'stuck' | 'fallback' | 'collision';

/** Fixed physics substep (s). Rendering runs at whatever rate it gets. */
export const SIM_DT = 1 / 120;
/** Seconds of min-h history kept for the sparkline. */
export const HISTORY_SECONDS = 10;
const HISTORY_RATE = 30; // samples per second
export const HISTORY_LEN = HISTORY_SECONDS * HISTORY_RATE;
const TRAIL_LEN = 360;

const GOAL_TOL = 0.15;
/** Keep start/goal this far outside inflated obstacles when nudging them. */
const PLACE_MARGIN = 0.05;
/** Deadlock: slower than this, not at the goal, for longer than STUCK_TIME. */
const STUCK_SPEED = 0.08;
const STUCK_TIME = 1.0;
/** "h near 0" for deadlock purposes: hugging the safe-set boundary. */
const STUCK_H = 0.8;

export interface SimConfig {
  params: Params;
  safety: SafetyMode;
  nominal: NominalMode;
  /** Weight on the repulsive potential (penalty mode only). */
  penaltyWeight: number;
}

export interface SimStats {
  steps: number;
  /** Steps on which the filter's QP was infeasible and max braking was used. */
  fallbackSteps: number;
  /** Smallest clearance ||p - c_i|| - R_i seen (negative = real contact). */
  minClearance: number;
  /** Smallest min_i h_i seen on steps that weren't fallback steps. */
  minHNonFallback: number;
  /** Entries into contact (only possible without the filter, in practice). */
  contacts: number;
}

export class Sim {
  config: SimConfig;
  obstacles: Obstacle[] = [];
  start = { x: 1, y: 4 };
  goal = { x: 11, y: 4 };
  state: RobotState = { px: 1, py: 4, vx: 0, vy: 0 };
  /** Last heading (rad), kept while stopped so the heading tick doesn't jump. */
  heading = 0;
  time = 0;

  status: Status = 'heading';
  /** Latest exact min_i h_i at the current state. */
  hMin = Infinity;
  /**
   * The barrier the filter is actually holding >= 0: equal to hMin for
   * exact-min, the (smaller) soft-min otherwise. Used for deadlock detection,
   * since a soft-min robot stalls where h_soft ~ 0 even if the exact h isn't.
   */
  hEnforced = Infinity;
  /** The last nominal and applied controls, for drawing arrows. */
  readonly uNom = { x: 0, y: 0 };
  readonly u = { x: 0, y: 0 };
  /** Seconds left on the red contact flash. */
  flash = 0;
  /** Seconds left on the "fallback: max brake" indicator. */
  fallbackHold = 0;

  readonly history = new Float32Array(HISTORY_LEN);
  historyCount = 0;
  historyHead = 0;
  readonly trail = new Float32Array(TRAIL_LEN * 2);
  trailCount = 0;
  trailHead = 0;

  stats: SimStats = Sim.freshStats();

  mppi: Mppi;
  private readonly filter = new CbfFilter();
  private readonly fOut = makeFilterOutput();
  private readonly tmp = { x: 0, y: 0 };
  private mppiCountdown = 0;
  private readonly mppiEvery: number;
  private stuckTimer = 0;
  private inContact = false;
  private historyAcc = 0;
  private trailAcc = 0;

  constructor(config: Partial<SimConfig> = {}, mppiOpts: Partial<MppiOptions> = {}) {
    this.config = {
      params: { ...DEFAULT_PARAMS },
      safety: 'cbf',
      nominal: 'pd',
      penaltyWeight: 0.3,
      ...config,
    };
    this.mppi = new Mppi(mppiOpts);
    this.mppiEvery = Math.max(1, Math.round(this.mppi.dt / SIM_DT));
    this.loadPreset('open');
  }

  /** Swaps in a planner with a different sample count (fewer on phones). */
  setMppiSamples(samples: number): void {
    if (samples === this.mppi.K) return;
    this.mppi = new Mppi({ samples });
    this.mppiCountdown = 0;
  }

  static freshStats(): SimStats {
    return {
      steps: 0,
      fallbackSteps: 0,
      minClearance: Infinity,
      minHNonFallback: Infinity,
      contacts: 0,
    };
  }

  loadPreset(id: PresetId): void {
    const c = getPreset(id);
    this.obstacles = c.obstacles;
    this.start = c.start;
    this.goal = c.goal;
    this.reset();
  }

  /** Robot back to rest at the start; clears history, counters and MPPI. */
  reset(): void {
    this.state = { px: this.start.x, py: this.start.y, vx: 0, vy: 0 };
    this.heading = Math.atan2(this.goal.y - this.start.y, this.goal.x - this.start.x);
    this.time = 0;
    this.historyCount = this.historyHead = 0;
    this.trailCount = this.trailHead = 0;
    this.stats = Sim.freshStats();
    this.flash = this.fallbackHold = 0;
    this.stuckTimer = 0;
    this.inContact = false;
    this.mppi.reset();
    this.mppiCountdown = 0;
    this.uNom.x = this.uNom.y = this.u.x = this.u.y = 0;
    this.hMin = this.exactHMin();
    this.status = 'heading';
  }

  /** Clears the counters and plot without moving the robot (e.g. on mode switch). */
  clearReadouts(): void {
    this.historyCount = this.historyHead = 0;
    this.stats = Sim.freshStats();
    this.stuckTimer = 0;
  }

  exactHMin(): number {
    const s = this.state;
    return compositeBarrier(s.px, s.py, s.vx, s.vy, this.obstacles, this.config.params, 'exact');
  }

  get speed(): number {
    return Math.hypot(this.state.vx, this.state.vy);
  }

  get distToGoal(): number {
    return Math.hypot(this.goal.x - this.state.px, this.goal.y - this.state.py);
  }

  /** One fixed-timestep physics update. */
  step(dt: number = SIM_DT): void {
    const { params, safety, nominal, penaltyWeight } = this.config;
    const s = this.state;
    const aMax = params.aMax;

    // ---- nominal control ----
    if (nominal === 'mppi') {
      if (this.mppiCountdown <= 0) {
        if (this.stats.steps > 0) this.mppi.shift();
        this.mppi.plan(s, this.goal.x, this.goal.y, this.obstacles, params, safety, penaltyWeight);
        this.mppiCountdown = this.mppiEvery;
      }
      this.mppiCountdown--;
      this.mppi.firstControl(this.tmp);
    } else {
      pdControl(s.px, s.py, s.vx, s.vy, this.goal.x, this.goal.y, aMax, this.tmp);
      if (safety === 'penalty') {
        addRepulsion(s.px, s.py, this.obstacles, params, penaltyWeight, this.tmp);
      }
    }
    this.uNom.x = Math.max(-aMax, Math.min(aMax, this.tmp.x));
    this.uNom.y = Math.max(-aMax, Math.min(aMax, this.tmp.y));

    // ---- safety filter ----
    let fallback = false;
    if (safety === 'cbf') {
      const f = this.filter.apply(
        s.px, s.py, s.vx, s.vy, this.uNom.x, this.uNom.y, this.obstacles, params, this.fOut, dt,
      );
      this.u.x = f.ux;
      this.u.y = f.uy;
      fallback = f.infeasible;
    } else {
      this.u.x = this.uNom.x;
      this.u.y = this.uNom.y;
    }

    // ---- integrate: semi-implicit Euler, then saturate |v| <= v_max ----
    // Saturating speed only ever scales v down. That can't push h below 0:
    // if the approach term n^T v is negative, shrinking v raises h; if it's
    // positive, h >= the sqrt term >= 0 either way.
    s.vx += this.u.x * dt;
    s.vy += this.u.y * dt;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > params.vMax) {
      s.vx *= params.vMax / sp;
      s.vy *= params.vMax / sp;
    }
    s.px += s.vx * dt;
    s.py += s.vy * dt;

    // ---- contact: record the true clearance, then resolve as a hard bump ----
    const clearance = minClearance(s.px, s.py, this.obstacles, params.robotRadius);
    if (clearance < this.stats.minClearance) this.stats.minClearance = clearance;
    const touching = clearance < 0;
    if (touching) {
      if (!this.inContact) {
        this.stats.contacts++;
        this.flash = 0.6;
      }
      this.resolveContact();
    }
    this.inContact = touching;
    this.clampToWorld();

    // ---- bookkeeping ----
    this.time += dt;
    this.stats.steps++;
    this.hMin = this.exactHMin();
    this.hEnforced =
      safety === 'cbf' && params.composition === 'soft'
        ? compositeBarrier(s.px, s.py, s.vx, s.vy, this.obstacles, params, 'soft')
        : this.hMin;
    if (fallback) {
      this.stats.fallbackSteps++;
      this.fallbackHold = 0.5;
    } else if (this.hMin < this.stats.minHNonFallback) {
      this.stats.minHNonFallback = this.hMin;
    }
    this.flash = Math.max(0, this.flash - dt);
    this.fallbackHold = Math.max(0, this.fallbackHold - dt);
    if (this.speed > 0.05) this.heading = Math.atan2(s.vy, s.vx);

    this.historyAcc += dt;
    if (this.historyAcc >= 1 / HISTORY_RATE) {
      this.historyAcc -= 1 / HISTORY_RATE;
      this.history[this.historyHead] = Number.isFinite(this.hMin) ? this.hMin : 99;
      this.historyHead = (this.historyHead + 1) % HISTORY_LEN;
      this.historyCount = Math.min(HISTORY_LEN, this.historyCount + 1);
    }
    this.trailAcc += dt;
    if (this.trailAcc >= 1 / 20) {
      this.trailAcc -= 1 / 20;
      this.trail[2 * this.trailHead] = s.px;
      this.trail[2 * this.trailHead + 1] = s.py;
      this.trailHead = (this.trailHead + 1) % TRAIL_LEN;
      this.trailCount = Math.min(TRAIL_LEN, this.trailCount + 1);
    }

    this.updateStatus(dt);
  }

  private updateStatus(dt: number): void {
    const reached = this.distToGoal < GOAL_TOL && this.speed < 0.15;
    // Deadlock: barely moving, not at the goal, and (with the filter) sitting
    // near the safe-set boundary. Penalty mode can stall too, in a local
    // minimum where the goal pull and the repulsion cancel.
    const nearBoundary = this.config.safety === 'penalty' || this.hEnforced < STUCK_H;
    if (!reached && this.speed < STUCK_SPEED && this.distToGoal > 0.3 && nearBoundary) {
      this.stuckTimer += dt;
    } else {
      this.stuckTimer = 0;
    }

    if (this.flash > 0) this.status = 'collision';
    else if (this.fallbackHold > 0) this.status = 'fallback';
    else if (reached) this.status = 'reached';
    else if (this.stuckTimer > STUCK_TIME) this.status = 'stuck';
    else this.status = 'heading';
  }

  /** Pushes the robot out of any inflated obstacle and removes inward velocity. */
  private resolveContact(): void {
    const s = this.state;
    const rr = this.config.params.robotRadius;
    for (const o of this.obstacles) {
      const dx = s.px - o.x;
      const dy = s.py - o.y;
      const r = Math.max(Math.hypot(dx, dy), 1e-9);
      const R = o.r + rr;
      if (r >= R) continue;
      const nx = dx / r;
      const ny = dy / r;
      s.px = o.x + nx * R;
      s.py = o.y + ny * R;
      const vn = s.vx * nx + s.vy * ny;
      if (vn < 0) {
        s.vx -= vn * nx;
        s.vy -= vn * ny;
      }
    }
  }

  /** Map edges are walls: clamp position and zero the outward velocity. */
  private clampToWorld(): void {
    const s = this.state;
    const rr = this.config.params.robotRadius;
    if (s.px < rr) { s.px = rr; s.vx = Math.max(0, s.vx); }
    if (s.px > WORLD.w - rr) { s.px = WORLD.w - rr; s.vx = Math.min(0, s.vx); }
    if (s.py < rr) { s.py = rr; s.vy = Math.max(0, s.vy); }
    if (s.py > WORLD.h - rr) { s.py = WORLD.h - rr; s.vy = Math.min(0, s.vy); }
  }

  // ------------------------------------------------------------------
  // Editing and validation
  // ------------------------------------------------------------------

  /**
   * Moves (x, y) out of every inflated obstacle (plus a small margin) and
   * inside the map. Returns null if it can't find a free spot nearby, e.g.
   * a point boxed in by overlapping circles.
   */
  nudgeFree(x: number, y: number): { x: number; y: number } | null {
    const rr = this.config.params.robotRadius;
    let px = x;
    let py = y;
    for (let iter = 0; iter < 12; iter++) {
      let moved = false;
      for (const o of this.obstacles) {
        const dx = px - o.x;
        const dy = py - o.y;
        let r = Math.hypot(dx, dy);
        const R = o.r + rr + PLACE_MARGIN;
        if (r >= R) continue;
        let nx = 1;
        let ny = 0;
        if (r > 1e-6) {
          nx = dx / r;
          ny = dy / r;
        } else {
          r = 0;
        }
        px = o.x + nx * (R + 1e-6);
        py = o.y + ny * (R + 1e-6);
        moved = true;
      }
      px = Math.min(WORLD.w - rr, Math.max(rr, px));
      py = Math.min(WORLD.h - rr, Math.max(rr, py));
      if (!moved) return { x: px, y: py };
    }
    return this.isFree(px, py) ? { x: px, y: py } : null;
  }

  isFree(x: number, y: number, margin = 0): boolean {
    return minClearance(x, y, this.obstacles, this.config.params.robotRadius) >= margin;
  }

  /** Places the goal, nudged out of obstacles. Returns false if refused. */
  setGoal(x: number, y: number): boolean {
    const p = this.nudgeFree(x, y);
    if (!p) return false;
    this.goal = p;
    this.stuckTimer = 0;
    return true;
  }

  /** Places the start and resets the robot there at rest. */
  setStart(x: number, y: number): boolean {
    const p = this.nudgeFree(x, y);
    if (!p) return false;
    this.start = p;
    this.reset();
    return true;
  }

  /**
   * Call after the obstacle list changes. Nudges start and goal clear, and if
   * the robot now overlaps an obstacle or starts in an unsafe state
   * (min h < 0: it couldn't brake in time), puts it at rest in a free spot.
   * Returns false if no valid placement exists; the caller should undo the edit.
   */
  validateAfterEdit(): boolean {
    const st = this.nudgeFree(this.start.x, this.start.y);
    const gl = this.nudgeFree(this.goal.x, this.goal.y);
    if (!st || !gl) return false;
    this.start = st;
    this.goal = gl;
    const s = this.state;
    if (!this.isFree(s.px, s.py) || this.exactHMin() < 0) {
      const p = this.nudgeFree(s.px, s.py);
      if (!p) return false;
      s.px = p.x;
      s.py = p.y;
      s.vx = 0;
      s.vy = 0;
      this.mppi.reset();
    }
    this.hMin = this.exactHMin();
    this.stuckTimer = 0;
    return true;
  }
}
