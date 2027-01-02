import type { SQLiteDatabase } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { getSetting, setSetting } from '@/db/repo';
import { addMissingLibrary, fillRJSwaps, legacyUnit, PLATE_EQUIPMENT, SYNCED_SETTINGS } from '@/db/schema';
import { removePhotos } from './photos';
import { photosWaiting, sendPhotos, tidyPhotos } from './postPhotos';
import { stopRest } from './restTimer';
import { clearSocial } from './socialCache';
import { supabase } from './supabase';

/**
 * Keeps this phone and the account the same. The phone's database stays the source of truth while you use the app:
 * triggers (schema.ts, v4) note every changed row in `sync_queue`; a sync sends those rows, then fetches whatever changed
 * on the server since last time. Latest edit wins per row. Server side: supabase/migrations.
 */
const TABLES = ['exercises', 'machines', 'programs', 'program_days', 'program_exercises', 'sessions', 'session_exercises', 'session_sets', 'weighins'] as const;
type Table = (typeof TABLES)[number] | 'settings';
type Row = Record<string, string | number | null>;
const isTable = (t: string): t is Table => t === 'settings' || (TABLES as readonly string[]).includes(t);

/** The account this phone's data belongs to, and how far it has read the server's changes. */
type Link = { userId: string; cursor: number };
const getLink = (db: SQLiteDatabase) => getSetting<Link | null>(db, 'sync', null);

/* ---------- status, for Profile ---------- */
export type SyncStatus = { state: 'idle' | 'syncing' | 'offline' | 'error' | 'login'; at: number | null };
let status: SyncStatus = { state: 'idle', at: null };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getStatus = () => status;
const setStatus = (s: Partial<SyncStatus>) => { status = { ...status, ...s }; listeners.forEach(l => l()); };
export const useSyncStatus = () => useSyncExternalStore(subscribe, getStatus);

/* ---------- one thing at a time ---------- */
let queue: Promise<unknown> = Promise.resolve();
/** Also used by imports, so a sync never runs halfway through one. */
export function alone<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

/* ---------- sending and fetching ---------- */
const BATCH = 400;

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

async function push(db: SQLiteDatabase) {
  let changed = false;
  for (;;) {
    const waiting = await db.getAllAsync<{ n: number; tbl: string; id: string }>('SELECT n, tbl, id FROM sync_queue ORDER BY n LIMIT ?', BATCH);
    if (!waiting.length) return changed;
    const changes: Partial<Record<Table, Row[]>> = {};
    for (const t of new Set(waiting.map(w => w.tbl))) {
      if (!isTable(t)) continue;
      const ids = JSON.stringify(waiting.filter(w => w.tbl === t).map(w => w.id));
      changes[t] = t === 'settings'
        ? await db.getAllAsync<Row>('SELECT key AS id, value, updated_at, 0 AS deleted FROM settings WHERE key IN (SELECT value FROM json_each(?))', ids)
        : await db.getAllAsync<Row>(`SELECT * FROM ${t} WHERE id IN (SELECT value FROM json_each(?))`, ids);
    }
    const newer = await call<Partial<Record<Table, Row[]>>>('sync_push', { changes });
    // A row edited again meanwhile has a new `n`, so it stays in line.
    await db.runAsync('DELETE FROM sync_queue WHERE n IN (SELECT value FROM json_each(?))', JSON.stringify(waiting.map(w => w.n)));
    const rows = Object.entries(newer).flatMap(([t, rs]) => (rs ?? []).map(r => ({ t, r })));
    if (rows.length) { await apply(db, rows); changed = true; }
  }
}

async function pull(db: SQLiteDatabase, link: Link) {
  let changed = false;
  // From the start (a new link, or after an update that added columns): a row as new as this phone's copy still counts,
  // so columns an older version couldn't keep fill in. Whatever this phone changed was sent just before.
  const refill = link.cursor === 0;
  for (;;) {
    const { rows, cursor, more } = await call<{ rows: { t: string; r: Row }[]; cursor: number; more: boolean }>('sync_pull', { after: link.cursor, page: 1000 });
    if (await apply(db, rows, refill)) changed = true;
    link = { ...link, cursor };
    await setSetting(db, 'sync', link);
    if (!more) return changed;
  }
}

const UNIT_TABLES = new Set<string>(['session_sets', 'weighins']);
const columns = new Map<string, Set<string>>();
async function columnsOf(db: SQLiteDatabase, t: Table) {
  let c = columns.get(t);
  if (!c) columns.set(t, c = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map(x => x.name)));
  return c;
}

/**
 * Save rows from the server, unless this phone has a later edit. True if anything changed. One statement per table rather
 * than a transaction: the app shares this connection, and someone may be starting a workout at the same moment.
 */
async function apply(db: SQLiteDatabase, rows: { t: string; r: Row }[], refill = false) {
  let changed = 0;
  for (const t of new Set(rows.map(x => x.t))) {
    if (!isTable(t)) continue; // from a newer version of the app
    const mine = rows.filter(x => x.t === t).map(x => x.r), json = JSON.stringify(mine);
    const key = t === 'settings' ? 'key' : 'id';
    const known = await columnsOf(db, t);
    const pairs = Object.keys(mine[0]).map(c => [`json_extract(value, '$.${c}')`, c === 'id' ? key : c]).filter(([, c]) => known.has(c) && !(c === 'unit' && UNIT_TABLES.has(t)));
    // A set or weigh-in from an older app (or a server before 0013) doesn't say its unit: it was typed in the one unit there was.
    if (UNIT_TABLES.has(t) && known.has('unit')) pairs.push([`COALESCE(json_extract(value, '$.unit'), '${await legacyUnit(db)}')`, 'unit']);
    const done = await db.runAsync(
      `INSERT INTO ${t} (${pairs.map(([, c]) => c).join(',')}) SELECT ${pairs.map(([from]) => from).join(',')} FROM json_each(?) WHERE true
       ON CONFLICT(${key}) DO UPDATE SET ${pairs.filter(([, c]) => c !== key).map(([, c]) => `${c} = excluded.${c}`).join(', ')}
       WHERE excluded.updated_at ${refill ? '>=' : '>'} ${t}.updated_at`, json);
    changed += done.changes;
    // Saving them put them in line to be sent: take them out, unless the phone changed one again since.
    await db.runAsync(
      `DELETE FROM sync_queue WHERE tbl = ? AND EXISTS (SELECT 1 FROM json_each(?) WHERE json_extract(value, '$.id') = sync_queue.id AND json_extract(value, '$.updated_at') = sync_queue.at)`, t, json);
  }
  if (!changed) return false;
  // Two phones can each have made a different program active: the latest choice stays.
  await db.runAsync(
    `UPDATE programs SET active = 0, updated_at = ? WHERE active = 1 AND deleted = 0
       AND id != (SELECT id FROM programs WHERE active = 1 AND deleted = 0 ORDER BY updated_at DESC, id LIMIT 1)`, Date.now());
  return true;
}

let onChange: () => void = () => {}; // refresh the screens, after rows arrived

const isOffline = (e: unknown) => {
  const { message = '', status: code } = (e ?? {}) as { message?: string; status?: number };
  return code === 0 || /network|fetch|timed? ?out|abort/i.test(message);
};

async function run(db: SQLiteDatabase) {
  const link = await getLink(db);
  if (!supabase || !link) return false;
  setStatus({ state: 'syncing' });
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error && isOffline(error)) throw error;
    if (data.session?.user.id !== link.userId) { setStatus({ state: 'login' }); return false; }
    const had = (await pendingChanges(db)) > 0;
    const sent = await push(db);
    const got = await pull(db, link);
    if (got) await fillRJSwaps(db); // an RJ Program that arrived from a phone with an older version
    if (await pendingChanges(db)) await push(db); // fetching can settle something, like which program is active
    const photos = await syncPhotos(db, link.userId, had);
    setStatus({ state: 'idle', at: Date.now() });
    if (sent || got || photos) onChange();
    return true;
  } catch (e) {
    console.log('Sync stopped:', e);
    setStatus({ state: isOffline(e) ? 'offline' : 'error' });
    return false;
  }
}

/** Photos go last. A problem with one (other than no signal) doesn't count against the sync: it's tried again next time. */
async function syncPhotos(db: SQLiteDatabase, me: string, edited: boolean) {
  try {
    const done = await sendPhotos(db, me);
    if (edited) await tidyPhotos(); // a workout may have been deleted or taken off the feed
    return done;
  } catch (e) {
    if (isOffline(e)) throw e;
    console.log('Photos stopped:', e);
    return false;
  }
}

/** Sync now. False when it couldn't finish (no signal, or signed out). */
export const syncNow = (db: SQLiteDatabase) => alone(() => run(db));

/** Sync on start, when the app comes back, and a few seconds after any write. */
export function watchSync(db: SQLiteDatabase, onWrite: (l: () => void) => () => void, refresh: () => void) {
  if (!supabase) return () => {};
  let t: ReturnType<typeof setTimeout> | undefined;
  const soon = (ms: number) => { clearTimeout(t); t = setTimeout(() => { void syncNow(db); }, ms); };
  onChange = refresh;
  soon(500);
  const off = onWrite(() => soon(4000));
  const app = AppState.addEventListener('change', s => { if (s === 'active') soon(500); });
  // No signal: try again every minute while the app is open.
  const retry = setInterval(() => { if (status.state === 'offline' || status.state === 'error') soon(0); }, 60e3);
  return () => { clearTimeout(t); clearInterval(retry); off(); app.remove(); };
}

/* ---------- joining and leaving an account ---------- */
export type AccountSummary = { programs: number; workouts: number; weighins: number };
export const accountSummary = () => call<AccountSummary>('account_summary');
export const phoneSummary = async (db: SQLiteDatabase) => (await db.getFirstAsync<AccountSummary>(
  `SELECT (SELECT COUNT(*) FROM programs WHERE deleted = 0) AS programs,
     (SELECT COUNT(*) FROM sessions WHERE deleted = 0 AND finished_at IS NOT NULL) AS workouts,
     (SELECT COUNT(*) FROM weighins WHERE deleted = 0) AS weighins`))!;
export const isEmpty = (s: AccountSummary) => !s.programs && !s.workouts && !s.weighins;
/** "6 workouts, 1 program and 9 weigh-ins" */
export function summaryText(s: AccountSummary) {
  const parts = ([[s.workouts, 'workout'], [s.programs, 'program'], [s.weighins, 'weigh-in']] as const)
    .filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? 'nothing';
}
/** Pick the word that agrees with summaryText: `one` when it names a single thing ("1 program"). */
export const agree = (s: AccountSummary, one: string, many: string) => s.programs + s.workouts + s.weighins === 1 ? one : many;

export const linkedUser = async (db: SQLiteDatabase) => (await getLink(db))?.userId ?? null;
export const pendingChanges = async (db: SQLiteDatabase) => (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_queue'))?.n ?? 0;

/** The same, plus photos: what signing out now would lose. */
export const unsent = async (db: SQLiteDatabase) => (await pendingChanges(db)) + (await photosWaiting(db));

/**
 * Tie this phone to the signed-in account. `combine` sends everything on the phone and fetches the rest; `account`
 * replaces what's on the phone with the account's data.
 */
export const joinAccount = (db: SQLiteDatabase, userId: string, how: 'combine' | 'account') => alone(async () => {
  if (how === 'account') await clearPhone(db);
  else
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM sync_queue');
      // Built-in exercises nobody touched (updated_at = 0) are on every phone already.
      for (const t of TABLES) await db.runAsync(`INSERT INTO sync_queue (tbl, id, at) SELECT '${t}', id, updated_at FROM ${t} WHERE updated_at > 0`);
      await db.runAsync("INSERT INTO sync_queue (tbl, id, at) SELECT 'settings', key, updated_at FROM settings WHERE key IN (SELECT value FROM json_each(?))", JSON.stringify(SYNCED_SETTINGS));
    });
  await setSetting(db, 'sync', { userId, cursor: 0 } satisfies Link);
  return run(db);
});

/** Empty this phone: back to a fresh install, apart from settings that belong to the phone itself. */
async function clearPhone(db: SQLiteDatabase, keepSettings = false) {
  stopRest(db);
  await db.withTransactionAsync(async () => {
    for (const t of TABLES) await db.runAsync(`DELETE FROM ${t}`);
    if (!keepSettings) await db.runAsync('DELETE FROM settings WHERE key IN (SELECT value FROM json_each(?))', JSON.stringify([...SYNCED_SETTINGS, 'sync', 'handle']));
    await addMissingLibrary(db);
    await db.runAsync('DELETE FROM photo_queue');
    await db.runAsync('DELETE FROM sync_queue');
  });
}

// Erased rows stay as empty "deleted" markers, so the account's other phones drop theirs too.
const BLANK: Record<(typeof TABLES)[number], string> = {
  exercises: "name = '', cue = NULL, note = NULL, plate_setup = NULL, rest_seconds = NULL, unit = NULL, cardio = NULL",
  machines: "name = '', note = NULL, plate_setup = NULL, unit = NULL",
  programs: "name = '', notes = NULL, source = NULL, active = 0", program_days: "name = '', source = NULL", program_exercises: 'cue = NULL, swaps = NULL',
  sessions: "name = '', caption = NULL, started_at = 0, finished_at = NULL", session_exercises: 'position = 0, note = NULL, machine_id = NULL',
  session_sets: 'weight = NULL, reps = NULL, data = NULL', weighins: 'ts = 0, weight = 0',
};

/**
 * Erase every program, workout, weigh-in, custom exercise and exercise note, but keep the account, units, theme and Home.
 * Signed in, it needs a connection: it first fetches what other phones added, so nothing is missed. False when it couldn't.
 */
export const eraseData = (db: SQLiteDatabase) => alone(async () => {
  if (!(await getLink(db))) { await clearPhone(db, true); return true; }
  if (!(await run(db))) return false;
  stopRest(db);
  const now = Date.now(), plates = [...PLATE_EQUIPMENT].map(e => `'${e}'`).join(', ');
  await db.withTransactionAsync(async () => {
    for (const t of TABLES)
      await db.runAsync(`UPDATE ${t} SET ${BLANK[t]}, deleted = 1, updated_at = MAX(updated_at + 1, ?)${t === 'exercises' ? ' WHERE is_custom = 1' : ''}`, now);
    await db.runAsync(
      `UPDATE exercises SET cue = NULL, note = NULL, plate_setup = NULL, rest_seconds = NULL, unit = '', cardio = NULL, uses_plates = (equipment IN (${plates})),
         updated_at = MAX(updated_at + 1, ?) WHERE is_custom = 0 AND updated_at > 0`, now);
    await addMissingLibrary(db);
  });
  await run(db); // if the signal just dropped, the rest goes out with the next sync
  return true;
});

/** Sign out and remove the account's data from the phone. Sync first: whatever wasn't sent is lost. */
export const leaveAccount = (db: SQLiteDatabase) => alone(async () => {
  await clearPhone(db);
  setStatus({ state: 'idle', at: null });
  clearSocial();
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
});

/** Delete the account and its data on the server, then empty the phone. */
export const deleteAccount = (db: SQLiteDatabase) => alone(async () => {
  const { data } = await supabase!.auth.getSession();
  if (data.session) await removePhotos(data.session.user.id);
  await call('delete_account');
  await clearPhone(db);
  setStatus({ state: 'idle', at: null });
  clearSocial();
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
});
