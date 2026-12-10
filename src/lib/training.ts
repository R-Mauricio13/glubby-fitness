import { roundTo, stepOf, type Unit } from './util';

/** How an exercise's working sets are laid out. Stored as JSON on program and session exercises. */
export type Scheme =
  | { type: 'topback'; backPct: number }
  | { type: 'straight'; sets: number; repsLo: number; repsHi: number }
  | { type: 'custom'; sets: { reps: string; label?: string }[] };

export const DEFAULT_SCHEME: Scheme = { type: 'straight', sets: 3, repsLo: 8, repsHi: 12 };

export const parseScheme = (s: string | null | undefined): Scheme => {
  try {
    const v = JSON.parse(s ?? '');
    if (v && (v.type === 'topback' || v.type === 'straight' || v.type === 'custom')) return v as Scheme;
  } catch {}
  return DEFAULT_SCHEME;
};

export type SetSlot = { index: number; kind: 'top' | 'back' | 'work'; label: string; target: string };

/** The working sets a scheme asks for, in order. */
export function slotsFor(s: Scheme): SetSlot[] {
  if (s.type === 'topback')
    return [
      { index: 0, kind: 'top', label: 'Top set', target: '100%' },
      { index: 1, kind: 'back', label: `Backdown ${s.backPct}%`, target: `${s.backPct}%` },
    ];
  if (s.type === 'straight')
    return Array.from({ length: Math.max(1, s.sets) }, (_, i) => ({
      index: i, kind: 'work' as const, label: `Set ${i + 1}`, target: `${s.repsLo}–${s.repsHi} reps`,
    }));
  return s.sets.map((x, i) => ({ index: i, kind: 'work' as const, label: x.label || `Set ${i + 1}`, target: x.reps ? `${x.reps} reps` : '' }));
}

export const schemeSummary = (s: Scheme) =>
  s.type === 'topback' ? `Top set + ${s.backPct}% backdown`
  : s.type === 'straight' ? `${s.sets} × ${s.repsLo}–${s.repsHi}`
  : `${s.sets.length} custom sets`;

export const warmups = (top: number, unit: Unit) =>
  top > 0
    ? [
        { pct: 50, weight: roundTo(top * 0.5, stepOf(unit)), reps: '8' },
        { pct: 80, weight: roundTo(top * 0.8, stepOf(unit)), reps: '2–4' },
      ]
    : [];

/* ---------- plates ---------- */
export type PlateSetup = { base: number; both: boolean };
export const PLATES: Record<Unit, number[]> = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };

export function platesFor(total: number, setup: PlateSetup, unit: Unit) {
  let rem = (total - setup.base) / (setup.both ? 2 : 1);
  const stack: number[] = [];
  if (rem < 0) return { stack, left: 0, under: true };
  for (const p of PLATES[unit]) while (rem >= p - 1e-9) { stack.push(p); rem = Math.round((rem - p) * 1000) / 1000; }
  return { stack, left: rem * (setup.both ? 2 : 1), under: false };
}
