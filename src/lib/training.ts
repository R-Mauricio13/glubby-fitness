import { cleanPlan, type CardioPlan } from './cardio';
import { convert, isUnit, liftIn, unitOr, type Unit } from './units';
import { roundTo, stepOf } from './util';

/**
 * A warm-up set, for some reps ("8", "2–4"): a % of the first working set's weight, or a typed `weight` ("bar × 10, 135 × 5")
 * with the `unit` it was typed in (shown converted when the exercise is lifted in the other one). A typed one keeps
 * `pct: 0`, so an older app shows it as 0 instead of failing.
 */
export type Warmup = { pct: number; reps: string; weight?: number; unit?: Unit };

/**
 * How an exercise's sets are laid out. Stored as JSON on program and session exercises.
 * `warmups`: missing means "the old default" (50/80% for top + backdown, none otherwise), so older data keeps
 * what it had; new exercises always save it, usually as []. `extra`: sets added during one workout (session only).
 */
export type Scheme = { warmups?: Warmup[]; extra?: number; /** A cardio exercise's target (lib/cardio.ts); `sets` = segments. */ cardio?: CardioPlan } & (
  | { type: 'topback'; backPct: number }
  | { type: 'straight'; sets: number; repsLo: number; repsHi: number }
  | { type: 'custom'; sets: { reps: string; label?: string }[] }
);

/** New exercises: 3 × 10, no warm-ups. */
export const DEFAULT_SCHEME: Scheme = { type: 'straight', sets: 3, repsLo: 10, repsHi: 10, warmups: [] };

export const SUGGESTED_WARMUPS: Warmup[] = [{ pct: 50, reps: '8' }, { pct: 80, reps: '2–4' }];
export const warmupsOf = (s: Scheme): Warmup[] => s.warmups ?? (s.type === 'topback' ? SUGGESTED_WARMUPS : []);

export const parseScheme = (s: string | null | undefined): Scheme => {
  try {
    const v = JSON.parse(s ?? '');
    if (v && (v.type === 'topback' || v.type === 'straight' || v.type === 'custom')) return v as Scheme;
  } catch {}
  return DEFAULT_SCHEME;
};

/** A scheme that came from someone else's phone, kept within what the scheme editor could have made. */
export function cleanScheme(json: string): Scheme {
  const s = parseScheme(json) as Record<string, unknown> & { type: Scheme['type'] };
  const n = (v: unknown, lo: number, hi: number, or: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v as number)) : or);
  const text = (v: unknown) => String(v ?? '').slice(0, 40);
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max).filter(x => x && typeof x === 'object') as Record<string, unknown>[] : []);
  const warmups = Array.isArray(s.warmups) ? { warmups: list(s.warmups, 10).map(w => (Number.isFinite(w.weight) && (w.weight as number) > 0
    ? { pct: 0, reps: text(w.reps), weight: n(w.weight, 0, 2000, 0), ...(isUnit(w.unit) ? { unit: w.unit } : {}) } : { pct: n(w.pct, 1, 100, 50), reps: text(w.reps) })) } : {};
  if (s.type === 'topback') return { type: 'topback', backPct: n(s.backPct, 1, 100, 85), ...warmups };
  if (s.type === 'custom') {
    const sets = list(s.sets, 20).map(x => ({ reps: text(x.reps), ...(x.label ? { label: text(x.label) } : {}) }));
    return sets.length ? { type: 'custom', sets, ...warmups } : DEFAULT_SCHEME;
  }
  const lo = Math.round(n(s.repsLo, 1, 100, 10)), plan = cleanPlan(s.cardio);
  return { type: 'straight', sets: Math.round(n(s.sets, 1, 20, 3)), repsLo: lo, repsHi: Math.round(n(s.repsHi, lo, 100, lo)), ...warmups, ...(plan ? { cardio: plan } : {}) };
}

export type SetSlot = { index: number; kind: 'top' | 'back' | 'work'; label: string; target: string; extra?: boolean };

const repsText = (lo: number, hi: number) => (hi > lo ? `${lo}–${hi}` : `${lo}`);

/** The working sets a scheme asks for, in order, plus any sets added today. */
export function slotsFor(s: Scheme): SetSlot[] {
  const main = mainSlots(s);
  const extraTarget = s.type === 'straight' ? `${repsText(s.repsLo, s.repsHi)} reps` : '';
  for (let i = 0; i < (s.extra ?? 0); i++)
    main.push({ index: main.length, kind: 'work', label: `Set ${main.length + 1}`, target: extraTarget, extra: true });
  return main;
}

/** The same scheme with one set fewer, or null when that one has to stay: the last one left, or half of top + backdown. */
export function withoutSet(s: Scheme, index: number): Scheme | null {
  const extra = s.extra ?? 0, main = mainSlots(s).length;
  if (main + extra < 2 || (s.type === 'topback' && index < main)) return null;
  if (index >= main || (s.type === 'straight' && extra)) return { ...s, extra: extra - 1 }; // straight sets are all alike
  if (s.type === 'straight') return { ...s, sets: main - 1 };
  return s.type === 'custom' ? { ...s, sets: s.sets.filter((_, i) => i !== index) } : null;
}

function mainSlots(s: Scheme): SetSlot[] {
  if (s.type === 'topback')
    return [
      { index: 0, kind: 'top', label: 'Top set', target: '100%' },
      { index: 1, kind: 'back', label: `Backdown ${s.backPct}%`, target: `${s.backPct}%` },
    ];
  if (s.type === 'straight')
    return Array.from({ length: Math.max(1, s.sets) }, (_, i) => ({
      index: i, kind: 'work' as const, label: `Set ${i + 1}`, target: `${repsText(s.repsLo, s.repsHi)} reps`,
    }));
  return s.sets.map((x, i) => ({ index: i, kind: 'work' as const, label: x.label || `Set ${i + 1}`, target: !x.reps ? '' : /\d$/.test(x.reps) ? `${x.reps} reps` : x.reps }));  // “AMRAP”, not “AMRAP reps”
}

export function schemeSummary(s: Scheme) {
  const sets = s.type === 'topback' ? `Top set + ${s.backPct}% backdown`
    : s.type === 'straight' ? `${s.sets} × ${repsText(s.repsLo, s.repsHi)}`
    : `${s.sets.length} custom set${s.sets.length === 1 ? '' : 's'}`;
  const w = warmupsOf(s).length;
  return w ? `${sets} · ${w} warm-up${w > 1 ? 's' : ''}` : sets;
}

export const isTyped = (w: Warmup) => (w.weight ?? 0) > 0;

/**
 * Every warm-up with its weight in `unit` (the exercise's): typed ones as typed (converted if typed in the other unit), % ones
 * worked out from the first working set (null until it has a weight).
 */
export const warmupSets = (s: Scheme, first: number, unit: Unit) =>
  warmupsOf(s).map(w => ({ ...w, typed: isTyped(w),
    weight: isTyped(w) ? liftIn(w.weight!, unitOr(w.unit, unit), unit) : first > 0 ? roundTo(first * w.pct / 100, stepOf(unit)) : null }));

/** Sets done (with reps) and total volume (weight × reps added up, in `unit`) for a workout's summary. */
export function sessionTotals(items: { sets: { weight: number | null; reps: number | null; unit?: string | null }[] }[], unit: Unit) {
  const done = items.flatMap(it => it.sets).filter(s => (s.reps ?? 0) > 0);
  return { sets: done.length, volume: done.reduce((sum, s) => sum + convert(s.weight ?? 0, unitOr(s.unit, unit), unit) * s.reps!, 0) };
}

/* ---------- plates ---------- */
/**
 * How an exercise is loaded: bar or sled weight, and whether plates go on both sides. `stack`: plates on the bar in the
 * calculator now; `used`: loads put on recent sets, newest first, so each set is drawn with the plates you chose for it.
 */
export type PlateSetup = { base: number; both: boolean; stack?: number[]; used?: number[][]; /** What `base` and the plates are in. */ unit?: Unit };
/** A standard Olympic bar. */
export const barFor = (unit: Unit) => (unit === 'kg' ? 20 : 45);
/** Remember the calculator's plates as used on a set. */
export const rememberLoad = (s: PlateSetup): PlateSetup => {
  if (!s.stack?.length) return s;
  const key = (x: number[]) => [...x].sort((a, b) => b - a).join();
  const mine = key(s.stack);
  return { ...s, used: [s.stack, ...(s.used ?? []).filter(x => key(x) !== mine)].slice(0, 12) };
};
export const stackTotal = (s: PlateSetup) =>
  Math.round((s.base + (s.stack ?? []).reduce((a, b) => a + b, 0) * (s.both ? 2 : 1)) * 100) / 100;
export const PLATES: Record<Unit, number[]> = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };

/** Plates that make a weight: the ones you loaded yourself if they add up to it, otherwise the fewest. */
export function platesFor(total: number, setup: PlateSetup, unit: Unit) {
  const mine = (setup.used ?? []).find(stack => Math.abs(stackTotal({ ...setup, stack }) - total) < 0.01);
  if (mine) return { stack: [...mine].sort((a, b) => b - a), left: 0, under: false };
  let rem = (total - setup.base) / (setup.both ? 2 : 1);
  const stack: number[] = [];
  if (rem < 0) return { stack, left: 0, under: true };
  for (const p of PLATES[unit]) while (rem >= p - 1e-9) { stack.push(p); rem = Math.round((rem - p) * 1000) / 1000; }
  return { stack, left: rem * (setup.both ? 2 : 1), under: false };
}
