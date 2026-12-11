import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useIsFocused } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getSetting, setSetting } from '@/db/repo';
import { themeOf, type Theme } from '@/theme/themes';
import { recoverPhoto } from './postPhotos';
import { watchReminders } from './reminders';
import { loadRest } from './restTimer';
import { watchSync } from './sync';
import type { Unit } from './util';

export type HomeCardId = 'weigh-trend' | 'quick-weigh' | 'next' | 'streak' | 'movers' | 'friends';
export type HomeCard = { id: HomeCardId; on: boolean };
export const HOME_CARD_INFO: Record<HomeCardId, { name: string; desc: string }> = {
  'weigh-trend': { name: 'Weigh-in trend', desc: 'Chart with 7-day average and week/month change' },
  'quick-weigh': { name: 'Quick weigh-in', desc: "Log today's weight from Home" },
  next: { name: 'Next session', desc: 'Up next in your program, or resume a workout' },
  streak: { name: 'Consistency', desc: 'Calendar of the days you trained, and weeks in a row' },
  movers: { name: 'Strength movers', desc: 'Biggest estimated 1RM gains in 30 days' },
  friends: { name: "Friends' activity", desc: 'Latest workouts from people you follow' },
};
export const DEFAULT_HOME: HomeCard[] = [
  { id: 'weigh-trend', on: true }, { id: 'quick-weigh', on: true }, { id: 'next', on: true },
  { id: 'streak', on: true }, { id: 'movers', on: false }, { id: 'friends', on: false },
];

type Ctx = {
  db: SQLiteDatabase;
  unit: Unit; setUnit: (u: Unit) => void;
  themeId: string; theme: Theme; setTheme: (id: string) => void;
  home: HomeCard[]; setHome: (h: HomeCard[]) => void;
  /** Call after a write: screens re-run their queries (hidden ones when they're shown again). */
  bump: () => void;
  /** Read unit, theme and Home cards again, and refresh the screens: after a restore, a sync or signing out. */
  reload: () => Promise<void>;
};
const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [unit, setUnitS] = useState<Unit>('lb');
  const [themeId, setThemeS] = useState('ice');
  const [home, setHomeS] = useState<HomeCard[]>(DEFAULT_HOME);

  const reload = useCallback(async () => {
    setUnitS(await getSetting<Unit>(db, 'unit', 'lb'));
    setThemeS(await getSetting(db, 'theme', 'ice'));
    const saved = await getSetting<HomeCard[]>(db, 'home', DEFAULT_HOME);
    // keep any card added in a later version
    const ids = new Set(saved.map(c => c.id));
    setHomeS([...saved.filter(c => c.id in HOME_CARD_INFO), ...DEFAULT_HOME.filter(c => !ids.has(c.id))]);
    bumpData();
  }, [db]);

  useEffect(() => {
    (async () => {
      await reload();
      await loadRest(db);
      void recoverPhoto(db).then(bumpData).catch(e => console.log('Photo:', e));
      setReady(true);
    })();
  }, [db, reload]);

  useEffect(() => (ready ? watchReminders(db, subscribe) : undefined), [db, ready]);
  useEffect(() => (ready ? watchSync(db, subscribe, reload) : undefined), [db, ready, reload]);

  // The data version is NOT in this context: a write must not re-render every themed component.
  const value = useMemo<Ctx>(() => ({
    db, unit, themeId, theme: themeOf(themeId), home, bump: bumpData,
    setUnit: u => { setUnitS(u); setSetting(db, 'unit', u).then(bumpData); },
    setTheme: id => { setThemeS(id); setSetting(db, 'theme', id).then(bumpData); },
    setHome: h => { setHomeS(h); setSetting(db, 'home', h).then(bumpData); },
    reload,
  }), [db, unit, themeId, home, reload]);

  if (!ready) return null;
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}
export const useTheme = () => useApp().theme;

/* ---------- data version: a tiny external store, so only useData listens to it ---------- */
let dataVersion = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getVersion = () => dataVersion;
function bumpData() {
  dataVersion++;
  listeners.forEach(l => l());
}

const sameDeps = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/**
 * Runs a query, and re-runs it after any write (bump) or when the deps change.
 * Screens that are mounted but hidden (other tabs, screens under the workout) wait and catch up when shown.
 */
export function useData<T>(fn: (db: SQLiteDatabase) => Promise<T>, deps: unknown[] = []): T | undefined {
  const { db } = useApp();
  const version = useSyncExternalStore(subscribe, getVersion);
  const focused = useIsFocused();
  const [data, setData] = useState<T>();
  const last = useRef<{ v: number; deps: unknown[] } | null>(null);
  const req = useRef(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => {
    if (last.current && last.current.v === version && sameDeps(last.current.deps, deps)) return; // up to date
    if (!focused && last.current) return; // hidden: catch up when shown
    last.current = { v: version, deps };
    const my = ++req.current;
    fn(db).then(d => { if (alive.current && my === req.current) setData(d); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, version, focused, ...deps]);
  return data;
}
