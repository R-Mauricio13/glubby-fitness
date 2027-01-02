import { EXERCISE_LIBRARY } from '@/data/exercises';
import type { Unit } from './units';

/**
 * Cardio (PRD "Cardio"). A cardio exercise (muscle 'cardio') logs segments instead of sets: each is a `session_sets` row
 * with weight and reps empty and its numbers in `data` (JSON, `Segment`), so older apps see an empty set and lifting
 * numbers (volume, e1RM, PRs, movers, plates) never count it. Which fields an exercise shows is `exercises.cardio` (JSON,
 * `CardioConfig`); NULL means its defaults. Everything here is pure, for the screens, posts, Progress and Excel.
 */

/** Distance unit. Each segment keeps the one it was typed in and is shown converted, like weights. */
export type Dist = 'mi' | 'km';
export const isDist = (u: unknown): u is Dist => u === 'mi' || u === 'km';
export const KM_PER_MI = 1.609344;
const M_PER_FT = 0.3048;
/** The lifting unit's distance: lb → mi, kg → km. */
export const distFor = (lift: Unit): Dist => (lift === 'kg' ? 'km' : 'mi');

/**
 * How a field's number reads and converts. `time`: seconds, shown 30:00. `dist` in mi/km, `speed` per hour, `pace` seconds
 * per mi/km, `elev` ft/m: all follow the distance unit. `num`: as typed, with `unit`.
 */
export type FieldKind = 'time' | 'dist' | 'speed' | 'pace' | 'elev' | 'num';
/** `sum`: totals add up (time, distance); otherwise they're averaged, by time where the segments have one. */
export type FieldDef = { key: string; label: string; kind: FieldKind; unit: string; sum: boolean; max: number; custom?: boolean };

const f = (key: string, label: string, kind: FieldKind, sum: boolean, max: number, unit = ''): FieldDef => ({ key, label, kind, unit, sum, max });
/** The built-in fields, in the order they show. Keys are stored in phones' data: never change one. */
export const FIELDS: FieldDef[] = [
  f('time', 'Time', 'time', true, 7 * 86400), f('dist', 'Distance', 'dist', true, 10000), f('speed', 'Speed', 'speed', false, 500),
  f('pace', 'Pace', 'pace', false, 86400), f('split', 'Split', 'time', false, 86400, '/500 m'), f('incline', 'Incline', 'num', false, 100, '%'),
  f('res', 'Resistance', 'num', false, 1000), f('level', 'Level', 'num', false, 1000), f('hr', 'Heart rate', 'num', false, 260, 'bpm'),
  f('cadence', 'Cadence', 'num', false, 500, 'rpm'), f('watts', 'Power', 'num', false, 5000, 'W'), f('strokes', 'Stroke rate', 'num', false, 200, 'spm'),
  f('cal', 'Calories', 'num', true, 50000, 'kcal'), f('steps', 'Steps', 'num', true, 1e6), f('floors', 'Floors', 'num', true, 10000),
  f('elev', 'Elevation gain', 'elev', true, 100000), f('laps', 'Laps', 'num', true, 10000), f('jumps', 'Jumps', 'num', true, 1e6),
  f('rpe', 'Effort', 'num', false, 10, '/10'),
];
const BUILT_IN = new Map(FIELDS.map(x => [x.key, x]));
const KEY = /^[a-z][a-z0-9]{0,11}$/;
/** Custom field keys: 'c' and a number, never reused within an exercise. */
const CUSTOM_KEY = /^c\d{1,4}$/;
export const MAX_CUSTOM = 12, MAX_SEGMENTS = 50;
const CUSTOM_MAX = 1e7;

/* ---------- which fields an exercise has ---------- */
export type CustomField = { k: string; name: string; unit: string; sum: boolean };
/** `on`: the fields switched on, in order. `du`: this exercise's own distance unit (missing: the lifting setting's). */
export type CardioConfig = { on: string[]; custom: CustomField[]; du?: Dist };

type CardioLike = { muscle?: string | null; name?: string | null; cardio?: string | null };
export const isCardio = (ex: { muscle?: string | null } | null | undefined) => ex?.muscle === 'cardio';

const DEFAULTS = new Map(EXERCISE_LIBRARY.filter(x => x.fields).map(x => [x.name.toLowerCase(), x.fields!]));
/** What a cardio exercise starts with: the library's list, or time, distance and heart rate for your own. */
export const defaultFields = (name?: string | null) => DEFAULTS.get((name ?? '').trim().toLowerCase()) ?? ['time', 'dist', 'hr'];

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export function cleanCustom(v: unknown): CustomField[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.slice(0, MAX_CUSTOM).flatMap(x => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>, k = String(o.k ?? ''), name = text(o.name, 24);
    if (!CUSTOM_KEY.test(k) || !name || seen.has(k)) return [];
    seen.add(k);
    return [{ k, name, unit: text(o.unit, 10), sum: o.sum === true }];
  });
}

/**
 * An exercise's fields, from its `cardio` column (this phone's, or someone else's in a post: anything odd is dropped).
 * Without one: its defaults.
 */
export function cardioConfig(ex: CardioLike | null | undefined): CardioConfig {
  let o: Record<string, unknown> | null = null;
  try { const v = JSON.parse(ex?.cardio ?? ''); if (v && typeof v === 'object' && !Array.isArray(v)) o = v as Record<string, unknown>; } catch {}
  const custom = cleanCustom(o?.custom);
  const known = (k: unknown): k is string => typeof k === 'string' && (BUILT_IN.has(k) || custom.some(c => c.k === k));
  const on = o && Array.isArray(o.on) ? [...new Set(o.on.filter(known))].slice(0, 40) : defaultFields(ex?.name);
  return { on, custom, ...(isDist(o?.du) ? { du: o.du } : {}) };
}
export const configJson = (c: CardioConfig) => JSON.stringify(c);

/** Every field the exercise knows: built-in ones, then its own. */
export const fieldsOf = (c: CardioConfig): FieldDef[] =>
  [...FIELDS, ...c.custom.map(x => ({ key: x.k, label: x.name, kind: 'num' as const, unit: x.unit, sum: x.sum, max: CUSTOM_MAX, custom: true }))];
/** The fields switched on, in their order. */
export const shownFields = (c: CardioConfig) => {
  const all = new Map(fieldsOf(c).map(x => [x.key, x]));
  return c.on.flatMap(k => (all.has(k) ? [all.get(k)!] : []));
};
/** A new custom field's key. */
export const nextCustomKey = (c: CardioConfig) => `c${Math.max(0, ...c.custom.map(x => +x.k.slice(1))) + 1}`;
/** The distance unit this exercise is shown in. */
export const distOf = (c: CardioConfig, lift: Unit): Dist => c.du ?? distFor(lift);

/* ---------- segments ---------- */
/** One segment as stored: its numbers by field key, in `du`. */
export type Segment = { du: Dist; v: Record<string, number> };

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
const maxOf = (k: string) => BUILT_IN.get(k)?.max ?? CUSTOM_MAX;
/**
 * A segment from its `data` text. Also reads ones from other phones and other people, so it's kept within limits: at
 * most 40 fields, known key shapes, numbers from 0 to the field's maximum. Null when there's nothing in it.
 */
export function parseSegment(data: string | null | undefined): Segment | null {
  if (!data || data.length > 4000) return null;
  let o: unknown;
  try { o = JSON.parse(data); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const { du, v } = o as { du?: unknown; v?: unknown };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 40))
    if (KEY.test(k) && typeof x === 'number' && Number.isFinite(x) && x > 0) out[k] = clamp(x, maxOf(k));
  return Object.keys(out).length ? { du: isDist(du) ? du : 'mi', v: out } : null;
}
/** What goes in `data`: null for an empty segment (it counts as skipped). */
export function segmentData(du: Dist, v: Record<string, number | null | undefined>): string | null {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(v)) if (KEY.test(k) && x != null && Number.isFinite(x) && x > 0) out[k] = Math.round(clamp(x, maxOf(k)) * 1000) / 1000;
  return Object.keys(out).length ? JSON.stringify({ du, v: out }) : null;
}

/** A value of field `kind` in another distance unit. */
export function convertField(kind: FieldKind, x: number, from: Dist, to: Dist) {
  if (from === to) return x;
  const k = to === 'km' ? KM_PER_MI : 1 / KM_PER_MI; // km per mi, or mi per km
  if (kind === 'dist' || kind === 'speed') return x * k;
  if (kind === 'pace') return x / k;
  if (kind === 'elev') return to === 'km' ? x * M_PER_FT : x / M_PER_FT;
  return x;
}
const kindOf = (k: string, defs?: Map<string, FieldDef>) => defs?.get(k)?.kind ?? BUILT_IN.get(k)?.kind ?? 'num';
/** A segment's numbers in `to`. */
export const segmentIn = (s: Segment, to: Dist): Record<string, number> =>
  Object.fromEntries(Object.entries(s.v).map(([k, x]) => [k, convertField(kindOf(k), x, s.du, to)]));

/**
 * Totals for one exercise in a workout, in `to`: time, distance and the like add up; the others are averaged, weighted
 * by each segment's time where every segment with that number has a time. Speed and pace come from time and distance
 * when none were typed. `sum` says which custom fields add up.
 */
export function cardioTotals(segs: Segment[], to: Dist, defs: FieldDef[] = FIELDS): Record<string, number> {
  const rows = segs.map(s => segmentIn(s, to));
  const by = new Map(defs.map(d => [d.key, d]));
  const out: Record<string, number> = {};
  for (const k of new Set(rows.flatMap(r => Object.keys(r)))) {
    const has = rows.filter(r => r[k] != null);
    const sum = by.get(k)?.sum ?? BUILT_IN.get(k)?.sum ?? false;
    if (sum) { out[k] = has.reduce((a, r) => a + r[k], 0); continue; }
    const timed = has.every(r => (r.time ?? 0) > 0);
    const w = has.reduce((a, r) => a + (timed ? r.time : 1), 0);
    out[k] = has.reduce((a, r) => a + r[k] * (timed ? r.time : 1), 0) / w;
  }
  // From the segments that have both.
  const both = rows.filter(r => (r.time ?? 0) > 0 && (r.dist ?? 0) > 0);
  const t = both.reduce((a, r) => a + r.time, 0), d = both.reduce((a, r) => a + r.dist, 0);
  if (t > 0 && d > 0) {
    if (out.speed == null) out.speed = d / (t / 3600);
    if (out.pace == null) out.pace = t / d;
  }
  return out;
}

/* ---------- showing numbers ---------- */
/** Seconds as 30:00 or 1:02:03. */
export function fmtDuration(s: number) {
  const r = Math.round(s), h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), sec = r % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
const trim = (x: number, dp: number) => String(Math.round(x * 10 ** dp) / 10 ** dp);
/** The unit a field shows with, in `du`. */
export function unitText(d: FieldDef, du: Dist) {
  if (d.kind === 'dist') return du;
  if (d.kind === 'speed') return du === 'mi' ? 'mph' : 'km/h';
  if (d.kind === 'pace') return `/${du}`;
  if (d.kind === 'elev') return du === 'mi' ? 'ft' : 'm';
  return d.unit;
}
/** A field's number for showing, with its unit: "30:00", "3.1 mi", "8:05 /mi", "148 bpm". */
export function fmtField(d: FieldDef, x: number, du: Dist) {
  const u = unitText(d, du);
  const n = d.kind === 'time' || d.kind === 'pace' ? fmtDuration(x)
    : d.kind === 'dist' ? trim(x, 2) : d.kind === 'speed' ? trim(x, 1) : d.kind === 'elev' ? trim(x, 0) : trim(x, x >= 100 ? 0 : 1);
  return u ? (u.startsWith('/') || u === '%' ? `${n}${u === '%' ? '' : ' '}${u}` : `${n} ${u}`) : n;
}
/** The number as it goes in a box (no unit). Time kinds split into minutes and seconds. */
export const boxValue = (d: FieldDef, x: number) => (d.kind === 'dist' ? trim(x, 2) : d.kind === 'speed' ? trim(x, 2) : trim(x, 1));
/** Minutes and seconds for a time box. */
export const minSec = (s: number) => ({ m: String(Math.floor(Math.round(s) / 60)), s: String(Math.round(s) % 60) });

/**
 * Totals in the order to show them: the exercise's fields first, then any other field that has a number. Numbers of a
 * field it no longer has (a deleted one of its own) stay stored but don't show: there's no name for them.
 */
export function orderedTotals(totals: Record<string, number>, c: CardioConfig) {
  const all = fieldsOf(c), by = new Map(all.map(x => [x.key, x]));
  const keys = [...new Set([...c.on, ...all.map(x => x.key)])].filter(k => totals[k] != null);
  return keys.map(k => ({ def: by.get(k)!, value: totals[k] }));
}

/** One line for a post or a list: "30:00 · 1.8 mi · avg HR 148". Time and distance, then up to two more of its fields. */
export function cardioLine(totals: Record<string, number>, c: CardioConfig, du: Dist) {
  const parts = orderedTotals(totals, c);
  const lead = ['time', 'dist'].flatMap(k => parts.filter(p => p.def.key === k));
  const rest = parts.filter(p => p.def.key !== 'time' && p.def.key !== 'dist' && c.on.includes(p.def.key)).slice(0, lead.length ? 2 : 3);
  return [...lead, ...rest].map(({ def, value }) => (def.key === 'hr' ? `avg HR ${Math.round(value)}`
    : def.sum || def.key === 'time' || def.key === 'dist' ? fmtField(def, value, du) : `${def.label.toLowerCase()} ${fmtField(def, value, du)}`)).join(' · ');
}
/** One segment's numbers as a line, time and distance first: "10:00 · 1 mi · 6 mph · 2%". */
const lead = (k: string) => (k === 'time' ? 0 : k === 'dist' ? 1 : 2);
export const segmentLine = (v: Record<string, number>, c: CardioConfig, du: Dist) => {
  const parts = orderedTotals(v, c);
  return [...parts].sort((a, b) => lead(a.def.key) - lead(b.def.key)).map(({ def, value }) => fmtField(def, value, du)).join(' · ');
};

/* ---------- typing ---------- */
/** A box's text as a number (comma or point), null when empty or not a number. */
export const boxNum = (s: string | undefined) => {
  if (s == null || s.trim() === '') return null;
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};
/** Minutes and seconds boxes as seconds; null when both are empty. */
export const secondsOf = (m: string | undefined, s: string | undefined) => {
  const a = boxNum(m), b = boxNum(s);
  return a == null && b == null ? null : Math.round((a ?? 0) * 60 + (b ?? 0));
};

/* ---------- targets (programs and saved workouts) ---------- */
/**
 * A cardio exercise's target in a program: optional numbers for some fields ("20 min", "2 mi at 12%"), in `du`. It rides
 * on the slot's scheme (`scheme.cardio`), a 1 × 1 straight scheme that older apps show as it is. `sets`: segments to start with.
 */
export type CardioPlan = { target?: Record<string, number>; du?: Dist };
/** A plan from someone else's phone (or an old scheme), within limits. Null without one. */
export function cleanPlan(v: unknown): CardioPlan | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const target: Record<string, number> = {};
  if (o.target && typeof o.target === 'object' && !Array.isArray(o.target))
    for (const [k, x] of Object.entries(o.target as Record<string, unknown>).slice(0, 20))
      if (KEY.test(k) && typeof x === 'number' && Number.isFinite(x) && x > 0) target[k] = clamp(x, maxOf(k));
  return { ...(Object.keys(target).length ? { target } : {}), ...(isDist(o.du) ? { du: o.du } : {}) };
}
/** "Target 20:00 · 2 mi · 12%", in `du`; "" without one. */
export function targetText(plan: CardioPlan | null | undefined, c: CardioConfig, du: Dist) {
  if (!plan?.target || !Object.keys(plan.target).length) return '';
  return segmentLine(segmentIn({ du: plan.du ?? du, v: plan.target }, du), c, du);
}

/** A cardio slot's plan in a program or the Excel export: "3 segments · Target 20:00 · 2 mi", or "No target". */
export function planText(s: { sets?: unknown; cardio?: CardioPlan }, c: CardioConfig, du: Dist) {
  const n = segmentCount({ ...s, extra: 0 }), target = targetText(s.cardio, c, du);
  return [n > 1 ? `${n} segments` : '', target ? `Target ${target}` : 'No target'].filter(Boolean).join(' · ');
}

/** How many segments a workout shows: the plan's, plus any added today. An exercise added without a plan starts with one. */
export const segmentCount = (s: { sets?: unknown; extra?: number; cardio?: unknown }) =>
  (s.cardio && typeof s.sets === 'number' ? Math.max(1, Math.min(MAX_SEGMENTS, s.sets)) : 1) + (s.extra ?? 0);

/** True for a row that was logged: reps for a set, numbers for a segment. */
export const isDone = (s: { reps: number | null; data?: string | null }) => (s.reps ?? 0) > 0 || !!parseSegment(s.data);

/** Totals of a cardio exercise's logged rows, in `du`, with the line to show; null when nothing was logged. */
export function summarize(rows: { data?: string | null }[], c: CardioConfig, du: Dist) {
  const segs = rows.map(r => parseSegment(r.data)).filter((x): x is Segment => !!x);
  if (!segs.length) return null;
  const totals = cardioTotals(segs, du, fieldsOf(c));
  return { segs, totals, line: cardioLine(totals, c, du) };
}

/** A cardio exercise as a post or a workout's page shows it: the one line, every total, and each segment when there are several. */
export type CardioShown = {
  id: string; machine_id?: string | null; name: string; /** Its place in the workout. */ pos?: number; note?: string | null;
  /** `sum`: a total that adds up (time, distance); the others are averages. */ line: string; totals: { label: string; text: string; sum: boolean }[]; segs: string[]; time: number;
};
export function showCardio(base: Pick<CardioShown, 'id' | 'machine_id' | 'name' | 'pos' | 'note'>, c: CardioConfig, rows: { data?: string | null }[], du: Dist): CardioShown | null {
  const s = summarize(rows, c, du);
  if (!s) return null;
  return {
    ...base, line: s.line, time: s.totals.time ?? 0,
    totals: orderedTotals(s.totals, c).sort((a, b) => lead(a.def.key) - lead(b.def.key))
      .map(({ def, value }) => ({ label: def.sum ? def.label : `Avg ${def.label.toLowerCase()}`, text: fmtField(def, value, du), sum: def.sum })),
    segs: s.segs.length > 1 ? s.segs.map(g => segmentLine(segmentIn(g, du), c, du)) : [],
  };
}
