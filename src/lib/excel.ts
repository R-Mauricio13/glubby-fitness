import type { SQLiteDatabase } from 'expo-sqlite';
import { exportRows, getProgramFull, listWeighins, type ExportRow } from '@/db/repo';
import { parseScheme, schemeSummary, slotsFor, type Scheme } from './training';
import { bodyIn, liftIn, type Unit } from './units';
import { buildXlsx, type Cell, type SheetData, type SheetRow } from './xlsx';

/**
 * The Excel export: one tab per program day with a block per week, then quick workouts and weigh-ins. Weeks not trained
 * yet show the program's exercises with blank cells, so the sheet also works on paper.
 */

type Line = { name: string; scheme: Scheme; cue: string | null; note: string | null; sets: { weight: number | null; reps: number }[] };
type Workout = { id: string; dayId: string | null; week: number | null; name: string; at: number; lines: Line[] };

/** Rows (one per set) back into workouts, weights in `unit`. A set without reps was skipped, so it stays blank. */
function toWorkouts(rows: ExportRow[], unit: Unit) {
  const workouts = new Map<string, Workout>(), lines = new Map<string, Line>();
  for (const r of rows) {
    let w = workouts.get(r.session_id);
    if (!w) workouts.set(r.session_id, w = { id: r.session_id, dayId: r.day_id, week: r.week, name: r.session_name, at: r.finished_at, lines: [] });
    if (!r.se_id || r.exercise == null) continue;
    let l = lines.get(r.se_id);
    if (!l) { lines.set(r.se_id, l = { name: r.exercise, scheme: parseScheme(r.scheme), cue: r.cue, note: r.note?.trim() || null, sets: [] }); w.lines.push(l); }
    if (r.set_index != null && (r.reps ?? 0) > 0) l.sets[r.set_index] = { weight: liftIn(r.weight, r.unit, unit), reps: r.reps! };
  }
  return [...workouts.values()];
}

const width = (lines: Line[]) => Math.max(1, ...lines.map(l => Math.max(l.sets.length, slotsFor(l.scheme).length)));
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
    for (const l of w.lines) rows.push({ look: 'grid', cells: [l.name, schemeSummary(l.scheme), ...setCells(l, n), l.cue, l.note] });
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

  if (full) {
    const done = toWorkouts(await exportRows(db, { programId: full.program.id, block }), unit);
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

  const quick = toWorkouts(await exportRows(db, 'quick'), unit).flatMap(w => w.lines.filter(l => l.sets.length).map(l => ({ at: w.at, l })));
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
