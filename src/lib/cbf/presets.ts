import type { Obstacle } from './types.ts';

export interface Course {
  id: PresetId;
  label: string;
  obstacles: Obstacle[];
  start: { x: number; y: number };
  goal: { x: number; y: number };
}

export type PresetId = 'open' | 'gap' | 'cluttered';

/** All courses are laid out on the 12 x 8 m map (types.ts WORLD). */
const PRESETS: Record<PresetId, Omit<Course, 'id'>> = {
  open: {
    label: 'Open field',
    // The first circle sits just off the straight start→goal line, so the
    // weak-penalty robot clips it while the CBF robot slides around it.
    obstacles: [
      { x: 4.2, y: 4.45, r: 0.8 },
      { x: 7.6, y: 2.7, r: 0.7 },
      { x: 8.4, y: 5.9, r: 0.6 },
      { x: 2.4, y: 1.7, r: 0.5 },
      { x: 5.6, y: 6.9, r: 0.45 },
      { x: 10.2, y: 1.5, r: 0.4 },
    ],
    start: { x: 1, y: 4 },
    goal: { x: 11, y: 4.2 },
  },
  gap: {
    label: 'Narrow gap',
    // Two big circles leave 0.1 m of clearance on each side of the inflated
    // robot at the gap's center (2.5 = r + robotRadius + 0.1), 0.07 m after the
    // 0.03 m barrier margin. At rest there each barrier is
    // h = sqrt(2*a_brake*(0.07 + 0.02)) - sqrt(2*a_brake*0.02) ≈ 0.28 with the
    // default a_max = 2 (see brakeTerm in barriers.ts for the 0.02 shift).
    // Soft-min subtracts ln(2)/kappa ≈ 0.69 at the default kappa = 1, so the
    // gap's center is outside the soft-min safe set (h_soft < 0) but inside
    // the exact-min one. Above kappa ≈ ln 2 / 0.28 ≈ 2.4, soft-min gets
    // through too. The circles run past the map edges, so there's no way around.
    obstacles: [
      { x: 6, y: 6.5, r: 2.2 },
      { x: 6, y: 1.5, r: 2.2 },
    ],
    start: { x: 1.2, y: 4 },
    goal: { x: 10.8, y: 4 },
  },
  cluttered: {
    label: 'Cluttered',
    obstacles: [
      { x: 2.6, y: 2.2, r: 0.45 },
      { x: 2.2, y: 5.4, r: 0.5 },
      { x: 3.9, y: 3.9, r: 0.4 },
      { x: 4.3, y: 1.1, r: 0.35 },
      { x: 4.6, y: 6.4, r: 0.5 },
      { x: 5.6, y: 2.6, r: 0.45 },
      { x: 6.1, y: 4.8, r: 0.4 },
      { x: 7.2, y: 1.4, r: 0.4 },
      { x: 7.4, y: 3.6, r: 0.5 },
      { x: 7.8, y: 6.3, r: 0.45 },
      { x: 9.1, y: 2.4, r: 0.4 },
      { x: 9.3, y: 4.9, r: 0.5 },
      { x: 10.6, y: 3.4, r: 0.35 },
      { x: 10.4, y: 6.6, r: 0.3 },
    ],
    start: { x: 0.8, y: 0.8 },
    goal: { x: 11.2, y: 7.2 },
  },
};

export const PRESET_IDS: PresetId[] = ['open', 'gap', 'cluttered'];

/** Returns a fresh deep copy, so editing a course never mutates the preset. */
export function getPreset(id: PresetId): Course {
  const p = PRESETS[id];
  return {
    id,
    label: p.label,
    obstacles: p.obstacles.map((o) => ({ ...o })),
    start: { ...p.start },
    goal: { ...p.goal },
  };
}
