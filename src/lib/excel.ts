import type { SQLiteDatabase } from 'expo-sqlite';
import { exportRows, getProgramFull, listWeighins, type ExportRow } from '@/db/repo';
import {
  cardioConfig, cardioTotals, distFor, fieldsOf, parseSegment, planText, segmentIn, unitText, type CardioConfig, type Dist, type FieldDef, type Segment,
} from './cardio';
import { parseScheme, schemeSummary, slotsFor, type Scheme } from './training';
import { bodyIn, liftIn, type Unit } from './units';
import { buildXlsx, type Cell, type SheetData, type SheetRow } from './xlsx';

/**
 * The Excel export: one tab per program day with a block per week, then quick workouts and weigh-ins. Weeks not trained
 * yet show the program's exercises with blank cells, so the sheet also works on paper.
 */

/** `cardio`: a cardio exercise, with its fields and segments; it goes on the Cardio tab, and its day shows only the target. */
type Line = { name: string; scheme: Scheme; cue: string | null; note: string | null; sets: { weight: number | null; reps: number }[];
  cardio?: { cfg: CardioConfig; segs: Segment[] } };
type Workout = { id: string; dayId: string | null; week: number | null; name: string; at: number; lines: Line[] };

/** Rows (one per set) back into workouts, weights in `unit`. A set without reps was skipped, so it stays blank. */
function toWorkouts(rows: ExportRow[], unit: Unit) {
  const workouts = new Map<string, Workout>(), lines = new Map<string, Line>();
  for (const r of rows) {
    let w = workouts.get(r.session_id);
    if (!w) workouts.set(r.session_id, w = { id: r.session_id, dayId: r.day_id, week: r.week, name: r.session_name, at: r.finished_at, lines: [] });
    if (!r.se_id || r.exercise == null) continue;
    let l = lines.get(r.se_id);
    if (!l) {
      const cardio = r.muscle === 'cardio' ? { cfg: cardioConfig({ name: r.ex_name, cardio: r.cardio }), segs: [] } : undefined;
      lines.set(r.se_id, l = { name: r.exercise, scheme: parseScheme(r.scheme), cue: r.cue, note: r.note?.trim() || null, sets: [], cardio });
      w.lines.push(l);
    }
    const seg = l.cardio ? parseSegment(r.data) : null;
    if (seg) l.cardio!.segs.push(seg);
    else if (!l.cardio && r.set_index != null && (r.reps ?? 0) > 0) l.sets[r.set_index] = { weight: liftIn(r.weight, r.unit, unit), reps: r.reps! };
  }
  return [...workouts.values()];
}

const width = (lines: Line[]) => Math.max(1, ...lines.filter(l => !l.cardio).map(l => Math.max(l.sets.length, slotsFor(l.scheme).length)));
const setCells = (l: Line, n: number): Cell[] => Array.from({ length: n }, (_, i) => [l.sets[i]?.weight ?? null, l.sets[i]?.reps ?? null]).flat();
const setNames = (n: number, unit: Unit) => Array.from({ length: n }, (_, i) => [`Set ${i + 1} (${unit})`, 'Reps']).flat();
const setWidths = (n: number) => Array.from({ length: n }, () => [10, 7]).flat();

type Week = { label: string; at: number | null; lines: Line[] };
function daySheet(name: string, heading: string, weeks: Week[], unit: Unit): SheetData {
  const all = weeks.flatMap(w => w.lines), n = width(all);
  const topBack = n === 2 && all.every(l => l.scheme.type === 'topback');
  const rows: SheetRow[] = [{ look: 'title', cells: [heading] }, { cells: [] }];
  for (const w of weeks) {
    rows.push({ look: 'bold', cells: [w.label, w.at ? { date: w.at } : null] });
    rows.push({ look: 'head', cells: ['Exercise', 'Target', ...(topBack ? [`Top set (${unit})`, 'Reps', `Backdown (${unit})`, 'Reps'] : setNames(n, unit)), 'Cues', 'Notes'] });
    for (const l of w.lines)
      rows.push({ look: 'grid', cells: [l.name, l.cardio ? planText(l.scheme, l.cardio.cfg, distFor(unit)) : schemeSummary(l.scheme), ...setCells(l, n), l.cue,
        l.cardio?.segs.length ? [l.note, 'Cardio tab'].filter(Boolean).join(' · ') : l.note] });
    rows.push({ cells: [] });
  }
  return { name, widths: [30, 34, ...setWidths(n), 30, 34], rows };
}

/**
 * The workbook for one block of a program (or just the extra tabs, without one). Lifts in the lifting unit, weigh-ins in the
 * body-weight unit, converted from what each was typed in. Null when there is nothing to put in it.
 */
export async function exportExcel(db: SQLiteDatabase, programId: string | null, block: number, units: { lift: Unit; body: Unit }) {
  const unit = units.lift;
  const sheets: SheetData[] = [];
  const full = programId ? await getProgramFull(db, programId) : null;
  let done: Workout[] = [];

  if (full) {
    done = toWorkouts(await exportRows(db, { programId: full.program.id, block }), unit);
    const heading = (day: string) => `${full.program.name} · ${day} · Block ${block} · weights in ${unit}`;
    const asWeek = (w: Workout): Week => ({ label: w.week ? `Week ${w.week}` : w.name, at: w.at, lines: w.lines });
    const last = Math.max(full.program.weeks, ...done.map(w => w.week ?? 0));
    for (const { day, items } of full.days) {
      const mine = done.filter(w => w.dayId === day.id);
      if (!items.length && !mine.length) continue;
      const plan = items.map((i): Line => ({ name: i.ex.name, scheme: i.scheme, cue: i.ex.cue ?? i.pe.cue, note: null, sets: [] }));
      const weeks: Week[] = [];
      for (let n = 1; n <= last; n++) {
        const logged = mine.filter(w => w.week === n); // more than one if the day was repeated
        if (logged.length) weeks.push(...logged.map(asWeek));
        else if (n <= full.program.weeks) weeks.push({ label: `Week ${n}`, at: null, lines: plan });
      }
      sheets.push(daySheet(day.name, heading(day.name), weeks, unit));
    }
    // Workouts from days since removed from the program keep their own tabs.
    const live = new Set(full.days.map(d => d.day.id));
    const old = new Map<string, Workout[]>();
    for (const w of done) if (!w.dayId || !live.has(w.dayId)) old.set(w.dayId ?? w.name, [...(old.get(w.dayId ?? w.name) ?? []), w]);
    for (const ws of old.values()) sheets.push(daySheet(ws[0].name, heading(ws[0].name), ws.map(asWeek), unit));
  }

  const quickWorkouts = toWorkouts(await exportRows(db, 'quick'), unit);
  const quick = quickWorkouts.flatMap(w => w.lines.filter(l => l.sets.length).map(l => ({ at: w.at, l })));
  if (quick.length) {
    const n = width(quick.map(q => q.l));
    sheets.push({
      name: 'Quick workouts', widths: [13, 30, ...setWidths(n), 34],
      rows: [
        { look: 'title', cells: [`Quick workouts · weights in ${unit}`] }, { cells: [] }, { look: 'head', cells: ['Date', 'Exercise', ...setNames(n, unit), 'Notes'] },
        ...quick.map(({ at, l }): SheetRow => ({ look: 'grid', cells: [{ date: at }, l.name, ...setCells(l, n), l.note] })),
      ],
    });
  }

  const cardio = cardioSheet([...done, ...quickWorkouts], distFor(unit));
  if (cardio) sheets.push(cardio);

  const weighins = await listWeighins(db);
  if (weighins.length)
    sheets.push({
      name: 'Weigh-ins', widths: [13, 14],
      rows: [{ look: 'head', cells: ['Date', `Weight (${units.body})`] }, ...weighins.map((w): SheetRow => ({ look: 'grid', cells: [{ date: w.ts }, bodyIn(w.weight, w.unit, units.body)] }))],
    });

  if (!sheets.length) return null;
  const file = full ? `${full.program.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'program'}-block-${block}` : 'glubby-fitness';
  return { file, bytes: buildXlsx(sheets) };
}

/**
 * Cardio: one row per segment with a column per field (every field used, the exercise's own ones by name), and a total
 * row under an exercise with more than one segment. Times in minutes so they add up; pace and split as 8:05.
 */
function cardioSheet(workouts: Workout[], du: Dist): SheetData | null {
  const lines = workouts.flatMap(w => w.lines.filter(l => l.cardio?.segs.length).map(l => ({ w, l, c: l.cardio! })));
  if (!lines.length) return null;
  // Columns: built-in fields in their order, then each custom one by its name and unit (the same name on two exercises shares a column).
  const cols: { id: string; def: FieldDef }[] = [];
  const colOf = (def: FieldDef) => (def.custom ? `c:${def.label.toLowerCase()}|${def.unit}` : def.key);
  for (const { c } of lines) {
    const defs = new Map(fieldsOf(c.cfg).map(d => [d.key, d]));
    for (const s of c.segs) for (const k of Object.keys(s.v)) {
      const def = defs.get(k);
      if (def && !cols.some(x => x.id === colOf(def))) cols.push({ id: colOf(def), def });
    }
  }
  const order = (x: { def: FieldDef }) => (x.def.custom ? 1000 : fieldsOf({ on: [], custom: [] }).findIndex(d => d.key === x.def.key));
  cols.sort((a, b) => order(a) - order(b));
  const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
  const cell = (def: FieldDef, x: number | undefined): Cell => (x == null ? null
    : def.kind === 'time' && def.key === 'time' ? Math.round((x / 60) * 100) / 100 : def.kind === 'time' || def.kind === 'pace' ? clock(x) : Math.round(x * 100) / 100);
  const head = (def: FieldDef) => (def.key === 'time' ? 'Time (min)' : unitText(def, du) ? `${def.label} (${unitText(def, du)})` : def.label);
  const values = (c: { cfg: CardioConfig }, v: Record<string, number>) => {
    const defs = new Map(fieldsOf(c.cfg).map(d => [d.key, d]));
    const byCol = new Map(Object.entries(v).flatMap(([k, x]) => (defs.has(k) ? [[colOf(defs.get(k)!), x] as const] : [])));
    return cols.map(col => cell(col.def, byCol.get(col.id)));
  };
  const rows: SheetRow[] = [
    { look: 'title', cells: [`Cardio · distances in ${du}`] }, { cells: [] },
    { look: 'head', cells: ['Date', 'Workout', 'Exercise', 'Segment', ...cols.map(c => head(c.def)), 'Notes'] },
  ];
  for (const { w, l, c } of lines) {
    c.segs.forEach((s, i) => rows.push({ look: 'grid', cells: [{ date: w.at }, w.name, l.name, i + 1, ...values(c, segmentIn(s, du)), i ? null : l.note] }));
    if (c.segs.length > 1) rows.push({ look: 'bold', cells: [null, null, l.name, 'Total', ...values(c, cardioTotals(c.segs, du, fieldsOf(c.cfg))), null] });
  }
  return { name: 'Cardio', widths: [13, 22, 26, 9, ...cols.map(() => 13), 34], rows };
}
