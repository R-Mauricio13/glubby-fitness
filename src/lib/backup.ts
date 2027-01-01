import type { SQLiteDatabase } from 'expo-sqlite';
import { libraryId } from '@/data/exercises';
import { RJ_DAYS } from '@/data/rjProgram';
import { createCustomExercise, findExerciseByName, getSetting, updateExercise } from '@/db/repo';
import { addMissingLibrary, fillRJSwaps, legacyUnit, withWarmupUnit } from '@/db/schema';
import { alone } from './sync';
import { unitOr } from './units';
import { uid } from './util';

const TABLES = ['exercises', 'machines', 'programs', 'program_days', 'program_exercises', 'sessions', 'session_exercises', 'session_sets', 'weighins', 'settings'] as const;

// About this phone or this moment (a running rest, permissions it was given): left out of backups and kept on restore.
const LOCAL_SETTINGS = new Set<unknown>(['rest', 'restAsked', 'reminders', 'sync', 'handle']);

/** Everything on this phone as one JSON document. */
export async function exportBackup(db: SQLiteDatabase) {
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[t] = await db.getAllAsync(`SELECT * FROM ${t}`);
  tables.settings = (tables.settings as { key: string }[]).filter(r => !LOCAL_SETTINGS.has(r.key));
  return JSON.stringify({ format: 'glubby-backup', version: 1, exportedAt: Date.now(), tables });
}

type Tables = Record<string, Record<string, unknown>[]>;

/** Backups from before accounts gave built-in exercises a random id on each phone: switch them to the shared ids. */
function withLibraryIds(tables: Tables): Tables {
  const map = new Map((tables.exercises ?? []).filter(e => !e.is_custom && !String(e.id).startsWith('lib-')).map(e => [e.id, libraryId(String(e.name))]));
  const swap = (col: string) => (r: Record<string, unknown>) => (map.has(r[col]) ? { ...r, [col]: map.get(r[col]) } : r);
  return {
    ...tables, exercises: (tables.exercises ?? []).map(swap('id')),
    program_exercises: (tables.program_exercises ?? []).map(swap('exercise_id')), session_exercises: (tables.session_exercises ?? []).map(swap('exercise_id')),
  };
}

/**
 * Replaces everything on this phone with a Glubby Fitness backup. Signed in, the account follows: what isn't in the
 * backup is marked deleted and the backup's rows count as new edits, so a sync doesn't bring the old data back.
 */
export const restoreBackup = (db: SQLiteDatabase, json: { tables: Tables }) => alone(async () => {
  const tables = withLibraryIds(json.tables);
  const linked = !!(await getSetting(db, 'sync', null)), now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const t of TABLES) {
      const synced = linked && t !== 'settings';
      const known = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map(c => c.name));
      if (synced) await db.runAsync(`UPDATE ${t} SET deleted = 1, updated_at = ?${t === 'exercises' ? ' WHERE is_custom = 1' : ''}`, now);
      else await db.runAsync(`DELETE FROM ${t}${t === 'settings' ? " WHERE key NOT IN ('rest', 'restAsked', 'reminders', 'sync', 'handle')" : ''}`);
      for (const r of tables[t] ?? []) {
        if (t === 'settings' && LOCAL_SETTINGS.has(r.key)) continue;
        const row: Record<string, unknown> = linked ? { ...r, updated_at: now + 1 } : r;
        const cols = Object.keys(row).filter(c => known.has(c)); // a newer version of the app may save more
        await db.runAsync(`INSERT OR REPLACE INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
          ...cols.map(c => row[c] as string | number | null));
      }
    }
    await addMissingLibrary(db);
    await fillRJSwaps(db); // backups from before swap lists
    await stampUnits(db); // backups from before units per kind
  });
});

/** Rows from before units per kind were typed in the backup's one unit (the 'unit' setting it brought). */
async function stampUnits(db: SQLiteDatabase) {
  const unit = await legacyUnit(db);
  await db.runAsync('UPDATE session_sets SET unit = ? WHERE unit IS NULL', unit);
  await db.runAsync('UPDATE weighins SET unit = ? WHERE unit IS NULL', unit);
  await db.runAsync(
    "UPDATE exercises SET plate_setup = json_set(plate_setup, '$.unit', ?) WHERE json_valid(plate_setup) AND json_extract(plate_setup, '$.unit') IS NULL", unit);
  for (const t of ['program_exercises', 'session_exercises'])
    for (const r of await db.getAllAsync<{ id: string; scheme: string }>(`SELECT id, scheme FROM ${t} WHERE scheme LIKE '%"weight"%'`)) {
      const s = withWarmupUnit(r.scheme, unit);
      if (s !== r.scheme) await db.runAsync(`UPDATE ${t} SET scheme = ? WHERE id = ?`, s, r.id);
    }
}

type OldEntry = { slot?: string; ex: string; top?: { w: number | ''; r: number | '' }; back?: { w: number | ''; r: number | '' } };
type OldBackup = {
  unit?: 'lb' | 'kg'; block?: number; theme?: string;
  choices?: Record<string, string>; cues?: Record<string, string>; notes?: Record<string, string>;
  plates?: Record<string, { base?: number; both?: boolean; on?: boolean; stack?: number[] }>;
  sessions?: { id: string; date: string; block: number; week: number; dayId: string; entries: OldEntry[] }[];
  weighins?: { t: string; w: number }[];
};

export const isRJBackup = (o: unknown): o is OldBackup =>
  !!o && typeof o === 'object' && Array.isArray((o as OldBackup).sessions) && !('tables' in (o as object));

export type BackupInfo = { kind: 'rj' | 'glubby'; programs: number; workouts: number; weighins: number; newWorkouts: number; newWeighins: number };

/** What's in a backup file and how much of it isn't here yet, to show before importing. Null when it isn't a backup. */
export async function describeBackup(db: SQLiteDatabase, o: unknown): Promise<BackupInfo | null> {
  if (isRJBackup(o)) {
    const here = await alreadyImported(db), sessions = o.sessions ?? [], weighins = (o.weighins ?? []).filter(validWeighin);
    return {
      kind: 'rj', programs: 1, workouts: sessions.length, weighins: weighins.length,
      newWorkouts: sessions.filter(s => !here.sessions.has(Date.parse(s.date))).length, newWeighins: weighins.filter(w => !here.weighins.has(Date.parse(w.t))).length,
    };
  }
  const b = o as { format?: string; tables?: Tables } | null;
  if (b?.format !== 'glubby-backup' || !b.tables) return null;
  const live = (t: string) => (b.tables![t] ?? []).filter(r => !r.deleted);
  const workouts = live('sessions').filter(s => s.finished_at).length, weighins = live('weighins').length;
  return { kind: 'glubby', programs: live('programs').length, workouts, weighins, newWorkouts: workouts, newWeighins: weighins };
}

const validWeighin = (w: { t: string; w: number }) => !!Date.parse(w.t) && w.w > 0;

/** Earlier imports, found by their exact time in the web app (an imported workout starts and ends at that moment). */
async function alreadyImported(db: SQLiteDatabase) {
  const s = await db.getAllAsync<{ id: string; started_at: number; program_id: string | null }>(
    `SELECT s.id, s.started_at, p.id AS program_id FROM sessions s LEFT JOIN programs p ON p.id = s.program_id AND p.deleted = 0
     WHERE s.deleted = 0 AND s.finished_at = s.started_at`);
  const w = await db.getAllAsync<{ ts: number }>('SELECT ts FROM weighins WHERE deleted = 0');
  return { sessions: new Map(s.map(x => [x.started_at, x])), weighins: new Set(w.map(x => x.ts)) };
}

/**
 * Imports a backup from the original RJ Program web app as a program with its full history. Safe to run again: it only
 * adds workouts and weigh-ins that aren't here yet, to the program from last time.
 */
export const importRJBackup = (db: SQLiteDatabase, old: OldBackup) => alone(async () => {
  const now = Date.now();
  const exId = new Map<string, string>();
  const ensure = async (name: string, muscle: string) => {
    const key = name.trim().toLowerCase();
    if (exId.has(key)) return exId.get(key)!;
    const found = await findExerciseByName(db, name);
    const id = found ? found.id : await createCustomExercise(db, name, muscle, 'machine', false);
    exId.set(key, id);
    return id;
  };
  const muscleOf = (slot?: string) => RJ_DAYS.flatMap(d => d.slots).find(s => s.id === slot)?.muscle ?? 'chest';
  const counts = { workouts: 0, weighins: 0, firstTime: false };
  // The web app had one unit for everything; without one, the numbers count as typed in the units set here.
  const one = await legacyUnit(db);
  const liftUnit = old.unit ?? unitOr(await getSetting(db, 'lift_unit', one), one);
  const bodyUnit = old.unit ?? unitOr(await getSetting(db, 'body_unit', one), one);

  await db.withTransactionAsync(async () => {
    const here = await alreadyImported(db);
    const before = (old.sessions ?? []).map(s => here.sessions.get(Date.parse(s.date))).filter(s => !!s);
    let programId = before.find(s => s.program_id)?.program_id ?? null;
    const dayIds: Record<string, string> = {};
    const peIds: Record<string, string> = {};
    if (programId) {
      const days = await db.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM program_days WHERE program_id = ? AND deleted = 0', programId);
      for (const d of RJ_DAYS) { const day = days.find(x => x.name === d.name); if (day) dayIds[d.id] = day.id; }
      await db.runAsync('UPDATE programs SET block = ?, updated_at = ? WHERE id = ? AND block < ?', old.block ?? 1, now, programId, old.block ?? 1);
    } else {
      counts.firstTime = true;
      programId = uid();
      await db.runAsync('UPDATE programs SET active = 0, updated_at = ? WHERE active = 1', now);
      await db.runAsync('INSERT INTO programs (id,name,schedule,weeks,block,active,updated_at) VALUES (?,?,?,?,?,1,?)',
        programId, 'RJ Program', 'rotation', 4, old.block ?? 1, now);
      for (const [di, d] of RJ_DAYS.entries()) {
        const dayId = uid(); dayIds[d.id] = dayId;
        await db.runAsync('INSERT INTO program_days (id,program_id,name,position,updated_at) VALUES (?,?,?,?,?)', dayId, programId, d.name, di, now);
        for (const [si, s] of d.slots.entries()) {
          const name = old.choices?.[s.id] ?? s.ex;
          const eid = await ensure(name, s.muscle);
          const peId = uid(); peIds[s.id] = peId;
          await db.runAsync('INSERT INTO program_exercises (id,day_id,exercise_id,position,scheme,cue,updated_at) VALUES (?,?,?,?,?,?,?)',
            peId, dayId, eid, si, JSON.stringify({ type: 'topback', backPct: 85 }), s.cue, now);
        }
      }
    }
    for (const s of old.sessions ?? []) {
      const t = Date.parse(s.date) || now;
      const mine = here.sessions.get(t);
      if (mine) {
        // Its program was deleted since: move it to the one used now.
        if (!mine.program_id) await db.runAsync('UPDATE sessions SET program_id = ?, day_id = ?, updated_at = ? WHERE id = ?', programId, dayIds[s.dayId] ?? null, now, mine.id);
        continue;
      }
      const sid = uid();
      const day = RJ_DAYS.find(d => d.id === s.dayId);
      await db.runAsync('INSERT INTO sessions (id,program_id,day_id,block,week,name,started_at,finished_at,share,updated_at) VALUES (?,?,?,?,?,?,?,?,1,?)',
        sid, programId, dayIds[s.dayId] ?? null, s.block ?? null, s.week ?? null, day?.name ?? 'Workout', t, t, now);
      for (const [i, e] of (s.entries ?? []).entries()) {
        const eid = await ensure(e.ex, muscleOf(e.slot));
        const seid = uid();
        await db.runAsync('INSERT INTO session_exercises (id,session_id,exercise_id,position,scheme,program_exercise_id,updated_at) VALUES (?,?,?,?,?,?,?)',
          seid, sid, eid, i, JSON.stringify({ type: 'topback', backPct: 85 }), e.slot ? peIds[e.slot] ?? null : null, now);
        const add = async (idx: number, kind: string, v?: { w: number | ''; r: number | '' }) => {
          if (!v || v.r === '' || v.r == null) return;
          await db.runAsync('INSERT INTO session_sets (id,session_exercise_id,set_index,kind,weight,reps,unit,updated_at) VALUES (?,?,?,?,?,?,?,?)',
            `${seid}:${idx}`, seid, idx, kind, v.w === '' || v.w == null ? null : +v.w, +v.r, liftUnit, now);
        };
        await add(0, 'top', e.top);
        await add(1, 'back', e.back);
      }
      counts.workouts++;
    }
    for (const w of (old.weighins ?? []).filter(validWeighin)) {
      const t = Date.parse(w.t);
      if (here.weighins.has(t)) continue;
      await db.runAsync('INSERT INTO weighins (id,ts,weight,unit,updated_at) VALUES (?,?,?,?,?)', uid(), t, w.w, bodyUnit, now);
      counts.weighins++;
    }

    // Notes, cues and plates only fill in what's empty, so importing again doesn't undo edits made here.
    for (const [name, note] of Object.entries(old.notes ?? {})) {
      const e = await findExerciseByName(db, name);
      if (e && !e.note) await updateExercise(db, e.id, { note });
    }
    for (const [name, cue] of Object.entries(old.cues ?? {})) {
      const e = await findExerciseByName(db, name);
      if (e && !e.cue) await updateExercise(db, e.id, { cue });
    }
    for (const [name, p] of Object.entries(old.plates ?? {})) {
      const e = await findExerciseByName(db, name);
      if (!e || e.plate_setup) continue;
      await updateExercise(db, e.id, {
        plate_setup: JSON.stringify({ base: p.base ?? 0, both: p.both ?? true, stack: p.stack ?? [], used: p.stack?.length ? [p.stack] : [], unit: liftUnit }),
        ...(p.on != null ? { uses_plates: p.on ? 1 : 0 } : {}),
      });
    }
    await fillRJSwaps(db);
  });
  return counts;
});
