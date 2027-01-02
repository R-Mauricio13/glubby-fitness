import type { SQLiteDatabase } from 'expo-sqlite';
import { EXERCISE_LIBRARY, libraryId } from '@/data/exercises';
import { RJ_DAYS } from '@/data/rjProgram';
import { uid } from '@/lib/util';

/**
 * Every synced table carries `id` (UUID), `updated_at` (ms) and `deleted` (soft delete),
 * so phase 1b can sync rows with "latest edit wins" without a schema change.
 */
const V1 = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, muscle TEXT NOT NULL, equipment TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0, uses_plates INTEGER NOT NULL DEFAULT 0,
  cue TEXT, note TEXT, plate_setup TEXT,
  updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, schedule TEXT NOT NULL DEFAULT 'rotation',
  weeks INTEGER NOT NULL DEFAULT 4, block INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 0,
  notes TEXT, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS program_days (
  id TEXT PRIMARY KEY NOT NULL, program_id TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
  weekday INTEGER, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS program_exercises (
  id TEXT PRIMARY KEY NOT NULL, day_id TEXT NOT NULL, exercise_id TEXT NOT NULL, position INTEGER NOT NULL,
  scheme TEXT NOT NULL, cue TEXT, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL, program_id TEXT, day_id TEXT, block INTEGER, week INTEGER,
  name TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER, caption TEXT,
  share INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS session_exercises (
  id TEXT PRIMARY KEY NOT NULL, session_id TEXT NOT NULL, exercise_id TEXT NOT NULL, position INTEGER NOT NULL,
  scheme TEXT NOT NULL, program_exercise_id TEXT, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS session_sets (
  id TEXT PRIMARY KEY NOT NULL, session_exercise_id TEXT NOT NULL, set_index INTEGER NOT NULL,
  kind TEXT NOT NULL, weight REAL, reps INTEGER, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS weighins (
  id TEXT PRIMARY KEY NOT NULL, ts INTEGER NOT NULL, weight REAL NOT NULL,
  updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_sets_se ON session_sets(session_exercise_id);
CREATE INDEX IF NOT EXISTS idx_se_session ON session_exercises(session_id);
CREATE INDEX IF NOT EXISTS idx_se_ex ON session_exercises(exercise_id);
CREATE INDEX IF NOT EXISTS idx_weighins_ts ON weighins(ts);
`;

export async function migrate(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let v = row?.user_version ?? 0;
  if (v < 1) {
    await db.execAsync(V1);
    const now = Date.now();
    // One statement, not one per exercise: in a browser each statement is a round trip to the database's worker.
    await insertLibrary(db, EXERCISE_LIBRARY.map(e => [uid(), e]), 'INSERT', now);
    v = 1;
    await db.execAsync(`PRAGMA user_version = ${v}`);
  }
  if (v < 2) {
    // Rest timer: the length last used for this exercise (null until first changed).
    await db.withTransactionAsync(async () => {
      await db.execAsync('ALTER TABLE exercises ADD COLUMN rest_seconds INTEGER');
      await db.execAsync('PRAGMA user_version = 2');
    });
    v = 2;
  }
  if (v < 3) {
    // The library grew from about 100 to 200 exercises.
    await db.withTransactionAsync(async () => {
      await addMissingLibrary(db);
      await db.execAsync('PRAGMA user_version = 3');
    });
    v = 3;
  }
  if (v < 4) {
    // Accounts and sync: shared ids for built-in exercises, and a list of changed rows kept by triggers.
    await db.withTransactionAsync(async () => {
      const old = await db.getAllAsync<{ id: string; name: string }>("SELECT id, name FROM exercises WHERE is_custom = 0 AND id NOT LIKE 'lib-%'");
      const map = JSON.stringify(Object.fromEntries(old.map(e => [e.id, libraryId(e.name)])));
      for (const [t, col] of [['exercises', 'id'], ['program_exercises', 'exercise_id'], ['session_exercises', 'exercise_id']])
        await db.runAsync(`UPDATE ${t} SET ${col} = (SELECT value FROM json_each(?1) WHERE key = ${t}.${col}) WHERE ${col} IN (SELECT key FROM json_each(?1))`, map);
      // 0 = never touched: an edit from another phone always wins over it, and it's never sent.
      await db.runAsync(
        `UPDATE exercises SET updated_at = 0 WHERE is_custom = 0 AND cue IS NULL AND note IS NULL AND plate_setup IS NULL AND rest_seconds IS NULL
           AND uses_plates = (equipment IN (${[...PLATE_EQUIPMENT].map(e => `'${e}'`).join(', ')}))`);
      await db.execAsync(`
        ALTER TABLE settings ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE sync_queue (n INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL);
        CREATE UNIQUE INDEX idx_sync_queue ON sync_queue(tbl, id);
        ${SYNCED.flatMap(t => ['INSERT', 'UPDATE'].map(ev => queueTrigger(t, ev, 'id', 'NEW.updated_at > 0'))).join('\n')}
        ${['INSERT', 'UPDATE'].map(ev => queueTrigger('settings', ev, 'key', "NEW.key IN ('unit', 'theme', 'home')")).join('\n')}
        PRAGMA user_version = 4;`);
    });
    v = 4;
  }
  if (v < 5) {
    // Photos for posts, until they're uploaded (lib/postPhotos.ts). Only on this phone: not synced, not in backups.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE photo_queue (session_id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, at INTEGER NOT NULL);
        PRAGMA user_version = 5;`);
    });
    v = 5;
  }
  if (v < 6) {
    // Hand-picked swap lists per program slot, and a note per exercise in a workout. Both sync (server migration 0007).
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE program_exercises ADD COLUMN swaps TEXT;
        ALTER TABLE session_exercises ADD COLUMN note TEXT;`);
      await fillRJSwaps(db);
      await db.execAsync('PRAGMA user_version = 6');
    });
    v = 6;
  }
  if (v < 7) {
    // On a copied program: whose it was, "@username". Syncs (server migration 0010).
    await db.withTransactionAsync(async () => {
      await db.execAsync('ALTER TABLE programs ADD COLUMN source TEXT; PRAGMA user_version = 7;');
    });
    v = 7;
  }
  if (v < 8) {
    // Snatch and Clean & Jerk joined the library (226).
    await db.withTransactionAsync(async () => {
      await addMissingLibrary(db);
      await db.execAsync('PRAGMA user_version = 8');
    });
    v = 8;
  }
  if (v < 9) {
    // Machines inside an exercise ("Leg press" → "Cybex"), each with its own lasting note and plate setup, and the one a
    // workout used. `unit` is kept for a unit per machine (not used yet). Both sync (server migration 0012).
    // The sync cursor goes back to the start once: a phone on an older version skipped these rows and columns when they
    // arrived, and a pull from the start fills them in (see `pull` in sync.ts).
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE machines (
          id TEXT PRIMARY KEY NOT NULL, exercise_id TEXT NOT NULL, name TEXT NOT NULL, note TEXT, plate_setup TEXT, unit TEXT,
          position INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
        CREATE INDEX idx_machines_ex ON machines(exercise_id);
        ALTER TABLE session_exercises ADD COLUMN machine_id TEXT;
        ${['INSERT', 'UPDATE'].map(ev => queueTrigger('machines', ev, 'id', 'NEW.updated_at > 0')).join('\n')}
        UPDATE settings SET value = json_set(value, '$.cursor', 0) WHERE key = 'sync' AND json_valid(value);
        PRAGMA user_version = 9;`);
    });
    v = 9;
  }
  if (v < 10) {
    // Units per kind. Every set and weigh-in remembers the unit it was typed in, and an exercise can have its own lifting
    // unit (NULL or '' = the lifting setting). Rows from before count as typed in the one unit there was then, written
    // down now so a later change of setting doesn't reinterpret them. Syncs (server migration 0013).
    await db.withTransactionAsync(async () => {
      const unit = await legacyUnit(db);
      const had = await db.getFirstAsync<{ updated_at: number }>("SELECT updated_at FROM settings WHERE key = 'unit'");
      await db.execAsync(`
        ALTER TABLE session_sets ADD COLUMN unit TEXT;
        ALTER TABLE weighins ADD COLUMN unit TEXT;
        ALTER TABLE exercises ADD COLUMN unit TEXT;
        DROP TRIGGER IF EXISTS sync_session_sets_update;
        DROP TRIGGER IF EXISTS sync_weighins_update;
        DROP TRIGGER IF EXISTS sync_settings_insert;
        DROP TRIGGER IF EXISTS sync_settings_update;`);
      // Not sent again: the server fills in the same unit for the rows it has (0013).
      await db.runAsync('UPDATE session_sets SET unit = ? WHERE unit IS NULL', unit);
      await db.runAsync('UPDATE weighins SET unit = ? WHERE unit IS NULL', unit);
      await db.execAsync(`
        ${queueTrigger('session_sets', 'UPDATE', 'id', 'NEW.updated_at > 0')}
        ${queueTrigger('weighins', 'UPDATE', 'id', 'NEW.updated_at > 0')}
        ${['INSERT', 'UPDATE'].map(ev => queueTrigger('settings', ev, 'key', `NEW.key IN (${SYNCED_SETTINGS.map(k => `'${k}'`).join(', ')})`)).join('\n')}`);
      // The one setting becomes two. As old as the one it came from, so a choice made on another phone since still wins.
      if (had)
        for (const key of ['body_unit', 'lift_unit'])
          await db.runAsync('INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)', key, JSON.stringify(unit), had.updated_at);
      // Bar and sled weights, and typed warm-ups, were in that unit too. These do sync (a few rows).
      await db.runAsync(
        "UPDATE exercises SET plate_setup = json_set(plate_setup, '$.unit', ?) WHERE json_valid(plate_setup) AND json_extract(plate_setup, '$.unit') IS NULL", unit);
      for (const t of ['program_exercises', 'session_exercises']) {
        const rows = await db.getAllAsync<{ id: string; scheme: string }>(`SELECT id, scheme FROM ${t} WHERE scheme LIKE '%"weight"%'`);
        for (const r of rows) {
          const s = withWarmupUnit(r.scheme, unit);
          if (s !== r.scheme) await db.runAsync(`UPDATE ${t} SET scheme = ? WHERE id = ?`, s, r.id);
        }
      }
      await db.execAsync('PRAGMA user_version = 10');
    });
    v = 10;
  }
  if (v < 11) {
    // Saved workouts: days under the fixed program id 'saved' (SAVED in repo.ts), with no programs row, so older apps
    // never list them. `source` says where one came from ("@username", for a copied day). Syncs (server migration 0014).
    // The cursor goes back to the start, as in v9: an older version skipped `source` on rows it fetched.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE program_days ADD COLUMN source TEXT;
        CREATE INDEX IF NOT EXISTS idx_days_program ON program_days(program_id);
        UPDATE settings SET value = json_set(value, '$.cursor', 0) WHERE key = 'sync' AND json_valid(value);
        PRAGMA user_version = 11;`);
    });
    v = 11;
  }
  if (v < 12) {
    // Cardio (lib/cardio.ts). A segment is a set row with its numbers in `data` (weight and reps empty); an exercise's
    // fields are `exercises.cardio` (NULL = its defaults). Cardio exercises join the library. Both columns sync (server
    // migration 0015). Only adds columns, so it doesn't matter whether v11 (saved workouts) ran before it. The sync cursor
    // goes back to the start once, as in v9: an older version skipped these columns in rows from a phone that had them.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE session_sets ADD COLUMN data TEXT;
        ALTER TABLE exercises ADD COLUMN cardio TEXT;
        UPDATE settings SET value = json_set(value, '$.cursor', 0) WHERE key = 'sync' AND json_valid(value);`);
      await addMissingLibrary(db);
      await db.execAsync('PRAGMA user_version = 12');
    });
    v = 12;
  }
  if (v < 13) {
    // Make your own theme (0.7.0): 'theme_custom' syncs like 'theme'. Settings rows take any name on the server.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        DROP TRIGGER IF EXISTS sync_settings_insert;
        DROP TRIGGER IF EXISTS sync_settings_update;
        ${['INSERT', 'UPDATE'].map(ev => queueTrigger('settings', ev, 'key', `NEW.key IN (${SYNCED_SETTINGS.map(k => `'${k}'`).join(', ')})`)).join('\n')}
        PRAGMA user_version = 13;`);
    });
    v = 13;
  }
}

/** Settings that follow the account. 'unit' stays for older versions of the app: it is the lifting unit. */
export const SYNCED_SETTINGS = ['unit', 'body_unit', 'lift_unit', 'theme', 'theme_custom', 'home'];

/** The single unit from before units per kind: what rows without a unit of their own were typed in. */
export async function legacyUnit(db: SQLiteDatabase): Promise<'lb' | 'kg'> {
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'unit'");
  try { return JSON.parse(r?.value ?? '') === 'kg' ? 'kg' : 'lb'; } catch { return 'lb'; }
}

/** A scheme's typed warm-ups marked with the unit they were typed in, when they don't say. */
export function withWarmupUnit(json: string, unit: 'lb' | 'kg') {
  try {
    const s = JSON.parse(json);
    if (!s || !Array.isArray(s.warmups)) return json;
    let changed = false;
    s.warmups = s.warmups.map((w: Record<string, unknown>) => {
      if (!w || typeof w !== 'object' || !((w.weight as number) > 0) || w.unit) return w;
      changed = true;
      return { ...w, unit };
    });
    return changed ? JSON.stringify(s) : json;
  } catch { return json; }
}

/**
 * Give an imported RJ Program the swap lists it had in the web app. Only slots whose list was never set (NULL) and that
 * still hold one of that slot's exercises; an emptied list is '[]' and stays empty. Safe to run again.
 */
export async function fillRJSwaps(db: SQLiteDatabase) {
  const days = await db.getAllAsync<{ id: string; name: string }>(
    "SELECT d.id, d.name FROM program_days d JOIN programs p ON p.id = d.program_id WHERE p.name = 'RJ Program' AND p.deleted = 0 AND d.deleted = 0");
  if (!days.length) return;
  const ids = new Map<string, string>();
  for (const e of await db.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM exercises WHERE deleted = 0 ORDER BY is_custom'))
    if (!ids.has(e.name.trim().toLowerCase())) ids.set(e.name.trim().toLowerCase(), e.id);
  const t = Date.now();
  for (const day of days) {
    const plan = RJ_DAYS.find(d => d.name === day.name);
    if (!plan) continue;
    const pes = await db.getAllAsync<{ id: string; exercise_id: string; position: number; swaps: string | null }>(
      'SELECT id, exercise_id, position, swaps FROM program_exercises WHERE day_id = ? AND deleted = 0 ORDER BY position', day.id);
    for (const [i, slot] of plan.slots.entries()) {
      const pe = pes.find(x => x.position === i) ?? pes[i];
      const list = [...new Set([slot.ex, ...slot.opts].map(n => ids.get(n.toLowerCase())).filter((x): x is string => !!x))];
      if (!pe || pe.swaps != null || !list.includes(pe.exercise_id)) continue;
      const others = list.filter(x => x !== pe.exercise_id);
      if (others.length) await db.runAsync('UPDATE program_exercises SET swaps = ?, updated_at = ? WHERE id = ?', JSON.stringify(others), t, pe.id);
    }
  }
}

const SYNCED = ['exercises', 'programs', 'program_days', 'program_exercises', 'sessions', 'session_exercises', 'session_sets', 'weighins'];
/** Notes a changed row in sync_queue; a row changed twice is listed once, with a new number. */
const queueTrigger = (t: string, event: string, key: string, when: string) =>
  `CREATE TRIGGER sync_${t}_${event.toLowerCase()} AFTER ${event} ON ${t} WHEN ${when} BEGIN
     DELETE FROM sync_queue WHERE tbl = '${t}' AND id = NEW.${key};
     INSERT INTO sync_queue (tbl, id, at) VALUES ('${t}', NEW.${key}, NEW.updated_at);
   END;`;

/**
 * Add built-in exercises this phone doesn't have yet. Matched by name, so a custom exercise with the same name is kept as
 * it is. Also run after restoring a backup, which may come from a version with a smaller library.
 */
export async function addMissingLibrary(db: SQLiteDatabase) {
  const have = new Set((await db.getAllAsync<{ name: string }>('SELECT name FROM exercises')).map(r => r.name.trim().toLowerCase()));
  const missing = EXERCISE_LIBRARY.filter(e => !have.has(e.name.toLowerCase()));
  if (missing.length) await insertLibrary(db, missing.map(e => [libraryId(e.name), e]), 'INSERT OR IGNORE', 0);
}

/** Built-in exercises in one statement. */
function insertLibrary(db: SQLiteDatabase, rows: [string, (typeof EXERCISE_LIBRARY)[number]][], verb: string, updatedAt: number) {
  const json = JSON.stringify(rows.map(([id, e]) => [id, e.name, e.muscle, e.equipment, PLATE_EQUIPMENT.has(e.equipment) ? 1 : 0]));
  return db.runAsync(
    `${verb} INTO exercises (id,name,muscle,equipment,is_custom,uses_plates,updated_at)
     SELECT value->>0, value->>1, value->>2, value->>3, 0, value->>4, ? FROM json_each(?)`,
    updatedAt, json,
  );
}

/** Equipment that is loaded with plates: these exercises start with plate drawings switched on. */
export const PLATE_EQUIPMENT = new Set(['barbell', 'smith', 'plate-loaded']);
