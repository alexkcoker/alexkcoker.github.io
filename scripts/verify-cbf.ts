/**
 * Verification for the CBF sandbox (src/lib/cbf). Run with:
 *
 *   npm run verify:cbf        (= node scripts/verify-cbf.ts)
 *
 * Node >= 23.6 runs .ts files directly by stripping types, so this needs no
 * tsx/ts-node dependency. Checks:
 *   1. Randomized CBF episodes: never any real contact (||p - c_i|| >= R_i),
 *      and min h >= -EPS except on fallback-braking steps. Reports how often
 *      the fallback fired; 1b then forces an infeasible QP to test the fallback.
 *   2. Penalty mode at low weight really does collide (so the comparison isn't
 *      rigged), and at high weight is timid.
 *   3. Narrow gap: exact-min gets through, soft-min at the default kappa doesn't.
 *   4. Deadlock: PD + CBF stalls behind an obstacle; MPPI + CBF gets around.
 *   5. MPPI planning cost per replan.
 * Exits non-zero if any assertion fails.
 */
import { compositeBarrier } from '../src/lib/cbf/barriers.ts';
import { mulberry32 } from '../src/lib/cbf/rng.ts';
import { Sim, SIM_DT } from '../src/lib/cbf/sim.ts';
import { getPreset, PRESET_IDS, type PresetId } from '../src/lib/cbf/presets.ts';
import {
  DEFAULT_PARAMS,
  WORLD,
  type Composition,
  type NominalMode,
  type Obstacle,
} from '../src/lib/cbf/types.ts';

/** Allowed discrete-time dip of h below 0 at the 1/120 s step. */
const EPS = 0.02;

let failures = 0;
function check(ok: boolean, msg: string): void {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
}
const fmt = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : String(x));

// ---------------------------------------------------------------------------
// 1. Randomized CBF safety episodes
// ---------------------------------------------------------------------------
function randomCourse(rand: () => number): Obstacle[] {
  const n = 3 + Math.floor(rand() * 12);
  const obs: Obstacle[] = [];
  for (let i = 0; i < n; i++) {
    obs.push({
      x: 0.5 + rand() * (WORLD.w - 1),
      y: 0.5 + rand() * (WORLD.h - 1),
      r: 0.25 + rand() * 1.05,
    });
  }
  return obs;
}

function randomFreePoint(sim: Sim, rand: () => number): { x: number; y: number } | null {
  for (let t = 0; t < 200; t++) {
    const x = 0.3 + rand() * (WORLD.w - 0.6);
    const y = 0.3 + rand() * (WORLD.h - 0.6);
    if (sim.isFree(x, y, 0.05)) return { x, y };
  }
  return null;
}

interface EpisodeKind {
  label: string;
  nominal: NominalMode;
  /** Re-target the goal every so often, sometimes straight into an obstacle. */
  adversarial: boolean;
  count: number;
}

function runSafetyEpisodes(): void {
  console.log('\n[1] Randomized CBF episodes');
  const kinds: EpisodeKind[] = [
    { label: 'PD to a fixed goal', nominal: 'pd', adversarial: false, count: 150 },
    { label: 'PD, adversarial goals', nominal: 'pd', adversarial: true, count: 150 },
    { label: 'MPPI (128 samples)', nominal: 'mppi', adversarial: false, count: 40 },
  ];
  const rand = mulberry32(2027);
  const EPISODE_S = 15;
  let total = 0;
  let totalSteps = 0;
  let totalFallback = 0;
  let episodesWithFallback = 0;
  let worstClear = Infinity;
  let worstH = Infinity;
  let contactEpisodes = 0;
  let hViolEpisodes = 0;

  for (const kind of kinds) {
    let kSteps = 0;
    let kFallback = 0;
    let kWorstClear = Infinity;
    let kWorstH = Infinity;
    for (let e = 0; e < kind.count; e++) {
      const composition: Composition = rand() < 0.5 ? 'exact' : 'soft';
      const sim = new Sim(
        {
          safety: 'cbf',
          nominal: kind.nominal,
          params: {
            ...DEFAULT_PARAMS,
            aMax: 1 + rand() * 2,
            vMax: 0.5 + rand() * 3,
            alpha: 0.3 + rand() * 5.7,
            composition,
            kappa: 0.5 + rand() * 6,
          },
        },
        { samples: 128, seed: 1 + e },
      );
      sim.obstacles = randomCourse(rand);
      const st = randomFreePoint(sim, rand);
      const gl = randomFreePoint(sim, rand);
      if (!st || !gl) {
        e--;
        continue;
      }
      sim.start = st;
      sim.goal = gl;
      sim.reset();
      // Random initial velocity, kept only if the state is inside the safe set
      // the filter is enforcing. For soft-min that set is smaller than the
      // exact one (by up to ln(N)/kappa), so some starts that are fine for
      // exact-min are outside it even at rest; those are redrawn. The filter
      // only promises to keep a safe state safe.
      const ang = rand() * 2 * Math.PI;
      const sp = rand() * sim.config.params.vMax;
      sim.state.vx = sp * Math.cos(ang);
      sim.state.vy = sp * Math.sin(ang);
      const inSafeSet = () => {
        const q = sim.state;
        return compositeBarrier(q.px, q.py, q.vx, q.vy, sim.obstacles, sim.config.params) >= 0;
      };
      if (!inSafeSet()) sim.state.vx = sim.state.vy = 0;
      if (!inSafeSet()) {
        e--;
        continue;
      }

      let retarget = 0;
      const steps = Math.round(EPISODE_S / SIM_DT);
      for (let i = 0; i < steps; i++) {
        if (kind.adversarial && --retarget <= 0) {
          retarget = Math.round((0.4 + rand() * 1.2) / SIM_DT);
          if (rand() < 0.6 && sim.obstacles.length > 0) {
            // Aim the PD controller at an obstacle's center: the nominal
            // command then pushes straight into it at full authority.
            const o = sim.obstacles[Math.floor(rand() * sim.obstacles.length)];
            sim.goal = { x: o.x, y: o.y };
          } else {
            sim.goal = { x: rand() * WORLD.w, y: rand() * WORLD.h };
          }
        }
        sim.step();
      }
      const s = sim.stats;
      kSteps += s.steps;
      kFallback += s.fallbackSteps;
      if (s.fallbackSteps > 0) episodesWithFallback++;
      if (s.minClearance < 0) contactEpisodes++;
      if (s.minHNonFallback < -EPS) hViolEpisodes++;
      kWorstClear = Math.min(kWorstClear, s.minClearance);
      kWorstH = Math.min(kWorstH, s.minHNonFallback);
      total++;
    }
    console.log(
      `  ${kind.label.padEnd(24)} episodes=${kind.count}  min clearance=${fmt(kWorstClear)} m` +
        `  min h (non-fallback)=${fmt(kWorstH)}  fallback steps=${kFallback}/${kSteps}` +
        ` (${fmt((100 * kFallback) / kSteps, 3)}%)`,
    );
    totalSteps += kSteps;
    totalFallback += kFallback;
    worstClear = Math.min(worstClear, kWorstClear);
    worstH = Math.min(worstH, kWorstH);
  }
  console.log(
    `  total: ${total} episodes, ${totalSteps} steps; fallback fired on ${totalFallback} steps` +
      ` (${fmt((100 * totalFallback) / totalSteps, 4)}%) in ${episodesWithFallback} episodes`,
  );
  check(contactEpisodes === 0, `no contact in any episode (worst clearance ${fmt(worstClear, 4)} m >= 0)`);
  check(
    hViolEpisodes === 0,
    `min h >= -${EPS} outside fallback (worst ${fmt(worstH, 4)}, ${hViolEpisodes} episodes violate)`,
  );
}

// ---------------------------------------------------------------------------
// 1b. Forced fallback
// ---------------------------------------------------------------------------
// The randomized episodes rarely (or never) make the QP infeasible, so force
// it: put the robot in the narrow gap, moving, with soft-min at a small kappa.
// The state is safe for the exact min, but far outside the soft-min safe set,
// and |grad h_soft| < 1 there, so no admissible u satisfies the soft-min
// constraint. The filter must fall back to braking and stop without contact.
function runForcedFallback(): void {
  console.log('\n[1b] Forced fallback (soft-min, kappa=0.3, robot in the gap at 1 m/s)');
  const sim = new Sim({
    safety: 'cbf',
    nominal: 'pd',
    params: { ...DEFAULT_PARAMS, composition: 'soft', kappa: 0.3 },
  });
  sim.loadPreset('gap');
  sim.state = { px: 5.6, py: 4, vx: 1, vy: 0 };
  const h0 = sim.exactHMin();
  for (let i = 0; i < Math.round(3 / SIM_DT); i++) sim.step();
  console.log(
    `  exact min h at start=${fmt(h0)}  fallback steps=${sim.stats.fallbackSteps}` +
      `  final speed=${fmt(sim.speed)}  min clearance=${fmt(sim.stats.minClearance)} m`,
  );
  check(h0 > 0 && sim.stats.fallbackSteps > 0, 'fallback fires when the QP is infeasible');
  check(sim.stats.minClearance >= 0 && sim.speed < 1e-6, 'fallback brakes to rest without contact');
}

// ---------------------------------------------------------------------------
// Helpers for the preset checks
// ---------------------------------------------------------------------------
interface RunResult {
  reached: boolean;
  reachTime: number;
  contacts: number;
  minClear: number;
  maxX: number;
  stuck: boolean;
}

function runPreset(
  id: PresetId,
  opts: {
    safety: 'cbf' | 'penalty';
    nominal: NominalMode;
    weight?: number;
    composition?: Composition;
    kappa?: number;
    vMax?: number;
    seconds?: number;
    goal?: { x: number; y: number };
    obstacles?: Obstacle[];
  },
): RunResult {
  const sim = new Sim(
    {
      safety: opts.safety,
      nominal: opts.nominal,
      penaltyWeight: opts.weight ?? 0.3,
      params: {
        ...DEFAULT_PARAMS,
        composition: opts.composition ?? 'exact',
        kappa: opts.kappa ?? DEFAULT_PARAMS.kappa,
        vMax: opts.vMax ?? DEFAULT_PARAMS.vMax,
      },
    },
    { seed: 7 },
  );
  sim.loadPreset(id);
  if (opts.obstacles) sim.obstacles = opts.obstacles;
  if (opts.goal) sim.goal = { ...opts.goal };
  sim.reset();
  const steps = Math.round((opts.seconds ?? 30) / SIM_DT);
  let reachTime = NaN;
  let maxX = -Infinity;
  let stuck = false;
  for (let i = 0; i < steps; i++) {
    sim.step();
    maxX = Math.max(maxX, sim.state.px);
    if (sim.status === 'stuck') stuck = true;
    if (sim.status === 'reached' && Number.isNaN(reachTime)) reachTime = sim.time;
  }
  return {
    reached: !Number.isNaN(reachTime),
    reachTime,
    contacts: sim.stats.contacts,
    minClear: sim.stats.minClearance,
    maxX,
    stuck,
  };
}

// ---------------------------------------------------------------------------
// 2. Penalty mode: low weight collides, high weight is timid
// ---------------------------------------------------------------------------
function runPenalty(): void {
  console.log('\n[2] Penalty (cost-function) mode, no filter');
  const weights = [0.02, 0.1, 0.3, 1, 3];
  let lowCollides = false;
  for (const nominal of ['pd', 'mppi'] as const) {
    for (const vMax of [2, 3.5]) {
      for (const id of PRESET_IDS) {
        const cells = weights.map((w) => {
          const r = runPreset(id, { safety: 'penalty', nominal, weight: w, vMax, seconds: 25 });
          if (w <= 0.1 && r.contacts > 0) lowCollides = true;
          const t = r.reached ? `${r.reachTime.toFixed(1)}s` : r.stuck ? 'stuck' : '—';
          return `w=${w}: ${r.contacts} hit, ${t}`.padEnd(22);
        });
        console.log(`  ${nominal.padEnd(4)} vmax=${vMax} ${id.padEnd(10)} ${cells.join(' ')}`);
      }
    }
  }
  check(lowCollides, 'penalty mode at low weight collides on at least one preset');
  for (const id of PRESET_IDS) {
    const r = runPreset(id, { safety: 'cbf', nominal: 'pd', seconds: 25 });
    console.log(
      `  for reference, CBF + PD on ${id}: ${r.contacts} hits, min clearance ${fmt(r.minClear)} m,` +
        ` ${r.reached ? `reached in ${r.reachTime.toFixed(1)}s` : r.stuck ? 'stuck' : 'not reached'}`,
    );
  }
}

// ---------------------------------------------------------------------------
// 3. Narrow gap: exact-min vs soft-min
// ---------------------------------------------------------------------------
function runGap(): void {
  console.log('\n[3] Narrow gap: exact-min vs soft-min (PD nominal)');
  const gapX = getPreset('gap').obstacles[0].x;
  const exact = runPreset('gap', { safety: 'cbf', nominal: 'pd', composition: 'exact' });
  const soft = runPreset('gap', { safety: 'cbf', nominal: 'pd', composition: 'soft' });
  const show = (name: string, r: RunResult) =>
    console.log(
      `  ${name.padEnd(28)} furthest x=${fmt(r.maxX, 2)} (gap at x=${gapX})  ` +
        `${r.reached ? `reached goal in ${r.reachTime.toFixed(1)}s` : 'did not reach goal'}  hits=${r.contacts}`,
    );
  show('exact min', exact);
  show(`soft min, kappa=${DEFAULT_PARAMS.kappa} (default)`, soft);
  check(exact.reached && exact.contacts === 0, 'exact-min passes the gap and reaches the goal');
  check(!soft.reached && soft.maxX < gapX, `soft-min at default kappa=${DEFAULT_PARAMS.kappa} fails to pass the gap`);
  for (const kappa of [0.5, 1, 2, 2.3, 2.6, 3, 5]) {
    const r = runPreset('gap', { safety: 'cbf', nominal: 'pd', composition: 'soft', kappa });
    console.log(`    soft min kappa=${kappa}: ${r.reached ? 'passes' : 'blocked'} (furthest x=${fmt(r.maxX, 2)})`);
  }
  const m = runPreset('gap', { safety: 'cbf', nominal: 'mppi', composition: 'exact' });
  show('exact min, MPPI nominal', m);
}

// ---------------------------------------------------------------------------
// 4. Deadlock
// ---------------------------------------------------------------------------
function runDeadlock(): void {
  console.log('\n[4] Deadlock: goal directly behind a single obstacle');
  const obstacles: Obstacle[] = [{ x: 6, y: 4, r: 1 }];
  const goal = { x: 9, y: 4 };
  const pd = runPreset('open', { safety: 'cbf', nominal: 'pd', obstacles, goal, seconds: 20 });
  const mp = runPreset('open', { safety: 'cbf', nominal: 'mppi', obstacles, goal, seconds: 20 });
  console.log(`  PD + CBF:   ${pd.reached ? 'reached' : 'not reached'}, stuck flagged=${pd.stuck}, hits=${pd.contacts}`);
  console.log(`  MPPI + CBF: ${mp.reached ? `reached in ${mp.reachTime.toFixed(1)}s` : 'not reached'}, hits=${mp.contacts}`);
  check(!pd.reached && pd.stuck, 'PD + CBF deadlocks and the stuck detector fires');
  check(mp.reached && mp.contacts === 0, 'MPPI + CBF gets around the obstacle safely');
}

// ---------------------------------------------------------------------------
// 5. MPPI timing
// ---------------------------------------------------------------------------
function runTiming(): void {
  console.log('\n[5] MPPI replan cost (Node, this machine)');
  for (const samples of [256, 128]) {
    for (const safety of ['cbf', 'penalty'] as const) {
      const sim = new Sim({ safety, nominal: 'mppi' }, { samples });
      sim.loadPreset('cluttered');
      // Warm up the JIT, then time replans (one per 6 substeps at 20 Hz).
      for (let i = 0; i < 120; i++) sim.step();
      const t0 = performance.now();
      const N = 600;
      for (let i = 0; i < N; i++) sim.step();
      const ms = performance.now() - t0;
      const plans = N / 6;
      console.log(
        `  samples=${samples} ${safety.padEnd(7)}: ${(ms / plans).toFixed(2)} ms per replan` +
          ` → ${((ms / (N * SIM_DT)) / 10).toFixed(1)}% of one core in real time`,
      );
    }
  }
}

runSafetyEpisodes();
runForcedFallback();
runPenalty();
runGap();
runDeadlock();
runTiming();
console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
