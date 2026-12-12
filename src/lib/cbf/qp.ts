/**
 * Tiny exact QP for the 2D safety filter:
 *
 *   min ||u - u0||^2   s.t.   a_j . u >= b_j  (j < m),   |u_x|, |u_y| <= uMax
 *
 * The feasible set is a convex polygon in the plane, and the minimizer is the
 * Euclidean projection of u0 onto it. That projection is one of:
 *   - u0 itself, if feasible;
 *   - the projection of u0 onto a single constraint line (one active
 *     constraint), if that point is feasible;
 *   - a vertex where two constraint lines meet (two active constraints).
 * So we enumerate every active set of size <= 2, keep the feasible
 * candidates, and return the closest. Every candidate is feasible, and the
 * true optimum is among them, so this is exact, not a heuristic. Cost is
 * O(m^3), which is fine because m is only a handful of nearly-active barriers
 * plus 4 box edges. No candidate means the polygon is empty (infeasible).
 */

/** Upper bound on constraints (barrier rows + 4 box rows). */
export const QP_MAX_ROWS = 68;

const TOL = 1e-7;

export class Qp2 {
  // Preallocated so the filter can run inside MPPI rollouts without GC churn.
  readonly ax = new Float64Array(QP_MAX_ROWS);
  readonly ay = new Float64Array(QP_MAX_ROWS);
  readonly b = new Float64Array(QP_MAX_ROWS);
  m = 0;
  /** Solution, valid after solve() returns true. */
  ux = 0;
  uy = 0;

  /** Starts a new problem with the box |u_x|, |u_y| <= uMax already added. */
  reset(uMax: number): void {
    this.m = 0;
    this.add(1, 0, -uMax);
    this.add(-1, 0, -uMax);
    this.add(0, 1, -uMax);
    this.add(0, -1, -uMax);
  }

  /** Adds the half-plane ax*u_x + ay*u_y >= b. Rows past capacity are dropped. */
  add(ax: number, ay: number, b: number): void {
    if (this.m >= QP_MAX_ROWS) return;
    this.ax[this.m] = ax;
    this.ay[this.m] = ay;
    this.b[this.m] = b;
    this.m++;
  }

  private feasible(x: number, y: number): boolean {
    const { ax, ay, b, m } = this;
    for (let j = 0; j < m; j++) {
      // Scale the tolerance by |a| so it is in the same units as b.
      const scale = Math.abs(ax[j]) + Math.abs(ay[j]) + 1;
      if (ax[j] * x + ay[j] * y < b[j] - TOL * scale) return false;
    }
    return true;
  }

  /** Solves for the closest feasible u to (u0x, u0y). Returns false if infeasible. */
  solve(u0x: number, u0y: number): boolean {
    if (this.feasible(u0x, u0y)) {
      this.ux = u0x;
      this.uy = u0y;
      return true;
    }
    const { ax, ay, b, m } = this;
    let best = Infinity;
    let bx = 0;
    let by = 0;

    // One active constraint: only a violated row can be active at the optimum
    // (KKT: u* = u0 + lambda*a with lambda >= 0).
    for (let j = 0; j < m; j++) {
      const viol = b[j] - (ax[j] * u0x + ay[j] * u0y);
      if (viol <= 0) continue;
      const nn = ax[j] * ax[j] + ay[j] * ay[j];
      if (nn < 1e-18) continue;
      const x = u0x + (viol / nn) * ax[j];
      const y = u0y + (viol / nn) * ay[j];
      const dist = (x - u0x) ** 2 + (y - u0y) ** 2;
      if (dist < best && this.feasible(x, y)) {
        best = dist;
        bx = x;
        by = y;
      }
    }

    // Two active constraints: polygon vertices.
    for (let i = 0; i < m; i++) {
      for (let j = i + 1; j < m; j++) {
        const det = ax[i] * ay[j] - ay[i] * ax[j];
        if (Math.abs(det) < 1e-12) continue; // parallel lines meet nowhere
        const x = (b[i] * ay[j] - ay[i] * b[j]) / det;
        const y = (ax[i] * b[j] - b[i] * ax[j]) / det;
        const dist = (x - u0x) ** 2 + (y - u0y) ** 2;
        if (dist < best && this.feasible(x, y)) {
          best = dist;
          bx = x;
          by = y;
        }
      }
    }

    if (best === Infinity) return false;
    this.ux = bx;
    this.uy = by;
    return true;
  }
}
