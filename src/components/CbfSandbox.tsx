'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { playground } from '@/data/content';
import { PRESET_IDS, getPreset, type PresetId } from '@/lib/cbf/presets';
import { Sim, SIM_DT, type Status } from '@/lib/cbf/sim';
import type { Composition, NominalMode, Params, SafetyMode } from '@/lib/cbf/types';
import {
  SafeSetOverlay,
  computeView,
  drawScene,
  drawSparkline,
  handlePos,
  readCanvasTheme,
  screenToWorld,
  type View,
} from './cbf/draw';
import { asset } from '@/lib/asset';
import { Button, Segmented, Slider } from './cbf/controls';

/**
 * Interactive CBF safety-filter sandbox. All of the math and simulation lives
 * in src/lib/cbf (pure TS, also exercised by scripts/verify-cbf.ts); this file
 * only owns the canvas, input handling and the control panel.
 *
 * The simulation runs on a fixed 1/120 s step, decoupled from the display
 * frame rate, and the loop stops entirely while the canvas is offscreen or
 * the tab is hidden.
 */

const MIN_R = 0.15;
const MAX_R = 2.2;
const MAX_OBSTACLES = 40;
/** Slider 0..100 maps log-uniformly onto penalty weights 0.01..5. */
const W_MIN = 0.01;
const W_MAX = 5;
const sliderToWeight = (s: number) => W_MIN * Math.pow(W_MAX / W_MIN, s / 100);
const weightToSlider = (w: number) => (100 * Math.log(w / W_MIN)) / Math.log(W_MAX / W_MIN);

type Drag =
  | { kind: 'goal' | 'start'; id: number }
  | { kind: 'obstacle'; id: number; i: number; dx: number; dy: number }
  | { kind: 'handle'; id: number; i: number }
  | { kind: 'tap'; id: number; sx: number; sy: number; moved: boolean };

type Hit =
  | { kind: 'goal' }
  | { kind: 'start' }
  | { kind: 'handle'; i: number }
  | { kind: 'obstacle'; i: number }
  | null;

interface Readout {
  hMin: number;
  speed: number;
  status: Status;
  contacts: number;
  fallbackSteps: number;
}

// prefers-reduced-motion as an external store, so the initial play state can
// be derived from it during render (no setState-in-effect flash). The server
// snapshot is "reduced", i.e. the prerendered HTML starts paused.
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia(reducedMotionQuery);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
const getReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;
const getReducedMotionServer = () => true;

const STATUS_TEXT: Record<Status, string> = {
  heading: 'Heading to goal',
  reached: 'Reached goal',
  stuck: 'Stuck',
  fallback: 'Fallback: max brake',
  collision: 'Collision',
};

const STATUS_DOT: Record<Status, string> = {
  heading: 'bg-accent',
  reached: 'bg-ok',
  stuck: 'bg-warn',
  fallback: 'bg-warn',
  collision: 'bg-danger',
};

export default function CbfSandbox() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sparkRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const viewRef = useRef<View | null>(null);
  const dragRef = useRef<Drag | null>(null);

  // ---- UI state (mirrored into sim.config by the handlers below) ----
  const [safety, setSafetyState] = useState<SafetyMode>('cbf');
  const [nominal, setNominalState] = useState<NominalMode>('pd');
  const [alpha, setAlphaState] = useState(1.5);
  const [weightSlider, setWeightSlider] = useState(() => Math.round(weightToSlider(0.3)));
  const [vMax, setVMaxState] = useState(2);
  const [composition, setCompositionState] = useState<Composition>('exact');
  const [kappa, setKappaState] = useState(1);
  const [preset, setPreset] = useState<PresetId | 'custom'>('open');
  const [build, setBuild] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [showSamples, setShowSamples] = useState(true);
  // null = "not chosen yet": follow prefers-reduced-motion.
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getReducedMotionServer,
  );
  const playing = playChoice ?? !reducedMotion;
  /**
   * Radius of the selected obstacle, mirrored into React state: the panel's
   * slider needs it during render, and the sim lives in a ref (which render
   * must not read).
   */
  const [selR, setSelR] = useState<number | null>(null);
  const [readout, setReadout] = useState<Readout>({
    hMin: Infinity,
    speed: 0,
    status: 'heading',
    contacts: 0,
    fallbackSteps: 0,
  });

  // The animation loop reads UI state through this ref, so it never has to
  // be torn down and restarted when a control changes.
  const uiRef = useRef({ playing, build, selected, showSamples });
  useEffect(() => {
    uiRef.current = { playing, build, selected, showSamples };
  });

  const getSim = useCallback((): Sim => {
    if (!simRef.current) {
      simRef.current = new Sim({
        safety: 'cbf',
        nominal: 'pd',
        penaltyWeight: 0.3,
      });
    }
    return simRef.current;
  }, []);

  // ---- hit testing (CSS pixel coords relative to the canvas) ----
  const hitTest = useCallback(
    (sx: number, sy: number): Hit => {
      const sim = simRef.current;
      const view = viewRef.current;
      if (!sim || !view) return null;
      const w = screenToWorld(view, sx, sy);
      // At least ~16 CSS px of grab radius, so small targets work with a finger.
      const tol = 16 / view.scale;
      if (Math.hypot(w.x - sim.goal.x, w.y - sim.goal.y) < Math.max(0.35, tol)) {
        return { kind: 'goal' };
      }
      if (!build) return null;
      if (selected >= 0 && selected < sim.obstacles.length) {
        const hp = handlePos(sim.obstacles[selected]);
        if (Math.hypot(w.x - hp.x, w.y - hp.y) < tol) return { kind: 'handle', i: selected };
      }
      const rr = sim.config.params.robotRadius;
      if (Math.hypot(w.x - sim.start.x, w.y - sim.start.y) < Math.max(rr, tol)) {
        return { kind: 'start' };
      }
      // Topmost (last drawn) obstacle first.
      for (let i = sim.obstacles.length - 1; i >= 0; i--) {
        const o = sim.obstacles[i];
        if (Math.hypot(w.x - o.x, w.y - o.y) < o.r + tol * 0.25) return { kind: 'obstacle', i };
      }
      return null;
    },
    [build, selected],
  );
  const hitTestRef = useRef(hitTest);
  useEffect(() => {
    hitTestRef.current = hitTest;
  }, [hitTest]);

  // ---- main loop, sizing, visibility ----
  useEffect(() => {
    const sim = getSim();
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const spark = sparkRef.current;
    if (!canvas || !wrap || !spark) return;
    const ctx = canvas.getContext('2d');
    const sctx = spark.getContext('2d');
    if (!ctx || !sctx) return;

    // Phones and touch-first devices get half the MPPI samples: it is the
    // only expensive part of the frame (~5 ms per replan at 256 on a laptop).
    const lowPower =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700;
    if (lowPower) sim.setMppiSamples(128);

    const overlay = new SafeSetOverlay();
    // Canvas colors come from the --cbf-* CSS variables (globals.css).
    const theme = readCanvasTheme(canvas);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      viewRef.current = computeView(w, h, dpr);
      const sw = spark.clientWidth;
      const sh = spark.clientHeight;
      spark.width = Math.round(sw * dpr);
      spark.height = Math.round(sh * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    ro.observe(spark);

    let raf = 0;
    let last = 0;
    let acc = 0;
    let lastReadout = 0;
    let inView = false;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Cap the frame delta so a long stall (debugger, slow device) doesn't
      // turn into a burst of catch-up physics.
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      const ui = uiRef.current;
      if (ui.playing && !ui.build) {
        acc += dt;
        let n = 0;
        while (acc >= SIM_DT && n < 24) {
          sim.step(SIM_DT);
          acc -= SIM_DT;
          n++;
        }
        if (n === 24) acc = 0; // fell behind: drop time rather than spiral
      } else {
        acc = 0;
      }
      const view = viewRef.current;
      if (view) {
        drawScene(ctx, view, sim, overlay, theme, {
          build: ui.build,
          selected: ui.selected,
          showSamples: ui.showSamples,
        });
      }
      drawSparkline(sctx, spark.clientWidth, spark.clientHeight, view?.dpr ?? 1, sim, theme);

      if (now - lastReadout > 100) {
        lastReadout = now;
        setReadout({
          hMin: sim.hMin,
          speed: sim.speed,
          status: sim.status,
          contacts: sim.stats.contacts,
          fallbackSteps: sim.stats.fallbackSteps,
        });
      }
    };

    const start = () => {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const sync = () => (inView && !document.hidden ? start() : stop());

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        sync();
      },
      { threshold: 0 },
    );
    io.observe(wrap);
    document.addEventListener('visibilitychange', sync);

    // React's touch listeners are passive, so they can't stop the page from
    // scrolling. This native one calls preventDefault only when a touch
    // lands on something draggable; swipes over empty map still scroll.
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      const rect = canvas.getBoundingClientRect();
      if (hitTestRef.current(t.clientX - rect.left, t.clientY - rect.top)) e.preventDefault();
    };
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('touchstart', onTouchStart);
    };
  }, [getSim]);

  const localPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  };

  /**
   * Applies an obstacle edit, then re-validates start/goal/robot; if the
   * course becomes invalid (e.g. no free spot left for the goal), the edit is
   * undone.
   */
  const select = (i: number) => {
    const sim = getSim();
    const ok = i >= 0 && i < sim.obstacles.length;
    setSelected(ok ? i : -1);
    setSelR(ok ? sim.obstacles[i].r : null);
  };

  const editObstacles = (mutate: (sim: Sim) => void, keepSelected: number = selected) => {
    const sim = getSim();
    const before = sim.obstacles.map((o) => ({ ...o }));
    const snapshot = {
      start: { ...sim.start },
      goal: { ...sim.goal },
      state: { ...sim.state },
    };
    mutate(sim);
    if (!sim.validateAfterEdit()) {
      sim.obstacles = before;
      sim.start = snapshot.start;
      sim.goal = snapshot.goal;
      sim.state = snapshot.state;
      return false;
    }
    setPreset('custom');
    select(keepSelected);
    return true;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const { sx, sy } = localPoint(e);
    const hit = hitTest(sx, sy);
    const sim = getSim();
    const view = viewRef.current;
    if (!view) return;
    const w = screenToWorld(view, sx, sy);
    if (hit) e.currentTarget.setPointerCapture(e.pointerId);
    if (!hit) {
      dragRef.current = { kind: 'tap', id: e.pointerId, sx, sy, moved: false };
    } else if (hit.kind === 'obstacle') {
      const o = sim.obstacles[hit.i];
      select(hit.i);
      dragRef.current = { kind: 'obstacle', id: e.pointerId, i: hit.i, dx: w.x - o.x, dy: w.y - o.y };
    } else if (hit.kind === 'handle') {
      dragRef.current = { kind: 'handle', id: e.pointerId, i: hit.i };
    } else {
      dragRef.current = { kind: hit.kind, id: e.pointerId };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy } = localPoint(e);
    const drag = dragRef.current;
    const view = viewRef.current;
    if (!view) return;
    if (!drag || drag.id !== e.pointerId) {
      // Hover feedback only (mouse/pen).
      const hit = hitTest(sx, sy);
      e.currentTarget.style.cursor = hit ? 'grab' : build ? 'copy' : 'crosshair';
      return;
    }
    const sim = getSim();
    const w = screenToWorld(view, sx, sy);
    e.currentTarget.style.cursor = drag.kind === 'tap' ? 'crosshair' : 'grabbing';
    switch (drag.kind) {
      case 'tap':
        if (Math.hypot(sx - drag.sx, sy - drag.sy) > 8) drag.moved = true;
        break;
      case 'goal':
        sim.setGoal(w.x, w.y);
        break;
      case 'start':
        sim.setStart(w.x, w.y);
        break;
      case 'obstacle':
        editObstacles((s) => {
          const o = s.obstacles[drag.i];
          o.x = w.x - drag.dx;
          o.y = w.y - drag.dy;
        }, drag.i);
        break;
      case 'handle':
        editObstacles((s) => {
          const o = s.obstacles[drag.i];
          o.r = Math.min(MAX_R, Math.max(MIN_R, Math.hypot(w.x - o.x, w.y - o.y)));
        }, drag.i);
        break;
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.id !== e.pointerId || drag.kind !== 'tap' || drag.moved) return;
    const view = viewRef.current;
    if (!view) return;
    const { sx, sy } = localPoint(e);
    const w = screenToWorld(view, sx, sy);
    const sim = getSim();
    if (build) {
      // Tap on empty space: add a circle there (refused if it would leave no
      // valid spot for the robot or the goal).
      if (sim.obstacles.length >= MAX_OBSTACLES) return;
      editObstacles(
        (s) => {
          s.obstacles.push({ x: w.x, y: w.y, r: 0.5 });
        },
        sim.obstacles.length, // select the new circle (no-op if refused)
      );
    } else {
      // Tap to move the goal (dragging works too).
      sim.setGoal(w.x, w.y);
    }
  };

  const onPointerCancel = () => {
    dragRef.current = null;
  };

  // ---- keyboard access to the map ----
  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const sim = getSim();
    const step = e.shiftKey ? 1 : 0.25;
    const dir: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const d = dir[e.key];
    const sel = build && selected >= 0 && selected < sim.obstacles.length ? selected : -1;
    if (d) {
      e.preventDefault();
      if (sel >= 0) {
        editObstacles((s) => {
          s.obstacles[sel].x += d[0] * step;
          s.obstacles[sel].y += d[1] * step;
        });
      } else {
        sim.setGoal(sim.goal.x + d[0] * step, sim.goal.y + d[1] * step);
      }
    } else if (sel >= 0 && (e.key === '+' || e.key === '=' || e.key === '-')) {
      e.preventDefault();
      editObstacles((s) => {
        const o = s.obstacles[sel];
        o.r = Math.min(MAX_R, Math.max(MIN_R, o.r + (e.key === '-' ? -0.1 : 0.1)));
      });
    } else if (sel >= 0 && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteSelected();
    } else if (e.key === ' ') {
      e.preventDefault();
      setPlayChoice(!playing);
    }
  };

  // ---- control handlers (keep React state and sim.config in step) ----
  const setSafety = (v: SafetyMode) => {
    setSafetyState(v);
    const sim = getSim();
    sim.config.safety = v;
    sim.mppi.reset();
    sim.clearReadouts();
  };
  const setNominal = (v: NominalMode) => {
    setNominalState(v);
    const sim = getSim();
    sim.config.nominal = v;
    sim.mppi.reset();
  };
  const setParam = <K extends keyof Params>(k: K, v: Params[K]) => {
    const sim = getSim();
    sim.config.params = { ...sim.config.params, [k]: v };
  };
  const setAlpha = (v: number) => {
    setAlphaState(v);
    setParam('alpha', v);
  };
  const setVMax = (v: number) => {
    setVMaxState(v);
    setParam('vMax', v);
  };
  const setKappa = (v: number) => {
    setKappaState(v);
    setParam('kappa', v);
  };
  const setComposition = (v: Composition) => {
    setCompositionState(v);
    setParam('composition', v);
  };
  const setWeight = (s: number) => {
    setWeightSlider(s);
    getSim().config.penaltyWeight = sliderToWeight(s);
  };

  const loadPreset = (id: PresetId) => {
    getSim().loadPreset(id);
    setPreset(id);
    select(-1);
  };
  const reset = () => getSim().reset();
  const toggleBuild = () => {
    const next = !build;
    setBuild(next);
    select(-1);
    // Leaving build mode restarts the run from the (possibly moved) start.
    if (!next) reset();
  };
  const deleteSelected = () => {
    if (selected < 0) return;
    const i = selected;
    editObstacles((s) => {
      s.obstacles.splice(i, 1);
    }, -1);
  };
  const clearAll = () => {
    editObstacles((s) => {
      s.obstacles = [];
    }, -1);
  };
  const setSelectedRadius = (r: number) => {
    const i = selected;
    if (i < 0) return;
    editObstacles((s) => {
      s.obstacles[i].r = r;
    });
  };

  const selRadius = build ? selR : null;
  const penaltyWeight = sliderToWeight(weightSlider);
  const hText = Number.isFinite(readout.hMin) ? readout.hMin.toFixed(2) : '∞';
  const stuckDetail =
    safety === 'cbf'
      ? 'Safe, but no progress. CBFs guarantee safety, not reaching the goal.'
      : 'The goal pull and the obstacle penalty cancel out (a local minimum).';

  return (
    <div className="rounded border border-border bg-paper">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* ================= MAP + READOUTS ================= */}
        <div className="flex min-w-0 flex-col gap-4 p-4 md:p-5">
          <div
            ref={wrapRef}
            className="relative aspect-[3/4] min-h-[320px] w-full overflow-hidden rounded-sm border border-border bg-surface md:aspect-[3/2]"
          >
            <canvas
              ref={canvasRef}
              tabIndex={0}
              role="img"
              aria-label="Top-down map: a robot (white disc) drives toward a draggable goal (crosshair) among solid circular obstacles. A blue wash marks the safe set at the robot's current velocity, the states from which it can still brake in time; red marks states it cannot recover from. Gray and blue arrows show the nominal and the filtered acceleration."
              aria-describedby="cbf-map-help"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onKeyDown={onKeyDown}
              className="absolute inset-0 h-full w-full touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            />
            <p id="cbf-map-help" className="sr-only">
              Arrow keys move the goal (Shift for larger steps). Space plays or pauses. In
              build mode, arrow keys move the selected obstacle, plus and minus resize it,
              and Delete removes it.
            </p>
            {/* Overlaid labels: mode on the left, fallback badge on the right. */}
            <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
              <span className="rounded-full border border-border bg-paper/90 px-2 py-0.5 text-text-primary">
                {safety === 'cbf' ? 'CBF filter' : 'Penalty only'} ·{' '}
                {nominal === 'pd' ? 'Go-to-goal' : 'MPPI'}
              </span>
              {build && (
                <span className="rounded-full border border-accent bg-paper/90 px-2 py-0.5 text-accent">
                  Building (paused)
                </span>
              )}
            </div>
            {readout.status === 'fallback' && (
              <span className="pointer-events-none absolute right-2 top-2 rounded-full border border-warn bg-paper/90 px-2 py-0.5 text-[11px] font-medium text-warn">
                fallback: max brake
              </span>
            )}
          </div>

          {/* Readouts */}
          <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-[minmax(0,2fr)_1fr_1fr]">
            <div className="col-span-2 flex items-center gap-3 rounded-sm border border-border bg-bg px-3 py-2 md:col-span-1">
              <div className="w-[4.5rem] shrink-0">
                <div className="text-xs text-text-secondary">min h(t)</div>
                <div
                  className={`font-mono text-lg tabular-nums ${readout.hMin < 0 ? 'text-danger' : 'text-text-primary'}`}
                  aria-live="off"
                >
                  {hText}
                </div>
              </div>
              <canvas
                ref={sparkRef}
                className="h-10 min-w-0 flex-1"
                aria-label="Sparkline of min h over the last 10 seconds, with a dashed line at zero."
                role="img"
              />
            </div>
            <div className="rounded-sm border border-border bg-bg px-3 py-2">
              <div className="text-xs text-text-secondary">Speed</div>
              <div className="font-mono text-lg tabular-nums text-text-primary">
                {readout.speed.toFixed(2)}
                <span className="ml-1 text-xs text-text-secondary">m/s</span>
              </div>
            </div>
            <div className="rounded-sm border border-border bg-bg px-3 py-2">
              <div className="text-xs text-text-secondary">
                {safety === 'penalty' ? 'Collisions' : 'Fallback steps'}
              </div>
              <div
                className={`font-mono text-lg tabular-nums ${safety === 'penalty' && readout.contacts > 0 ? 'text-danger' : 'text-text-primary'}`}
              >
                {safety === 'penalty' ? readout.contacts : readout.fallbackSteps}
              </div>
            </div>
          </div>

          {/* Status line. Polite live region, so screen readers hear changes. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" role="status" aria-live="polite">
            <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[readout.status]}`} aria-hidden />
            <span className="font-medium text-text-primary">{STATUS_TEXT[readout.status]}</span>
            {readout.status === 'stuck' && (
              <span className="text-text-secondary">
                {stuckDetail}
                {safety === 'cbf' && nominal === 'pd' && (
                  <>
                    {' '}
                    <button type="button" className="link" onClick={() => setNominal('mppi')}>
                      Try MPPI as the nominal controller.
                    </button>
                  </>
                )}
              </span>
            )}
            {readout.status === 'fallback' && (
              <span className="text-text-secondary">No acceleration satisfies every constraint, so it brakes.</span>
            )}
          </div>

          {/* Legend */}
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-accent/30 bg-accent/20" aria-hidden /> safe set at current velocity
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-danger/30 bg-danger/20" aria-hidden /> can’t brake in time
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-text-secondary" aria-hidden /> nominal u
            </li>
            {safety === 'cbf' && (
              <li className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-accent" aria-hidden /> filtered u
              </li>
            )}
            <li>
              {build
                ? 'Tap empty space to add · drag to move · handle to resize'
                : 'Drag or tap to move the goal'}
            </li>
          </ul>
        </div>

        {/* ================= CONTROLS ================= */}
        <div className="flex flex-col gap-5 border-t border-border p-4 md:p-5 lg:border-l lg:border-t-0">
          <div className="flex gap-2">
            <Button variant="primary" onClick={() => setPlayChoice(!playing)} className="flex-1">
              {playing ? 'Pause' : 'Play'}
            </Button>
            <Button onClick={reset} className="flex-1">
              Reset
            </Button>
          </div>

          <Segmented
            legend="Safety"
            value={safety}
            onChange={setSafety}
            options={[
              { value: 'cbf', label: 'CBF filter' },
              { value: 'penalty', label: 'Penalty only' },
            ]}
          />
          <p className="-mt-3 text-xs text-text-faint">{playground.safetyCaption}</p>
          <Segmented
            legend="Nominal controller"
            value={nominal}
            onChange={setNominal}
            options={[
              { value: 'pd', label: 'Go-to-goal' },
              { value: 'mppi', label: 'MPPI' },
            ]}
          />
          {nominal === 'mppi' && safety === 'cbf' && (
            <p className="-mt-3 text-xs text-text-faint">{playground.nominalCaption}</p>
          )}

          {safety === 'cbf' ? (
            <Slider
              label="α (how fast it may approach the boundary)"
              value={alpha}
              min={0.2}
              max={6}
              step={0.1}
              onChange={setAlpha}
              display={alpha.toFixed(1)}
            />
          ) : (
            <Slider
              label="Penalty weight"
              value={weightSlider}
              min={0}
              max={100}
              step={1}
              onChange={setWeight}
              display={penaltyWeight < 0.1 ? penaltyWeight.toFixed(3) : penaltyWeight.toFixed(2)}
              hint="Low: clips obstacles. High: timid and wobbly, and it can still cut corners fast."
            />
          )}
          <Slider
            label="v_max (speed limit)"
            value={vMax}
            min={0.5}
            max={3.5}
            step={0.1}
            onChange={setVMax}
            display={`${vMax.toFixed(1)} m/s`}
          />

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-xs font-medium text-text-secondary">Course</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_IDS.map((id) => (
                <Button key={id} pressed={preset === id} onClick={() => loadPreset(id)} className="px-1.5 text-xs">
                  {getPreset(id).label}
                </Button>
              ))}
            </div>
            <Button pressed={build} onClick={toggleBuild}>
              {build ? 'Done building' : 'Build your own'}
            </Button>
            {build && (
              <div className="flex flex-col gap-3 rounded-sm border border-border bg-bg p-3">
                <Slider
                  label="Selected radius"
                  value={selRadius ?? 0.5}
                  min={MIN_R}
                  max={MAX_R}
                  step={0.05}
                  onChange={setSelectedRadius}
                  display={selRadius !== null ? `${selRadius.toFixed(2)} m` : 'none selected'}
                  disabled={selRadius === null}
                />
                <div className="flex gap-2">
                  <Button variant="danger" onClick={deleteSelected} disabled={selRadius === null} className="flex-1">
                    Delete
                  </Button>
                  <Button variant="danger" onClick={clearAll} className="flex-1">
                    Clear
                  </Button>
                </div>
                <p className="text-xs text-text-secondary">
                  Drag the dashed ring to move the start. The robot and goal are nudged out of
                  any obstacle you place on them.
                </p>
              </div>
            )}
          </fieldset>

          <details className="group rounded-sm border border-border">
            <summary className="cursor-pointer select-none px-3 py-2 text-sm text-text-secondary hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              Advanced
            </summary>
            <div className="flex flex-col gap-4 border-t border-border p-3">
              <Segmented
                legend="Barrier composition"
                value={composition}
                onChange={setComposition}
                options={[
                  { value: 'exact', label: 'Exact min' },
                  { value: 'soft', label: 'Soft-min' },
                ]}
              />
              <Slider
                label="κ (soft-min sharpness)"
                value={kappa}
                min={0.3}
                max={8}
                step={0.1}
                onChange={setKappa}
                display={kappa.toFixed(1)}
                disabled={composition !== 'soft'}
              />
              <p className="text-xs text-text-secondary">
                {playground.compositionCaption}{' '}
                <a href={asset('/publications/')} className="link">
                  See the paper
                </a>
                .
              </p>
              <label className="flex items-center gap-2 text-sm text-text-secondary">
                <input
                  type="checkbox"
                  checked={showSamples}
                  onChange={(e) => setShowSamples(e.target.checked)}
                  className="accent-accent"
                />
                Show MPPI rollouts
              </label>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
