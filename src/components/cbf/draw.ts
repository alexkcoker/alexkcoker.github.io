import { compositeBarrier } from '@/lib/cbf/barriers';
import { MPPI_VIZ_PATHS } from '@/lib/cbf/mppi';
import { HISTORY_LEN, type Sim } from '@/lib/cbf/sim';
import { WORLD } from '@/lib/cbf/types';

/**
 * Canvas drawing for the CBF sandbox. Kept separate from the React component
 * so the component only deals with state and input.
 */

/**
 * Every color the canvas uses. The canvas can't read Tailwind classes, so the
 * values come from `--cbf-*` CSS variables in globals.css (read once at
 * mount by readCanvasTheme); the defaults here are only a fallback.
 */
export interface CanvasTheme {
  letterbox: string;
  map: string;
  grid: string;
  frame: string;
  obstacle: string;
  obstacleEdge: string;
  inflated: string;
  /** Safe-set and unsafe overlay tints, as RGBA bytes for ImageData. */
  safe: [number, number, number, number];
  unsafe: [number, number, number, number];
  robot: string;
  robotTick: string;
  collision: string;
  goal: string;
  goalDot: string;
  start: string;
  trail: string;
  nominal: string;
  filtered: string;
  samples: string;
  plan: string;
  select: string;
  handleRing: string;
  spark: string;
  sparkZero: string;
  sparkNegative: string;
}

const FALLBACK = {
  letterbox: '#f2f0ec',
  map: '#ffffff',
  grid: 'rgba(27,27,31,0.06)',
  frame: '#d9d4cb',
  obstacle: '#2a2d34',
  obstacleEdge: '#0f1115',
  inflated: 'rgba(42,45,52,0.4)',
  safe: 'rgba(31,78,156,0.13)',
  unsafe: 'rgba(196,48,36,0.2)',
  robot: '#1f4e9c',
  robotTick: '#ffffff',
  collision: '#c43024',
  goal: '#1b1b1f',
  goalDot: '#1f4e9c',
  start: '#6f6a63',
  trail: 'rgba(27,27,31,0.3)',
  nominal: 'rgba(87,83,78,0.85)',
  filtered: '#1f4e9c',
  samples: 'rgba(27,27,31,0.12)',
  plan: '#1f4e9c',
  select: '#1f4e9c',
  handleRing: '#ffffff',
  spark: '#1f4e9c',
  sparkZero: '#8a857e',
  sparkNegative: '#c43024',
};

/** camelCase key -> CSS variable name, e.g. obstacleEdge -> --cbf-obstacle-edge. */
const cssVar = (k: string) => `--cbf-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;

/** Parses any CSS color to RGBA bytes by letting a 1x1 canvas rasterize it. */
function toRgba(color: string): [number, number, number, number] {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const ctx = c.getContext('2d');
  if (!ctx) return [0, 0, 0, 0];
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  // getImageData un-premultiplies, so d[0..2] is the color and d[3] its alpha.
  return [d[0], d[1], d[2], d[3]];
}

export function readCanvasTheme(el: Element): CanvasTheme {
  const cs = getComputedStyle(el);
  const get = (k: keyof typeof FALLBACK) => cs.getPropertyValue(cssVar(k)).trim() || FALLBACK[k];
  const strings = Object.fromEntries(
    (Object.keys(FALLBACK) as (keyof typeof FALLBACK)[]).map((k) => [k, get(k)]),
  ) as Record<keyof typeof FALLBACK, string>;
  return { ...strings, safe: toRgba(strings.safe), unsafe: toRgba(strings.unsafe) };
}

/**
 * World -> CSS-pixel mapping, letterboxed to keep the map's aspect ratio.
 *
 * On a portrait canvas (phones) the 12 x 8 m map is drawn rotated 90°, so the
 * robot drives bottom-to-top and the map fills the tall box instead of being
 * a thin 3:2 strip. Rotated: screen x <- world y, screen y <- (W - world x).
 * Nothing on the canvas is text, so the rotation can't turn a label sideways.
 */
export interface View {
  scale: number;
  ox: number;
  oy: number;
  dpr: number;
  cssW: number;
  cssH: number;
  rotated: boolean;
}

export function computeView(cssW: number, cssH: number, dpr: number): View {
  const rotated = cssH > cssW;
  const mapW = rotated ? WORLD.h : WORLD.w;
  const mapH = rotated ? WORLD.w : WORLD.h;
  const scale = Math.min(cssW / mapW, cssH / mapH);
  return {
    scale,
    ox: (cssW - mapW * scale) / 2,
    oy: (cssH - mapH * scale) / 2,
    dpr,
    cssW,
    cssH,
    rotated,
  };
}

export function screenToWorld(v: View, sx: number, sy: number): { x: number; y: number } {
  const u = (sx - v.ox) / v.scale;
  const w = (sy - v.oy) / v.scale;
  return v.rotated ? { x: WORLD.w - w, y: u } : { x: u, y: w };
}

/** Sets a world-metres transform on ctx (including DPR and rotation). */
function setWorldTransform(ctx: CanvasRenderingContext2D, v: View): void {
  const k = v.dpr * v.scale;
  if (v.rotated) {
    // (x, y) -> (ox + s*y, oy + s*(W - x))
    ctx.setTransform(0, -k, k, 0, v.dpr * v.ox, v.dpr * v.oy + k * WORLD.w);
  } else {
    ctx.setTransform(k, 0, 0, k, v.dpr * v.ox, v.dpr * v.oy);
  }
}

/**
 * Safe-set slice on a coarse grid: min_i h_i(p_grid, v_robot) per cell, written
 * into a small offscreen image and stretched over the map with smoothing on.
 * That's ~10k barrier evaluations per frame instead of one per pixel, and the
 * bilinear upscale gives soft edges for free.
 */
export class SafeSetOverlay {
  static readonly COLS = 120; // 10 cells per metre
  static readonly ROWS = 80;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly img: ImageData | null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SafeSetOverlay.COLS;
    this.canvas.height = SafeSetOverlay.ROWS;
    this.ctx = this.canvas.getContext('2d');
    this.img = this.ctx?.createImageData(SafeSetOverlay.COLS, SafeSetOverlay.ROWS) ?? null;
  }

  /** Recomputes the grid for the robot's current velocity and draws it in world units. */
  draw(target: CanvasRenderingContext2D, sim: Sim, theme: CanvasTheme): void {
    if (!this.ctx || !this.img) return;
    const { COLS, ROWS } = SafeSetOverlay;
    const data = this.img.data;
    const { vx, vy } = sim.state;
    const params = sim.config.params;
    // Penalty mode has no filter, but the overlay still shows the same
    // exact-min braking set for reference, so you can watch it leave the set.
    const composition = sim.config.safety === 'cbf' ? params.composition : 'exact';
    const cw = WORLD.w / COLS;
    const ch = WORLD.h / ROWS;
    for (let j = 0; j < ROWS; j++) {
      const y = (j + 0.5) * ch;
      for (let i = 0; i < COLS; i++) {
        const x = (i + 0.5) * cw;
        const h = compositeBarrier(x, y, vx, vy, sim.obstacles, params, composition);
        const c = h >= 0 ? theme.safe : theme.unsafe;
        const k = 4 * (j * COLS + i);
        data[k] = c[0];
        data[k + 1] = c[1];
        data[k + 2] = c[2];
        data[k + 3] = c[3];
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
    target.imageSmoothingEnabled = true;
    target.drawImage(this.canvas, 0, 0, WORLD.w, WORLD.h);
  }
}

export interface SceneOptions {
  build: boolean;
  selected: number;
  showSamples: boolean;
}

/** Radius-handle position for an obstacle (on its +x edge). */
export function handlePos(o: { x: number; y: number; r: number }): { x: number; y: number } {
  return { x: o.x + o.r, y: o.y };
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  v: View,
  sim: Sim,
  overlay: SafeSetOverlay,
  theme: CanvasTheme,
  opts: SceneOptions,
): void {
  const { dpr, scale } = v;
  /** Converts a CSS-pixel length to world units (for line widths etc.). */
  const px = (n: number) => n / scale;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = theme.letterbox;
  ctx.fillRect(0, 0, v.cssW * dpr, v.cssH * dpr);
  // From here on, draw in world metres.
  setWorldTransform(ctx, v);

  ctx.fillStyle = theme.map;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);

  overlay.draw(ctx, sim, theme);

  // 1 m grid
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = px(1);
  ctx.beginPath();
  for (let x = 1; x < WORLD.w; x++) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD.h);
  }
  for (let y = 1; y < WORLD.h; y++) {
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = theme.frame;
  ctx.lineWidth = px(1.5);
  ctx.strokeRect(0, 0, WORLD.w, WORLD.h);

  // Trail
  if (sim.trailCount > 1) {
    ctx.strokeStyle = theme.trail;
    ctx.lineWidth = px(1.5);
    ctx.beginPath();
    const n = sim.trailCount;
    const len = sim.trail.length / 2;
    const start = (sim.trailHead - n + len) % len;
    for (let k = 0; k < n; k++) {
      const idx = ((start + k) % len) * 2;
      if (k === 0) ctx.moveTo(sim.trail[idx], sim.trail[idx + 1]);
      else ctx.lineTo(sim.trail[idx], sim.trail[idx + 1]);
    }
    ctx.lineTo(sim.state.px, sim.state.py);
    ctx.stroke();
  }

  // Obstacles: inflated footprint (dashed), then the solid, dark body.
  const rr = sim.config.params.robotRadius;
  sim.obstacles.forEach((o, i) => {
    const sel = opts.build && i === opts.selected;
    ctx.setLineDash([px(4), px(4)]);
    ctx.strokeStyle = theme.inflated;
    ctx.lineWidth = px(1);
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r + rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = theme.obstacle;
    ctx.strokeStyle = sel ? theme.select : theme.obstacleEdge;
    ctx.lineWidth = px(sel ? 3 : 1.5);
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (sel) {
      const hp = handlePos(o);
      ctx.fillStyle = theme.select;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, px(7), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.handleRing;
      ctx.lineWidth = px(2);
      ctx.stroke();
    }
  });

  // MPPI rollouts and plan
  if (sim.config.nominal === 'mppi' && opts.showSamples) {
    const m = sim.mppi;
    const T1 = m.T + 1;
    ctx.strokeStyle = theme.samples;
    ctx.lineWidth = px(1);
    ctx.beginPath();
    for (let k = 0; k < MPPI_VIZ_PATHS; k++) {
      const base = k * T1 * 2;
      ctx.moveTo(m.vizPaths[base], m.vizPaths[base + 1]);
      for (let t = 1; t < T1; t++) ctx.lineTo(m.vizPaths[base + 2 * t], m.vizPaths[base + 2 * t + 1]);
    }
    ctx.stroke();
    ctx.strokeStyle = theme.plan;
    ctx.setLineDash([px(5), px(4)]);
    ctx.lineWidth = px(2);
    ctx.beginPath();
    ctx.moveTo(m.planPath[0], m.planPath[1]);
    for (let t = 1; t < T1; t++) ctx.lineTo(m.planPath[2 * t], m.planPath[2 * t + 1]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Start marker (build mode only, since it's draggable there)
  if (opts.build) {
    ctx.strokeStyle = theme.start;
    ctx.lineWidth = px(1.5);
    ctx.setLineDash([px(3), px(3)]);
    ctx.beginPath();
    ctx.arc(sim.start.x, sim.start.y, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Goal: ring + crosshair
  const g = sim.goal;
  ctx.strokeStyle = theme.goal;
  ctx.lineWidth = px(2);
  ctx.beginPath();
  ctx.arc(g.x, g.y, 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(g.x - 0.34, g.y);
  ctx.lineTo(g.x + 0.34, g.y);
  ctx.moveTo(g.x, g.y - 0.34);
  ctx.lineTo(g.x, g.y + 0.34);
  ctx.stroke();
  ctx.fillStyle = theme.goalDot;
  ctx.beginPath();
  ctx.arc(g.x, g.y, 0.07, 0, Math.PI * 2);
  ctx.fill();

  // Control arrows: nominal (gray) vs applied (accent). 0.3 m per m/s^2.
  const s = sim.state;
  const arrow = (ux: number, uy: number, color: string) => {
    const k = 0.3;
    const ex = s.px + ux * k;
    const ey = s.py + uy * k;
    const len = Math.hypot(ux, uy) * k;
    if (len < 0.05) return;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = px(2);
    ctx.beginPath();
    ctx.moveTo(s.px, s.py);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const a = Math.atan2(uy, ux);
    const hl = px(7);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - hl * Math.cos(a - 0.45), ey - hl * Math.sin(a - 0.45));
    ctx.lineTo(ex - hl * Math.cos(a + 0.45), ey - hl * Math.sin(a + 0.45));
    ctx.closePath();
    ctx.fill();
  };
  arrow(sim.uNom.x, sim.uNom.y, theme.nominal);
  if (sim.config.safety === 'cbf') arrow(sim.u.x, sim.u.y, theme.filtered);

  // Robot: disc + heading tick; flashes the collision color on contact.
  const hit = sim.flash > 0 && Math.floor(sim.flash * 10) % 2 === 0;
  ctx.fillStyle = hit ? theme.collision : theme.robot;
  ctx.beginPath();
  ctx.arc(s.px, s.py, rr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.robotTick;
  ctx.lineWidth = px(3);
  ctx.beginPath();
  ctx.moveTo(s.px, s.py);
  ctx.lineTo(s.px + Math.cos(sim.heading) * rr, s.py + Math.sin(sim.heading) * rr);
  ctx.stroke();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Last ~10 s of min h(t), with a dashed line at h = 0. */
export function drawSparkline(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  sim: Sim,
  theme: CanvasTheme,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const n = sim.historyCount;
  // Fixed-ish vertical range so the zero line doesn't jump around; it only
  // grows if h goes outside it.
  let lo = -0.5;
  let hi = 3;
  for (let k = 0; k < n; k++) {
    const h = sim.history[(sim.historyHead - n + k + HISTORY_LEN) % HISTORY_LEN];
    if (h < lo) lo = h;
    if (h > hi) hi = Math.min(h, 8);
  }
  const pad = 3;
  const y = (h: number) => pad + (1 - (Math.min(h, hi) - lo) / (hi - lo)) * (cssH - 2 * pad);
  const x = (k: number) => (k / (HISTORY_LEN - 1)) * cssW;

  ctx.strokeStyle = theme.sparkZero;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y(0));
  ctx.lineTo(cssW, y(0));
  ctx.stroke();
  ctx.setLineDash([]);

  if (n < 2) return;
  const offset = HISTORY_LEN - n; // right-align so "now" is the right edge
  const trace = () => {
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const h = sim.history[(sim.historyHead - n + k + HISTORY_LEN) % HISTORY_LEN];
      if (k === 0) ctx.moveTo(x(offset + k), y(h));
      else ctx.lineTo(x(offset + k), y(h));
    }
    ctx.stroke();
  };
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = theme.spark;
  trace();
  // Any stretch below zero gets redrawn in the negative color.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y(0), cssW, cssH);
  ctx.clip();
  ctx.strokeStyle = theme.sparkNegative;
  trace();
  ctx.restore();
}
