import type { SQLiteDatabase } from 'expo-sqlite';
import { EQUIPMENT, MUSCLES } from '@/data/exercises';
import { barFor, cleanScheme, parseScheme, slotsFor, warmupsOf, type PlateSetup, type Scheme, type Warmup } from '@/lib/training';
import { convert, kgSql, liftIn, unitOr, type Unit } from '@/lib/units';
import { e1rm, uid } from '@/lib/util';

type DB = SQLiteDatabase;
const now = () => Date.now();

/* ---------- types ---------- */
export type Exercise = {
  id: string; name: string; muscle: string; equipment: string; is_custom: number; uses_plates: number;
  cue: string | null; note: string | null; plate_setup: string | null; rest_seconds: number | null;
  /** Its own lifting unit; NULL or '' = the lifting setting. See `exerciseUnit`. */ unit: string | null;
  /** A cardio exercise's fields (`CardioConfig` in lib/cardio.ts); NULL = its defaults. */ cardio?: string | null;
};
export type Program = {
  id: string; name: string; schedule: 'rotation' | 'weekdays'; weeks: number; block: number; active: number; notes: string | null;
  /** On a copy: whose it was, "@username". */ source: string | null;
};
/** `source`: on a saved workout copied from someone, whose it was ("@username"). */
export type Day = { id: string; program_id: string; name: string; position: number; weekday: number | null; source?: string | null };
/** `swaps`: JSON list of exercise ids, the slot's hand-picked swap options; NULL = never set (see `fillRJSwaps`). */
export type ProgramExercise = { id: string; day_id: string; exercise_id: string; position: number; scheme: string; cue: string | null; swaps: string | null };
export type Session = {
  id: string; program_id: string | null; day_id: string | null; block: number | null; week: number | null;
  name: string; started_at: number; finished_at: number | null; caption: string | null; share: number; deleted?: number;
};
/** `note`: the note for this exercise in this workout only ("last rep to failure"); the lasting one is `Exercise.note`. */
export type SessionExercise = {
  id: string; session_id: string; exercise_id: string; position: number; scheme: string; program_exercise_id: string | null; note: string | null;
  /** The machine used today; null = none (and every workout from before machines). */ machine_id: string | null;
};
/**
 * One of the machines of an exercise ("Leg press" → "Cybex"). Its own lasting note and plate setup; the exercise's stay
 * the ones without a machine. `unit`: reserved for a unit per machine, not used yet.
 */
export type Machine = { id: string; exercise_id: string; name: string; note: string | null; plate_setup: string | null; unit: string | null; position: number; deleted?: number };
/** `unit`: what the weight was typed in. `data`: a cardio segment's numbers (`Segment` in lib/cardio.ts), weight and reps then empty. */
export type SetRow = { id: string; session_exercise_id: string; set_index: number; kind: string; weight: number | null; reps: number | null; unit: Unit; data?: string | null };
export type Weighin = { id: string; ts: number; weight: number; unit: Unit };

/* ---------- settings ---------- */
export async function getSetting<T>(db: DB, key: string, fallback: T): Promise<T> {
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  if (!r) return fallback;
  try { return JSON.parse(r.value) as T; } catch { return fallback; }
}
export const setSetting = (db: DB, key: string, value: unknown) =>
  db.runAsync(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    key, JSON.stringify(value), now());

/* ---------- exercises ---------- */
export const listExercises = (db: DB) =>
  db.getAllAsync<Exercise>('SELECT * FROM exercises WHERE deleted = 0 ORDER BY name COLLATE NOCASE');
export const getExercise = (db: DB, id: string) => db.getFirstAsync<Exercise>('SELECT * FROM exercises WHERE id = ?', id);
export async function findExerciseByName(db: DB, name: string) {
  return db.getFirstAsync<Exercise>('SELECT * FROM exercises WHERE deleted = 0 AND name = ? COLLATE NOCASE', name.trim());
}
export async function createCustomExercise(db: DB, name: string, muscle: string, equipment: string, usesPlates: boolean) {
  const id = uid();
  await db.runAsync(
    'INSERT INTO exercises (id,name,muscle,equipment,is_custom,uses_plates,updated_at) VALUES (?,?,?,?,1,?,?)',
    id, name.trim(), muscle, equipment, usesPlates ? 1 : 0, now(),
  );
  return id;
}
export async function updateExercise(db: DB, id: string, patch: Partial<Pick<Exercise, 'cue' | 'note' | 'uses_plates' | 'plate_setup' | 'rest_seconds' | 'unit' | 'cardio'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  await db.runAsync(
    `UPDATE exercises SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...keys.map(k => (patch[k] ?? null) as string | number | null), now(), id,
  );
}
/** An exercise's bar or sled and plates, in `unit`. One saved in the other unit keeps its bar (converted) but not its plates. */
export const plateSetupOf = (ex: Pick<Exercise, 'plate_setup' | 'equipment'>, unit: Unit): PlateSetup => {
  try {
    const v = JSON.parse(ex.plate_setup ?? '');
    if (v && typeof v.base === 'number') {
      const from = unitOr(v.unit, unit);
      if (from === unit) return { ...v, unit };
      return { base: v.base === barFor(from) ? barFor(unit) : liftIn(v.base, from, unit), both: v.both !== false, unit };
    }
  } catch {}
  return { base: ex.equipment === 'barbell' || ex.equipment === 'smith' ? barFor(unit) : 0, both: true, unit };
};

/* ---------- machines ---------- */
export const listMachines = (db: DB, exerciseId: string) =>
  db.getAllAsync<Machine>('SELECT * FROM machines WHERE exercise_id = ? AND deleted = 0 ORDER BY position, name COLLATE NOCASE', exerciseId);
/** A new machine for an exercise, or the one it already has with that name. Null for an empty name. */
export async function addMachine(db: DB, exerciseId: string, name: string) {
  const clean = name.trim().slice(0, 60);
  if (!clean) return null;
  const same = await db.getFirstAsync<{ id: string }>('SELECT id FROM machines WHERE exercise_id = ? AND deleted = 0 AND name = ? COLLATE NOCASE', exerciseId, clean);
  if (same) return same.id;
  const id = uid();
  await db.runAsync(
    `INSERT INTO machines (id,exercise_id,name,position,updated_at)
     VALUES (?,?,?,(SELECT COALESCE(MAX(position), -1) + 1 FROM machines WHERE exercise_id = ? AND deleted = 0),?)`, id, exerciseId, clean, exerciseId, now());
  return id;
}
export async function updateMachine(db: DB, id: string, patch: Partial<Pick<Machine, 'name' | 'note' | 'plate_setup'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  await db.runAsync(
    `UPDATE machines SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...keys.map(k => (patch[k] ?? null) as string | null), now(), id,
  );
}
/** Past workouts keep it (in Progress under its name); a workout still open goes back to no machine. */
export async function deleteMachine(db: DB, id: string) {
  const t = now();
  await db.runAsync('UPDATE machines SET deleted = 1, updated_at = ? WHERE id = ?', t, id);
  await db.runAsync(
    `UPDATE session_exercises SET machine_id = NULL, updated_at = ? WHERE machine_id = ? AND deleted = 0
       AND session_id IN (SELECT id FROM sessions WHERE finished_at IS NULL)`, t, id);
}
export const setSessionMachine = (db: DB, seId: string, machineId: string | null) =>
  db.runAsync('UPDATE session_exercises SET machine_id = ?, updated_at = ? WHERE id = ?', machineId, now(), seId);
/**
 * The machine to start with: the one used the last time in this program slot, else the last time this exercise was done
 * anywhere. Null when that was none, or the machine was deleted since.
 */
async function defaultMachine(db: DB, exerciseId: string, peId: string | null) {
  const r = await db.getFirstAsync<{ machine_id: string | null }>(
    `SELECT CASE WHEN m.deleted = 0 THEN se.machine_id END AS machine_id
     FROM session_exercises se JOIN sessions s ON s.id = se.session_id LEFT JOIN machines m ON m.id = se.machine_id
     WHERE se.exercise_id = ? AND se.deleted = 0 AND s.deleted = 0 AND s.finished_at IS NOT NULL
     ORDER BY CASE WHEN se.program_exercise_id = ? THEN 0 ELSE 1 END, s.finished_at DESC LIMIT 1`, exerciseId, peId);
  return r?.machine_id ?? null;
}
/** The lasting note and plate setup in use: the machine's, or the exercise's without one. */
export const setupOf = (ex: Exercise, machine: Machine | null) =>
  machine ? { note: machine.note, plate_setup: machine.plate_setup, equipment: ex.equipment } : { note: ex.note, plate_setup: ex.plate_setup, equipment: ex.equipment };

/* ---------- programs ---------- */
export const listPrograms = (db: DB) =>
  db.getAllAsync<Program>('SELECT * FROM programs WHERE deleted = 0 ORDER BY active DESC, updated_at DESC');
export const getActiveProgram = (db: DB) =>
  db.getFirstAsync<Program>('SELECT * FROM programs WHERE deleted = 0 AND active = 1');

export async function createProgram(db: DB, name: string, schedule: Program['schedule'] = 'rotation', weeks = 4) {
  const id = uid();
  const hasActive = await getActiveProgram(db);
  await db.runAsync(
    'INSERT INTO programs (id,name,schedule,weeks,block,active,updated_at) VALUES (?,?,?,?,1,?,?)',
    id, name.trim() || 'My program', schedule, weeks, hasActive ? 0 : 1, now(),
  );
  return id;
}
export async function updateProgram(db: DB, id: string, patch: Partial<Pick<Program, 'name' | 'schedule' | 'weeks' | 'block' | 'notes'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (!keys.length) return;
  await db.runAsync(
    `UPDATE programs SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...keys.map(k => (patch[k] ?? null) as string | number | null), now(), id,
  );
}
export async function setActiveProgram(db: DB, id: string) {
  const t = now();
  await db.runAsync('UPDATE programs SET active = 0, updated_at = ? WHERE active = 1', t);
  await db.runAsync('UPDATE programs SET active = 1, updated_at = ? WHERE id = ?', t, id);
}
export const deleteProgram = (db: DB, id: string) =>
  db.runAsync('UPDATE programs SET deleted = 1, active = 0, updated_at = ? WHERE id = ?', now(), id);

export async function addDay(db: DB, programId: string, name: string) {
  const r = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM program_days WHERE program_id = ? AND deleted = 0', programId);
  const id = uid();
  await db.runAsync('INSERT INTO program_days (id,program_id,name,position,updated_at) VALUES (?,?,?,?,?)', id, programId, name, r?.n ?? 0, now());
  return id;
}
export async function updateDay(db: DB, id: string, patch: Partial<Pick<Day, 'name' | 'weekday'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  await db.runAsync(
    `UPDATE program_days SET ${keys.map(k => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...keys.map(k => (patch[k] ?? null) as string | number | null), now(), id,
  );
}
export const deleteDay = (db: DB, id: string) => db.runAsync('UPDATE program_days SET deleted = 1, updated_at = ? WHERE id = ?', now(), id);

export async function addProgramExercise(db: DB, dayId: string, exerciseId: string, scheme: Scheme) {
  const r = await db.getFirstAsync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM program_exercises WHERE day_id = ? AND deleted = 0', dayId);
  const id = uid();
  await db.runAsync(
    'INSERT INTO program_exercises (id,day_id,exercise_id,position,scheme,updated_at) VALUES (?,?,?,?,?,?)',
    id, dayId, exerciseId, r?.n ?? 0, JSON.stringify(scheme), now(),
  );
  return id;
}
/* ---------- swap lists ---------- */
export const parseSwaps = (s: string | null): string[] => {
  try { const v = JSON.parse(s ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; }
};
export const getProgramExercise = (db: DB, id: string) =>
  db.getFirstAsync<ProgramExercise>('SELECT * FROM program_exercises WHERE id = ? AND deleted = 0', id);
export const setSwaps = (db: DB, peId: string, ids: string[]) =>
  db.runAsync('UPDATE program_exercises SET swaps = ?, updated_at = ? WHERE id = ?', JSON.stringify([...new Set(ids)]), now(), peId);
export async function addSwap(db: DB, peId: string, exerciseId: string) {
  const pe = await getProgramExercise(db, peId);
  if (pe && !parseSwaps(pe.swaps).includes(exerciseId)) await setSwaps(db, peId, [...parseSwaps(pe.swaps), exerciseId]);
}

export type SwapOption = Exercise & { last_w: number | null; last_r: number | null; last_u: Unit; times: number };
/**
 * A slot's swap list as it shows: `first` (today's exercise) on top, then the slot's own exercise, then its picks. Each
 * with the best set of the last workout it was in. Deleted exercises drop out.
 */
export async function swapOptions(db: DB, peId: string, first?: string): Promise<{ pe: ProgramExercise; list: SwapOption[] } | null> {
  const pe = await getProgramExercise(db, peId);
  if (!pe) return null;
  const ids = [...new Set([...(first ? [first] : []), pe.exercise_id, ...parseSwaps(pe.swaps)])];
  // One query for the whole list: it opens while you're mid-workout, so it has to be quick.
  const rows = await db.getAllAsync<Exercise & { last: string | null; times: number }>(
    `WITH ids AS (SELECT value AS id, key AS ord FROM json_each(?)),
     done AS (SELECT se.id AS seid, se.exercise_id, s.id AS sid, s.finished_at FROM session_exercises se JOIN sessions s ON s.id = se.session_id
       WHERE se.deleted = 0 AND s.deleted = 0 AND s.finished_at IS NOT NULL AND se.exercise_id IN (SELECT id FROM ids))
     SELECT e.*,
       (SELECT json_array(ss.weight, ss.reps, ss.unit) FROM session_sets ss JOIN done d ON d.seid = ss.session_exercise_id
          WHERE d.exercise_id = e.id AND ss.deleted = 0 AND ss.reps > 0
          ORDER BY d.finished_at DESC, COALESCE(${kgSql('ss')}, 0) DESC, ss.reps DESC LIMIT 1) AS last,
       (SELECT COUNT(DISTINCT d.sid) FROM done d WHERE d.exercise_id = e.id) AS times
     FROM ids JOIN exercises e ON e.id = ids.id AND e.deleted = 0 ORDER BY ids.ord`, JSON.stringify(ids));
  const list = rows.map(({ last, ...r }) => {
    const [w, reps, u] = last ? (JSON.parse(last) as [number | null, number, string | null]) : [null, null, null];
    return { ...r, last_w: w, last_r: reps, last_u: unitOr(u, 'lb') };
  });
  return { pe, list };
}

export const updateProgramExercise = (db: DB, id: string, scheme: Scheme) =>
  db.runAsync('UPDATE program_exercises SET scheme = ?, updated_at = ? WHERE id = ?', JSON.stringify(scheme), now(), id);
/** A warm-up added in a workout and kept: it goes on the end of the program slot's warm-ups. */
export async function addProgramWarmup(db: DB, peId: string, w: Warmup) {
  const pe = await db.getFirstAsync<{ scheme: string }>('SELECT scheme FROM program_exercises WHERE id = ? AND deleted = 0', peId);
  if (!pe) return;
  const s = parseScheme(pe.scheme);
  await updateProgramExercise(db, peId, { ...s, warmups: [...warmupsOf(s), w] });
}
export const removeProgramExercise = (db: DB, id: string) =>
  db.runAsync('UPDATE program_exercises SET deleted = 1, updated_at = ? WHERE id = ?', now(), id);
export async function moveProgramExercise(db: DB, dayId: string, id: string, dir: -1 | 1) {
  const rows = await db.getAllAsync<ProgramExercise>('SELECT * FROM program_exercises WHERE day_id = ? AND deleted = 0 ORDER BY position', dayId);
  const i = rows.findIndex(r => r.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const t = now();
  await db.runAsync('UPDATE program_exercises SET position = ?, updated_at = ? WHERE id = ?', j, t, rows[i].id);
  await db.runAsync('UPDATE program_exercises SET position = ?, updated_at = ? WHERE id = ?', i, t, rows[j].id);
  for (let k = 0; k < rows.length; k++) if (k !== i && k !== j && rows[k].position !== k)
    await db.runAsync('UPDATE program_exercises SET position = ?, updated_at = ? WHERE id = ?', k, t, rows[k].id);
}

export type FullProgram = {
  program: Program;
  days: { day: Day; items: { pe: ProgramExercise; ex: Exercise; scheme: Scheme }[] }[];
};
export async function getProgramFull(db: DB, id: string): Promise<FullProgram | null> {
  const program = await db.getFirstAsync<Program>('SELECT * FROM programs WHERE id = ? AND deleted = 0', id);
  if (!program) return null;
  const days = await db.getAllAsync<Day>('SELECT * FROM program_days WHERE program_id = ? AND deleted = 0 ORDER BY position', id);
  const out: FullProgram['days'] = [];
  for (const day of days) out.push({ day, items: await dayItems(db, day.id) });
  return { program, days: out };
}
async function dayItems(db: DB, dayId: string) {
  const rows = await db.getAllAsync<ProgramExercise & { x_id: string }>(
    'SELECT pe.*, e.id AS x_id FROM program_exercises pe JOIN exercises e ON e.id = pe.exercise_id WHERE pe.day_id = ? AND pe.deleted = 0 ORDER BY pe.position', dayId);
  const items: FullProgram['days'][number]['items'] = [];
  for (const pe of rows) {
    const ex = await getExercise(db, pe.exercise_id);
    if (ex) items.push({ pe, ex, scheme: parseScheme(pe.scheme) });
  }
  return items;
}

/* ---------- saved workouts ---------- */
/**
 * The program id saved workouts sit under: single days on Train, started any time. There is no programs row with this id,
 * so older apps (which read days through their program) never list them, and copying or sharing programs never sees them.
 */
export const SAVED = 'saved';
/** `names`: the first few exercises; `last`: when it was last finished. */
export type SavedWorkout = Day & { exercises: number; names: string | null; last: number | null };
export const listSavedWorkouts = (db: DB) =>
  db.getAllAsync<SavedWorkout>(
    `SELECT d.*,
       (SELECT COUNT(*) FROM program_exercises pe JOIN exercises e ON e.id = pe.exercise_id WHERE pe.day_id = d.id AND pe.deleted = 0) AS exercises,
       (SELECT group_concat(name, ' · ') FROM (SELECT e.name FROM program_exercises pe JOIN exercises e ON e.id = pe.exercise_id
          WHERE pe.day_id = d.id AND pe.deleted = 0 ORDER BY pe.position LIMIT 4)) AS names,
       (SELECT MAX(s.finished_at) FROM sessions s WHERE s.day_id = d.id AND s.program_id IS NULL AND s.deleted = 0) AS last
     FROM program_days d WHERE d.program_id = '${SAVED}' AND d.deleted = 0 ORDER BY d.position, d.id`);
export async function getSavedWorkout(db: DB, id: string) {
  const day = await db.getFirstAsync<Day>(`SELECT * FROM program_days WHERE id = ? AND program_id = '${SAVED}' AND deleted = 0`, id);
  if (!day) return null;
  const last = await db.getFirstAsync<{ at: number | null }>(
    'SELECT MAX(finished_at) AS at FROM sessions WHERE day_id = ? AND program_id IS NULL AND deleted = 0', id);
  return { day, items: await dayItems(db, day.id), last: last?.at ?? null };
}
const nextDayPosition = `(SELECT COALESCE(MAX(position), -1) + 1 FROM program_days WHERE program_id = ?1 AND deleted = 0)`;
/** An empty saved workout, last on the list. */
export async function createSavedWorkout(db: DB, name: string) {
  const id = uid();
  await db.runAsync(`INSERT INTO program_days (id,program_id,name,position,updated_at) VALUES (?2,?1,?3,${nextDayPosition},?4)`,
    SAVED, id, name.trim().slice(0, 80) || 'Workout', now());
  return id;
}
/**
 * A copy of a day as a new day at the end of `programId`: a program day saved as a workout (`SAVED`), or a saved workout
 * added to a program. Same exercises, sets, cues and swap lists. The day goes in last, so an interrupted copy never shows.
 */
export async function copyDay(db: DB, dayId: string, programId: string) {
  const from = await db.getFirstAsync<Day>('SELECT * FROM program_days WHERE id = ? AND deleted = 0', dayId);
  if (!from) return null;
  const id = uid(), t = now();
  const items = (await db.getAllAsync<ProgramExercise>('SELECT * FROM program_exercises WHERE day_id = ? AND deleted = 0 ORDER BY position', dayId))
    .map((pe, i) => ({ id: uid(), exercise_id: pe.exercise_id, position: i, scheme: pe.scheme, cue: pe.cue, swaps: pe.swaps }));
  await db.runAsync(
    `INSERT INTO program_exercises (id,day_id,exercise_id,position,scheme,cue,swaps,updated_at)
     SELECT value->>'id', ?, value->>'exercise_id', value->>'position', value->>'scheme', value->>'cue', value->>'swaps', ? FROM json_each(?)`, id, t, JSON.stringify(items));
  // A weekday belongs to its program; where a copied day came from stays with a saved workout.
  await db.runAsync(`INSERT INTO program_days (id,program_id,name,position,source,updated_at) VALUES (?2,?1,?3,${nextDayPosition},?4,?5)`,
    programId, id, from.name, programId === SAVED ? from.source ?? null : null, t);
  return id;
}

/* ---------- copying a program ---------- */
/** An exercise in someone else's program. Built-in ones nobody edited come with only their id. */
export type SharedExercise = { id: string; name: string | null; muscle?: string | null; equipment?: string | null; uses_plates?: number | null };
/** A program as others see it (server: `program_doc`). `cue` and `swaps` are missing until its owner agreed to show them. */
export type SharedProgram = {
  id: string; name: string; current: boolean; schedule: string; weeks: number;
  days: { name: string; weekday: number | null; exercises: (SharedExercise & { scheme: string; cue?: string | null; swaps?: SharedExercise[] })[] }[];
};
export class UnknownExercise extends Error {}

type NewItem = { exercise_id: string; scheme: string; cue: string | null; swaps: string | null };
type NewProgram = { name: string; schedule: string; weeks: number; active: boolean; notes: string | null; source: string | null; days: { name: string; weekday: number | null; items: NewItem[] }[] };

/** Save a whole new program. The program itself goes last, so one that got interrupted never shows up half finished. */
async function insertProgram(db: DB, p: NewProgram) {
  const id = uid(), t = now();
  const days = p.days.map((d, i) => ({ ...d, id: uid(), position: i }));
  const items = days.flatMap(d => d.items.map((x, i) => ({ ...x, id: uid(), day_id: d.id, position: i })));
  await db.runAsync(
    `INSERT INTO program_exercises (id,day_id,exercise_id,position,scheme,cue,swaps,updated_at)
     SELECT value->>'id', value->>'day_id', value->>'exercise_id', value->>'position', value->>'scheme', value->>'cue', value->>'swaps', ? FROM json_each(?)`, t, JSON.stringify(items));
  await db.runAsync(
    `INSERT INTO program_days (id,program_id,name,position,weekday,updated_at)
     SELECT value->>'id', ?, value->>'name', value->>'position', value->>'weekday', ? FROM json_each(?)`, id, t, JSON.stringify(days.map(({ items: _, ...d }) => d)));
  await db.runAsync('INSERT INTO programs (id,name,schedule,weeks,block,active,notes,source,updated_at) VALUES (?,?,?,?,1,?,?,?,?)',
    id, p.name, p.schedule, p.weeks, p.active ? 1 : 0, p.notes, p.source, t);
  return id;
}

/** A second copy of one of your own programs, starting at block 1. */
export async function duplicateProgram(db: DB, id: string) {
  const full = await getProgramFull(db, id);
  if (!full) return null;
  const { program: p, days } = full;
  return insertProgram(db, {
    name: `${p.name} copy`, schedule: p.schedule, weeks: p.weeks, active: false, notes: p.notes, source: p.source,
    days: days.map(({ day, items }) => ({ name: day.name, weekday: day.weekday, items: items.map(({ pe }) => ({ exercise_id: pe.exercise_id, scheme: pe.scheme, cue: pe.cue, swaps: pe.swaps })) })),
  });
}

/**
 * Copy someone's program to this phone. Their exercises become yours: the same built-in one, else yours with that name,
 * else a new custom exercise. It's only made active when you have no active program. Everything in `p` was written on
 * someone else's phone, so it's kept within sensible limits. Throws UnknownExercise, having saved nothing, when it uses a
 * built-in exercise from a newer version of the app.
 */
export async function copyProgram(db: DB, p: SharedProgram, from: string) {
  const mine = await listExercises(db);
  const ids = new Set(mine.map(e => e.id)), byName = new Map(mine.map(e => [e.name.trim().toLowerCase(), e.id]));
  const created: SharedExercise[] = [];
  const idOf = (x: SharedExercise) => {
    if (ids.has(x.id)) return x.id;
    const name = x.name?.trim().slice(0, 80);
    if (!name) throw new UnknownExercise();
    const key = name.toLowerCase();
    let id = byName.get(key);
    if (!id) {
      byName.set(key, id = uid());
      created.push({
        id, name, uses_plates: x.uses_plates ? 1 : 0,
        muscle: (MUSCLES as string[]).includes(x.muscle ?? '') ? x.muscle : 'chest', equipment: (EQUIPMENT as string[]).includes(x.equipment ?? '') ? x.equipment : 'machine',
      });
    }
    return id;
  };
  const days = p.days.slice(0, 31).map(d => ({
    name: d.name.trim().slice(0, 80) || 'Day', weekday: d.weekday != null && d.weekday >= 0 && d.weekday <= 6 ? d.weekday : null,
    items: d.exercises.slice(0, 60).map(x => {
      const exercise_id = idOf(x);
      const swaps = [...new Set((x.swaps ?? []).slice(0, 60).filter(s => ids.has(s.id) || s.name?.trim()).map(idOf))].filter(s => s !== exercise_id);
      return { exercise_id, scheme: JSON.stringify(cleanScheme(x.scheme)), cue: x.cue?.trim().slice(0, 300) || null, swaps: swaps.length ? JSON.stringify(swaps) : null };
    }),
  }));
  if (created.length)
    await db.runAsync(
      `INSERT INTO exercises (id,name,muscle,equipment,is_custom,uses_plates,updated_at)
       SELECT value->>'id', value->>'name', value->>'muscle', value->>'equipment', 1, value->>'uses_plates', ? FROM json_each(?)`, now(), JSON.stringify(created));
  return insertProgram(db, {
    name: p.name.trim().slice(0, 80) || 'Program', schedule: p.schedule === 'weekdays' ? 'weekdays' : 'rotation', weeks: Math.min(52, Math.max(1, Math.round(p.weeks) || 4)),
    active: !(await getActiveProgram(db)), notes: null, source: `@${from}`, days,
  });
}

/** Where a program stands: the current week of its block and which days are done in it. */
export async function programProgress(db: DB, p: Program) {
  const days = await db.getAllAsync<Day>('SELECT * FROM program_days WHERE program_id = ? AND deleted = 0 ORDER BY position', p.id);
  const done = await db.getAllAsync<{ day_id: string; week: number; finished_at: number; id: string }>(
    'SELECT id, day_id, week, finished_at FROM sessions WHERE program_id = ? AND block = ? AND finished_at IS NOT NULL AND deleted = 0 ORDER BY finished_at DESC', p.id, p.block);
  const doneIn = (w: number) => new Set(done.filter(s => s.week === w).map(s => s.day_id));
  let week = p.weeks + 1;
  for (let w = 1; w <= p.weeks; w++) if (days.some(d => !doneIn(w).has(d.id))) { week = w; break; }
  const blockDone = days.length > 0 && week > p.weeks;
  const w = Math.min(week, p.weeks);
  let next: Day | null = null;
  if (!blockDone) {
    if (p.schedule === 'weekdays') {
      const today = new Date().getDay();
      next = days.find(d => d.weekday === today && !doneIn(w).has(d.id)) ?? days.find(d => !doneIn(w).has(d.id)) ?? null;
    } else next = days.find(d => !doneIn(w).has(d.id)) ?? null;
  }
  return { days, week: w, blockDone, next, doneIn, sessions: done };
}

/* ---------- sessions ---------- */
export const getOpenSession = (db: DB) =>
  db.getFirstAsync<Session>('SELECT * FROM sessions WHERE finished_at IS NULL AND deleted = 0 ORDER BY started_at DESC');

/** SQL: a logged set (with reps) or cardio segment (with numbers). `a` is the session_sets alias. */
const doneSql = (a: string) => `(${a}.reps > 0 OR ${a}.data IS NOT NULL)`;
/** Sets with reps, and cardio segments, in a workout. */
export const loggedSets = async (db: DB, id: string) => (await db.getFirstAsync<{ n: number }>(
  `SELECT COUNT(*) AS n FROM session_sets ss JOIN session_exercises se ON se.id = ss.session_exercise_id
   WHERE se.session_id = ? AND se.deleted = 0 AND ss.deleted = 0 AND ${doneSql('ss')}`, id))?.n ?? 0;
/** Put away a workout that was left open: saved as of its last set and not posted, or removed when nothing was logged. */
export async function closeSession(db: DB, id: string) {
  if (!(await loggedSets(db, id))) { await deleteSession(db, id); return; }
  await db.runAsync(
    `UPDATE sessions SET share = 0, updated_at = ?, finished_at = (SELECT MAX(ss.updated_at) FROM session_sets ss
       JOIN session_exercises se ON se.id = ss.session_exercise_id WHERE se.session_id = sessions.id AND ss.deleted = 0 AND ${doneSql('ss')}) WHERE id = ?`, now(), id);
}

export const startProgramSession = (db: DB, program: Program, day: Day, week: number) => startFromDay(db, day, program, week);
/** A saved workout: its own workout under its name, with no program, so it never moves a program's next day. */
export const startSavedSession = (db: DB, day: Day) => startFromDay(db, day, null, null);
async function startFromDay(db: DB, day: Day, program: Program | null, week: number | null) {
  const id = uid(), t = now();
  const pes = await db.getAllAsync<ProgramExercise>('SELECT * FROM program_exercises WHERE day_id = ? AND deleted = 0 ORDER BY position', day.id);
  const machines = await Promise.all(pes.map(pe => defaultMachine(db, pe.exercise_id, pe.id)));
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO sessions (id,program_id,day_id,block,week,name,started_at,share,updated_at) VALUES (?,?,?,?,?,?,?,1,?)',
      id, program?.id ?? null, day.id, program?.block ?? null, week, day.name, t, t,
    );
    for (const [i, pe] of pes.entries())
      await db.runAsync(
        'INSERT INTO session_exercises (id,session_id,exercise_id,position,scheme,program_exercise_id,machine_id,updated_at) VALUES (?,?,?,?,?,?,?,?)',
        uid(), id, pe.exercise_id, i, pe.scheme, pe.id, machines[i], t,
      );
  });
  return id;
}
export async function startQuickSession(db: DB) {
  const id = uid(), t = now();
  await db.runAsync('INSERT INTO sessions (id,name,started_at,share,updated_at) VALUES (?,?,?,1,?)', id, 'Quick workout', t, t);
  return id;
}
export async function addSessionExercise(db: DB, sessionId: string, exerciseId: string, scheme: Scheme) {
  const r = await db.getFirstAsync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM session_exercises WHERE session_id = ? AND deleted = 0', sessionId);
  const id = uid();
  await db.runAsync(
    'INSERT INTO session_exercises (id,session_id,exercise_id,position,scheme,machine_id,updated_at) VALUES (?,?,?,?,?,?,?)',
    id, sessionId, exerciseId, r?.n ?? 0, JSON.stringify(scheme), await defaultMachine(db, exerciseId, null), now(),
  );
  return id;
}
/**
 * Swap today's exercise; with `permanent`, the program's slot changes too, and the old exercise stays on its swap list.
 * `addToList` puts the new one on the list. Logged sets and the note for today are cleared.
 */
export async function swapSessionExercise(db: DB, se: SessionExercise, exerciseId: string, permanent: boolean, addToList = false) {
  const machine = await defaultMachine(db, exerciseId, se.program_exercise_id);
  const t = now();
  await db.runAsync('UPDATE session_exercises SET exercise_id = ?, machine_id = ?, note = NULL, updated_at = ? WHERE id = ?', exerciseId, machine, t, se.id);
  await db.runAsync('UPDATE session_sets SET deleted = 1, updated_at = ? WHERE session_exercise_id = ?', t, se.id);
  const pe = se.program_exercise_id ? await getProgramExercise(db, se.program_exercise_id) : null;
  if (!pe) return;
  const swaps = parseSwaps(pe.swaps);
  // The slot's cue was written for the old exercise, so a permanent swap clears it.
  if (permanent)
    await db.runAsync('UPDATE program_exercises SET exercise_id = ?, cue = NULL, swaps = ?, updated_at = ? WHERE id = ?',
      exerciseId, JSON.stringify([...new Set([...swaps, pe.exercise_id])].filter(x => x !== exerciseId)), t, pe.id);
  else if (addToList && exerciseId !== pe.exercise_id && !swaps.includes(exerciseId)) await setSwaps(db, pe.id, [...swaps, exerciseId]);
}
/** The note for this exercise in this workout. */
export const setSessionNote = (db: DB, seId: string, note: string) =>
  db.runAsync('UPDATE session_exercises SET note = ?, updated_at = ? WHERE id = ?', note.trim() ? note : null, now(), seId);
/** Change today's layout only (e.g. a set added mid-workout); the program is untouched. */
export const updateSessionScheme = (db: DB, seId: string, scheme: Scheme) =>
  db.runAsync('UPDATE session_exercises SET scheme = ?, updated_at = ? WHERE id = ?', JSON.stringify(scheme), now(), seId);
export const deleteSet = (db: DB, seId: string, index: number) =>
  db.runAsync('UPDATE session_sets SET deleted = 1, updated_at = ? WHERE id = ?', now(), `${seId}:${index}`);
export const removeSessionExercise = (db: DB, id: string) =>
  db.runAsync('UPDATE session_exercises SET deleted = 1, updated_at = ? WHERE id = ?', now(), id);

/** One row per (exercise in session, set number): a fixed id makes rapid edits overwrite, never duplicate. */
/** `unit`: what `weight` was typed in. */
export async function upsertSet(db: DB, seId: string, index: number, kind: string, weight: number | null, reps: number | null, unit: Unit) {
  await db.runAsync(
    `INSERT INTO session_sets (id,session_exercise_id,set_index,kind,weight,reps,unit,updated_at,deleted) VALUES (?,?,?,?,?,?,?,?,0)
     ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, weight = excluded.weight, reps = excluded.reps, unit = excluded.unit,
       updated_at = excluded.updated_at, deleted = 0`,
    `${seId}:${index}`, seId, index, kind, weight, reps, unit, now(),
  );
}

/**
 * A cardio segment (same fixed id as a set). `data`: its numbers (`segmentData` in lib/cardio.ts), null when emptied.
 * `unit` is only there for the column: the lifting unit the distance unit goes with (mi → lb), which older apps expect.
 */
export const upsertSegment = (db: DB, seId: string, index: number, data: string | null, unit: Unit) =>
  db.runAsync(
    `INSERT INTO session_sets (id,session_exercise_id,set_index,kind,weight,reps,unit,data,updated_at,deleted) VALUES (?,?,?,'work',NULL,NULL,?,?,?,0)
     ON CONFLICT(id) DO UPDATE SET kind = 'work', weight = NULL, reps = NULL, unit = excluded.unit, data = excluded.data, updated_at = excluded.updated_at, deleted = 0`,
    `${seId}:${index}`, seId, index, unit, data, now());

/** `cue`: the exercise's own cue, or else the program's cue for this slot (not carried over to a swapped-in exercise). */
export type FullSession = { session: Session; items: { se: SessionExercise; ex: Exercise; machine: Machine | null; scheme: Scheme; sets: SetRow[]; cue: string | null }[] };
export async function getSessionFull(db: DB, id: string): Promise<FullSession | null> {
  const session = await db.getFirstAsync<Session>('SELECT * FROM sessions WHERE id = ?', id);
  if (!session) return null;
  const ses = await db.getAllAsync<SessionExercise & { program_cue: string | null }>(
    `SELECT se.*, pe.cue AS program_cue FROM session_exercises se
     LEFT JOIN program_exercises pe ON pe.id = se.program_exercise_id AND pe.exercise_id = se.exercise_id
     WHERE se.session_id = ? AND se.deleted = 0 ORDER BY se.position`, id);
  // Four queries for the whole workout rather than three per exercise: this runs again after every swap.
  const exs = new Map((await db.getAllAsync<Exercise>(
    'SELECT * FROM exercises WHERE id IN (SELECT exercise_id FROM session_exercises WHERE session_id = ? AND deleted = 0)', id)).map(e => [e.id, e]));
  const machines = new Map((await db.getAllAsync<Machine>(
    'SELECT * FROM machines WHERE id IN (SELECT machine_id FROM session_exercises WHERE session_id = ? AND deleted = 0)', id)).map(m => [m.id, m]));
  const sets = await db.getAllAsync<SetRow>(
    `SELECT ss.* FROM session_sets ss JOIN session_exercises se ON se.id = ss.session_exercise_id
     WHERE se.session_id = ? AND se.deleted = 0 AND ss.deleted = 0 ORDER BY ss.set_index`, id);
  const items: FullSession['items'] = [];
  for (const { program_cue, ...se } of ses) {
    const ex = exs.get(se.exercise_id);
    if (!ex) continue;
    const machine = (se.machine_id && machines.get(se.machine_id)) || null;
    items.push({ se, ex, machine, scheme: parseScheme(se.scheme), sets: sets.filter(x => x.session_exercise_id === se.id), cue: ex.cue ?? program_cue });
  }
  return { session, items };
}
export const finishSession = (db: DB, id: string, caption: string, share: boolean) =>
  db.runAsync('UPDATE sessions SET finished_at = ?, caption = ?, share = ?, updated_at = ? WHERE id = ?', now(), caption || null, share ? 1 : 0, now(), id);
/** Take a finished workout off the feed; it stays in the history. */
export const stopSharing = (db: DB, id: string) =>
  db.runAsync('UPDATE sessions SET share = 0, updated_at = ? WHERE id = ?', now(), id);
/** Put a finished workout (back) on the feed. The server still leaves out ones from before joining and ones the admin took down. */
export const shareSession = (db: DB, id: string) =>
  db.runAsync('UPDATE sessions SET share = 1, updated_at = ? WHERE id = ?', now(), id);
export const deleteSession = (db: DB, id: string) =>
  db.runAsync('UPDATE sessions SET deleted = 1, updated_at = ? WHERE id = ?', now(), id);
/**
 * Delete a finished workout, on every device once synced. Everything else (Progress, Home, last time, the post with its
 * kudos, comments and photo) leaves out deleted workouts; a photo still waiting to upload goes now.
 */
export async function deleteWorkout(db: DB, id: string) {
  await deleteSession(db, id);
  await db.runAsync('DELETE FROM photo_queue WHERE session_id = ?', id);
}
/** Which of these workouts are off the feed on this phone (deleted, or taken off), before the server knows. */
export const offFeed = async (db: DB, ids: string[]) => new Set((await db.getAllAsync<{ id: string }>(
  'SELECT id FROM sessions WHERE id IN (SELECT value FROM json_each(?)) AND (deleted = 1 OR share = 0)', JSON.stringify(ids))).map(r => r.id));

/**
 * One finished workout in full, for its own page: every exercise with its logged sets and note, and the best set the last
 * time before it (like a post's "since last time", but from every workout on this phone).
 */
export type Breakdown = FullSession & { /** By `liftKey`. */ last: Map<string, { weight: number | null; reps: number; t: number; unit: Unit }> };
export async function getBreakdown(db: DB, id: string): Promise<Breakdown | null> {
  const full = await getSessionFull(db, id);
  if (!full || full.session.deleted) return null;
  const rows = await db.getAllAsync<{ exercise_id: string; machine_id: string | null; weight: number | null; reps: number; t: number; unit: Unit }>(
    `WITH prev AS (SELECT se.exercise_id, se.machine_id, ss.weight, ss.reps, ss.unit, s.finished_at AS t,
         ROW_NUMBER() OVER (PARTITION BY se.exercise_id, se.machine_id ORDER BY s.finished_at DESC, COALESCE(${kgSql('ss')}, 0) * (1 + ss.reps / 30.0) DESC, ss.reps DESC) AS k
       FROM session_sets ss JOIN session_exercises se ON se.id = ss.session_exercise_id JOIN sessions s ON s.id = se.session_id
       WHERE s.deleted = 0 AND se.deleted = 0 AND ss.deleted = 0 AND ss.reps > 0 AND s.finished_at IS NOT NULL AND s.finished_at < ? AND s.id != ?
         AND se.exercise_id IN (SELECT exercise_id FROM session_exercises WHERE session_id = ? AND deleted = 0))
     SELECT exercise_id, machine_id, weight, reps, unit, t FROM prev WHERE k = 1`, full.session.finished_at ?? full.session.started_at, id, id);
  return { ...full, last: new Map(rows.map(({ exercise_id, machine_id, ...r }) => [liftKey(exercise_id, machine_id), r])) };
}

export const listFinishedSessions = (db: DB, limit = 100) =>
  db.getAllAsync<Session>('SELECT * FROM sessions WHERE finished_at IS NOT NULL AND deleted = 0 ORDER BY finished_at DESC LIMIT ?', limit);

/** For the Excel export: finished workouts as one row per set, oldest first; workouts and exercises without sets still get a row. */
export type ExportRow = {
  session_id: string; day_id: string | null; week: number | null; session_name: string; finished_at: number;
  se_id: string | null; scheme: string | null; exercise: string | null; cue: string | null; note: string | null;
  set_index: number | null; weight: number | null; reps: number | null; unit: Unit | null;
  /** Cardio: the exercise's muscle ('cardio'), its fields, and each segment's numbers. */ muscle: string | null; ex_name: string | null; cardio: string | null; data: string | null;
};
export const exportRows = (db: DB, of: 'quick' | { programId: string; block: number }) =>
  db.getAllAsync<ExportRow>(
    `SELECT s.id AS session_id, s.day_id, s.week, s.name AS session_name, s.finished_at,
       se.id AS se_id, se.scheme, e.name || COALESCE(' · ' || NULLIF(m.name, ''), '') AS exercise, COALESCE(e.cue, pe.cue) AS cue, se.note, ss.set_index, ss.weight, ss.reps, ss.unit,
       e.muscle, e.name AS ex_name, e.cardio, ss.data
     FROM sessions s
     LEFT JOIN session_exercises se ON se.session_id = s.id AND se.deleted = 0
     LEFT JOIN exercises e ON e.id = se.exercise_id
     LEFT JOIN machines m ON m.id = se.machine_id
     LEFT JOIN program_exercises pe ON pe.id = se.program_exercise_id AND pe.exercise_id = se.exercise_id
     LEFT JOIN session_sets ss ON ss.session_exercise_id = se.id AND ss.deleted = 0
     WHERE s.finished_at IS NOT NULL AND s.deleted = 0 AND ${of === 'quick' ? 's.program_id IS NULL' : 's.program_id = ? AND s.block = ?'}
     ORDER BY s.finished_at, s.id, se.position, se.id, ss.set_index`, ...(of === 'quick' ? [] : [of.programId, of.block]));

/* ---------- history ---------- */
export type LoggedSet = SetRow & { finished_at: number; session_id: string; note: string | null };
/**
 * A lift is an exercise on one machine, or without one: history, last time, bests and Progress are per lift. Workouts
 * from before machines are the exercise without one.
 */
export const liftKey = (exerciseId: string, machineId: string | null | undefined) => (machineId ? `${exerciseId}|${machineId}` : exerciseId);

/**
 * Sets and the note for today from the most recent finished session that included this exercise, on this machine. With
 * `slot` (a saved workout's exercise), the last time in that saved workout comes first.
 */
export async function lastTimeFor(db: DB, exerciseId: string, machineId: string | null, excludeSession?: string, slot?: string | null) {
  const s = await db.getFirstAsync<{ id: string; seid: string; note: string | null }>(
    `SELECT s.id, se.id AS seid, se.note FROM sessions s JOIN session_exercises se ON se.session_id = s.id
     WHERE se.exercise_id = ? AND se.machine_id IS ? AND s.finished_at IS NOT NULL AND s.deleted = 0 AND se.deleted = 0 AND s.id != ?
     ORDER BY CASE WHEN se.program_exercise_id = ? THEN 0 ELSE 1 END, s.finished_at DESC LIMIT 1`, exerciseId, machineId, excludeSession ?? '', slot ?? '');
  if (!s) return { sets: [] as SetRow[], note: null };
  const sets = await db.getAllAsync<SetRow>('SELECT * FROM session_sets WHERE session_exercise_id = ? AND deleted = 0 AND (reps IS NOT NULL OR data IS NOT NULL) ORDER BY set_index', s.seid);
  return { sets, note: s.note };
}

/** Best set (by estimated 1RM) per finished session, oldest first, on one machine (null: without one), in `unit`: `w` rounded for showing, `e` from the exact weight. */
export async function bestSetSeries(db: DB, exerciseId: string, machineId: string | null, unit: Unit) {
  const rows = await db.getAllAsync<LoggedSet>(
    `SELECT ss.*, s.finished_at, s.id AS session_id, se.note FROM session_sets ss
     JOIN session_exercises se ON se.id = ss.session_exercise_id JOIN sessions s ON s.id = se.session_id
     WHERE se.exercise_id = ? AND se.machine_id IS ? AND s.finished_at IS NOT NULL AND s.deleted = 0 AND se.deleted = 0 AND ss.deleted = 0
       AND ss.reps > 0 AND ss.weight > 0 AND ss.data IS NULL ORDER BY s.finished_at`, exerciseId, machineId);
  const by = new Map<string, LoggedSet & { exact: number }>();
  for (const r of rows) {
    const b = by.get(r.session_id), exact = convert(r.weight!, unitOr(r.unit, unit), unit);
    if (!b || e1rm(exact, r.reps!) > e1rm(b.exact, b.reps!)) by.set(r.session_id, { ...r, exact });
  }
  return [...by.values()].map(r => ({ t: r.finished_at, w: liftIn(r.weight!, unitOr(r.unit, unit), unit), r: r.reps!, e: e1rm(r.exact, r.reps!), note: r.note }));
}

/**
 * Every lift with history: one row per exercise and machine, latest first. `machine` is its name (null: without one), kept
 * for a machine deleted since; `m_note` and `m_plates` are that machine's note and plate setup.
 */
export type Lift = Exercise & { machine_id: string | null; machine: string | null; m_note: string | null; m_plates: string | null; n: number; last: number };
export const liftsWithHistory = (db: DB) =>
  db.getAllAsync<Lift>(
    `SELECT e.*, se.machine_id, m.name AS machine, m.note AS m_note, m.plate_setup AS m_plates, COUNT(DISTINCT s.id) AS n, MAX(s.finished_at) AS last
     FROM exercises e
     JOIN session_exercises se ON se.exercise_id = e.id AND se.deleted = 0
     JOIN sessions s ON s.id = se.session_id AND s.finished_at IS NOT NULL AND s.deleted = 0
     JOIN session_sets ss ON ss.session_exercise_id = se.id AND ss.deleted = 0 AND ss.reps > 0 AND ss.data IS NULL
     LEFT JOIN machines m ON m.id = se.machine_id
     GROUP BY e.id, se.machine_id ORDER BY last DESC`);

/** Exercises with history, every machine together (for pins on a profile). */
export const exercisesWithHistory = (db: DB) =>
  db.getAllAsync<Exercise & { n: number; last: number }>(
    `SELECT e.*, COUNT(DISTINCT s.id) AS n, MAX(s.finished_at) AS last FROM exercises e
     JOIN session_exercises se ON se.exercise_id = e.id AND se.deleted = 0
     JOIN sessions s ON s.id = se.session_id AND s.finished_at IS NOT NULL AND s.deleted = 0
     JOIN session_sets ss ON ss.session_exercise_id = se.id AND ss.deleted = 0 AND ss.reps > 0 AND ss.data IS NULL
     GROUP BY e.id ORDER BY last DESC`);

/* ---------- cardio history ---------- */
/** Cardio exercises with logged segments, latest first (every machine together). */
export const cardioWithHistory = (db: DB) =>
  db.getAllAsync<Exercise & { n: number; last: number }>(
    `SELECT e.*, COUNT(DISTINCT s.id) AS n, MAX(s.finished_at) AS last FROM exercises e
     JOIN session_exercises se ON se.exercise_id = e.id AND se.deleted = 0
     JOIN sessions s ON s.id = se.session_id AND s.finished_at IS NOT NULL AND s.deleted = 0
     JOIN session_sets ss ON ss.session_exercise_id = se.id AND ss.deleted = 0 AND ss.data IS NOT NULL
     GROUP BY e.id ORDER BY last DESC`);
/** Every logged segment of one cardio exercise, oldest workout first: for its Progress chart. */
export const cardioSegments = (db: DB, exerciseId: string) =>
  db.getAllAsync<{ session_id: string; finished_at: number; data: string; note: string | null }>(
    `SELECT s.id AS session_id, s.finished_at, ss.data, se.note FROM session_sets ss
     JOIN session_exercises se ON se.id = ss.session_exercise_id JOIN sessions s ON s.id = se.session_id
     WHERE se.exercise_id = ? AND s.finished_at IS NOT NULL AND s.deleted = 0 AND se.deleted = 0 AND ss.deleted = 0 AND ss.data IS NOT NULL
     ORDER BY s.finished_at, ss.set_index`, exerciseId);

export const trainingDays = (db: DB, since: number) =>
  db.getAllAsync<{ finished_at: number }>('SELECT finished_at FROM sessions WHERE finished_at >= ? AND deleted = 0', since);

/** For reminders: whether a workout (started or finished) and a weigh-in were logged since a time. */
export async function loggedSince(db: DB, since: number) {
  const s = await db.getFirstAsync('SELECT id FROM sessions WHERE deleted = 0 AND (finished_at >= ? OR (finished_at IS NULL AND started_at >= ?)) LIMIT 1', since, since);
  const w = await db.getFirstAsync('SELECT id FROM weighins WHERE deleted = 0 AND ts >= ? LIMIT 1', since);
  return { trainedToday: !!s, weighedToday: !!w };
}

/* ---------- weigh-ins ---------- */
/** As typed: show them with `weighinsIn`. */
export const listWeighins = (db: DB) => db.getAllAsync<Weighin>('SELECT id, ts, weight, unit FROM weighins WHERE deleted = 0 ORDER BY ts');
/** `unit`: what `weight` was typed in. */
export async function addWeighin(db: DB, ts: number, weight: number, unit: Unit) {
  await db.runAsync('INSERT INTO weighins (id,ts,weight,unit,updated_at) VALUES (?,?,?,?,?)', uid(), ts, weight, unit, now());
}
export const updateWeighin = (db: DB, id: string, ts: number, weight: number, unit: Unit) =>
  db.runAsync('UPDATE weighins SET ts = ?, weight = ?, unit = ?, updated_at = ? WHERE id = ?', ts, weight, unit, now(), id);
export const deleteWeighin = (db: DB, id: string) => db.runAsync('UPDATE weighins SET deleted = 1, updated_at = ? WHERE id = ?', now(), id);

/* ---------- derived ---------- */
export const slotsOf = (scheme: Scheme) => slotsFor(scheme);
