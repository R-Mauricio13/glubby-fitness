import type { SQLiteDatabase } from 'expo-sqlite';
import { EXERCISE_LIBRARY } from '@/data/exercises';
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
    await db.withTransactionAsync(async () => {
      for (const e of EXERCISE_LIBRARY) {
        await db.runAsync(
          'INSERT INTO exercises (id,name,muscle,equipment,is_custom,uses_plates,updated_at) VALUES (?,?,?,?,0,?,?)',
          uid(), e.name, e.muscle, e.equipment, PLATE_EQUIPMENT.has(e.equipment) ? 1 : 0, now,
        );
      }
    });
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
}

/**
 * Add built-in exercises this phone doesn't have yet. Matched by name, so a custom exercise with the same name is kept as
 * it is. Also run after restoring a backup, which may come from a version with a smaller library.
 */
export async function addMissingLibrary(db: SQLiteDatabase) {
  const have = new Set((await db.getAllAsync<{ name: string }>('SELECT name FROM exercises')).map(r => r.name.trim().toLowerCase()));
  const now = Date.now();
  for (const e of EXERCISE_LIBRARY)
    if (!have.has(e.name.toLowerCase()))
      await db.runAsync(
        'INSERT INTO exercises (id,name,muscle,equipment,is_custom,uses_plates,updated_at) VALUES (?,?,?,?,0,?,?)',
        uid(), e.name, e.muscle, e.equipment, PLATE_EQUIPMENT.has(e.equipment) ? 1 : 0, now,
      );
}

/** Equipment that is loaded with plates: these exercises start with plate drawings switched on. */
export const PLATE_EQUIPMENT = new Set(['barbell', 'smith', 'plate-loaded']);
