import { aBrake, evalBarrier, evalWall, WALL_COUNT, type BarrierRow } from './barriers.ts';
import { Qp2, QP_MAX_ROWS } from './qp.ts';
import type { Obstacle, Params } from './types.ts';

/**
 * CBF safety filter:  u* = argmin ||u - u_nom||^2
 *   s.t.  hdot_i + alpha*h_i >= 0   (i.e. n_i^T u >= -alpha*h_i - Lf h_i)
 *         |u_x|, |u_y| <= a_max
 *
 * Composition:
 *  - 'exact': every barrier with h_i <= min_j h_j + activeBand gets its own
 *    row, all enforced together in one QP. This keeps the safe set equal to
 *    the true intersection (the exact min), with no conservatism added.
 *  - 'soft': one row for h_soft = -(1/kappa) log sum exp(-kappa h_i), with
 *    grad h_soft = sum w_i grad h_i (w = softmax(-kappa h)). It is smooth, but
 *    it shrinks the safe set by up to ln(N)/kappa, which is enough to close
 *    off a narrow gap.
 *
 * The four map edges are barriers too (half-plane versions of the same h).
 *
 * If no u satisfies every row (the polygon is empty), the filter falls back
 * to maximum braking, -a_max along v, and reports `infeasible`.
 */
export interface FilterOutput {
  ux: number;
  uy: number;
  /** True when the QP was infeasible and max braking was applied instead. */
  infeasible: boolean;
  /** True when the filter changed u_nom (any constraint was binding). */
  modified: boolean;
  /** min_i h_i over obstacles and walls (exact, independent of composition). */
  hMin: number;
}

export function makeFilterOutput(): FilterOutput {
  return { ux: 0, uy: 0, infeasible: false, modified: false, hMin: Infinity };
}

export class CbfFilter {
  private readonly qp = new Qp2();
  private readonly rows: BarrierRow[] = Array.from({ length: QP_MAX_ROWS }, () => ({
    h: 0,
    nx: 0,
    ny: 0,
    lf: 0,
  }));

  /**
   * Filters (uNomX, uNomY) at state (px, py, vx, vy). u_nom is clipped to the
   * input box first, so a pass-through result is always admissible.
   */
  apply(
    px: number,
    py: number,
    vx: number,
    vy: number,
    uNomX: number,
    uNomY: number,
    obstacles: readonly Obstacle[],
    params: Params,
    out: FilterOutput,
    /** Step the result will be applied over; only used to stop braking at v = 0. */
    dt: number = 1 / 120,
  ): FilterOutput {
    const aMax = params.aMax;
    const u0x = Math.max(-aMax, Math.min(aMax, uNomX));
    const u0y = Math.max(-aMax, Math.min(aMax, uNomY));
    out.infeasible = false;
    out.modified = false;

    // Rows: obstacles first, then the 4 walls. QP_MAX_ROWS also reserves 4
    // rows for the input box, which Qp2.reset adds itself.
    const nObs = Math.min(obstacles.length, QP_MAX_ROWS - 4 - WALL_COUNT);
    const n = nObs + WALL_COUNT;
    const aB = aBrake(params);
    let hMin = Infinity;
    for (let i = 0; i < n; i++) {
      const row = this.rows[i];
      if (i < nObs) evalBarrier(px, py, vx, vy, obstacles[i], params, aB, row);
      else evalWall(i - nObs, px, py, vx, vy, params, aB, row);
      if (row.h < hMin) hMin = row.h;
    }
    out.hMin = hMin;

    const qp = this.qp;
    qp.reset(aMax);
    const alpha = params.alpha;
    if (params.composition === 'soft') {
      const k = params.kappa;
      let z = 0;
      for (let i = 0; i < n; i++) z += Math.exp(-k * (this.rows[i].h - hMin));
      let gx = 0;
      let gy = 0;
      let lf = 0;
      for (let i = 0; i < n; i++) {
        const row = this.rows[i];
        const w = Math.exp(-k * (row.h - hMin)) / z;
        gx += w * row.nx;
        gy += w * row.ny;
        lf += w * row.lf;
      }
      const hSoft = hMin - Math.log(z) / k;
      qp.add(gx, gy, -alpha * hSoft - lf);
    } else {
      const cutoff = hMin + params.activeBand;
      for (let i = 0; i < n; i++) {
        const row = this.rows[i];
        if (row.h > cutoff) continue;
        qp.add(row.nx, row.ny, -alpha * row.h - row.lf);
      }
    }

    if (qp.solve(u0x, u0y)) {
      out.ux = qp.ux;
      out.uy = qp.uy;
      out.modified = Math.abs(qp.ux - u0x) + Math.abs(qp.uy - u0y) > 1e-9;
      return out;
    }

    // Infeasible: brake as hard as possible along the current velocity, but
    // only down to zero. A full -a_max step at a crawl would reverse v every
    // substep, and that chatter random-walks the robot into the obstacle.
    const speed = Math.hypot(vx, vy);
    out.infeasible = true;
    out.modified = true;
    if (speed > 1e-9) {
      const a = Math.min(aMax, speed / dt);
      out.ux = (-a * vx) / speed;
      out.uy = (-a * vy) / speed;
    } else {
      out.ux = 0;
      out.uy = 0;
    }
    return out;
  }
}
