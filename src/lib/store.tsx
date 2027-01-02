import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useIsFocused } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getSetting, setSetting } from '@/db/repo';
import { fontsOrTimeout } from '@/theme/fonts';
import { parseCustom, themeOf, type CustomTheme, type Theme } from '@/theme/themes';
import { recoverPhoto } from './postPhotos';
import { watchReminders } from './reminders';
import { loadRest } from './restTimer';
import { watchSync } from './sync';
import { unitOr, type Unit } from './units';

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
  /** Body weight and lifting units (an exercise can have its own lifting unit: `exerciseUnit` in units.ts). */
  bodyUnit: Unit; setBodyUnit: (u: Unit) => void;
  liftUnit: Unit; setLiftUnit: (u: Unit) => void;
  /** A preset's id, or 'custom' for Make your own. */
  themeId: string; theme: Theme; setTheme: (id: string) => void;
  /** The saved Make your own theme (kept while a preset is picked). Saving it also switches to it. */
  custom: CustomTheme | null; setCustom: (c: CustomTheme) => void;
  home: HomeCard[]; setHome: (h: HomeCard[]) => void;
  /** Call after a write: screens re-run their queries (hidden ones when they're shown again). */
  bump: () => void;
  /** Read units, theme and Home cards again, and refresh the screens: after a restore, a sync or signing out. */
  reload: () => Promise<void>;
};
const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [bodyUnit, setBodyS] = useState<Unit>('lb');
  const [liftUnit, setLiftS] = useState<Unit>('lb');
  const [themeId, setThemeS] = useState('ice');
  const [custom, setCustomS] = useState<CustomTheme | null>(null);
  const [home, setHomeS] = useState<HomeCard[]>(DEFAULT_HOME);

  const reload = useCallback(async () => {
    // 'unit' alone: from before units per kind, or only ever set by an older app.
    const one = unitOr(await getSetting(db, 'unit', 'lb'), 'lb');
    setBodyS(unitOr(await getSetting(db, 'body_unit', one), one));
    setLiftS(unitOr(await getSetting(db, 'lift_unit', one), one));
    const id = await getSetting<unknown>(db, 'theme', 'ice');
    setThemeS(typeof id === 'string' ? id : 'ice');
    // From another phone through sync: anything malformed means no custom theme (and Ice while 'custom' is picked).
    setCustomS(parseCustom(await getSetting<unknown>(db, 'theme_custom', null)));
    const saved = await getSetting<HomeCard[]>(db, 'home', DEFAULT_HOME);
    // keep any card added in a later version
    const ids = new Set(saved.map(c => c.id));
    setHomeS([...saved.filter(c => c.id in HOME_CARD_INFO), ...DEFAULT_HOME.filter(c => !ids.has(c.id))]);
    bumpData();
  }, [db]);

  useEffect(() => {
    (async () => {
      // The heading font: wait a moment for it so the first screen doesn't change font, but never for long.
      await Promise.all([reload(), fontsOrTimeout(1500)]);
      await loadRest(db);
      void recoverPhoto(db).then(bumpData).catch(e => console.log('Photo:', e));
      setReady(true);
    })();
  }, [db, reload]);

  useEffect(() => (ready ? watchReminders(db, subscribe) : undefined), [db, ready]);
  useEffect(() => (ready ? watchSync(db, subscribe, reload) : undefined), [db, ready, reload]);

  // The data version is NOT in this context: a write must not re-render every themed component.
  const theme = useMemo(() => themeOf(themeId, custom), [themeId, custom]);
  const value = useMemo<Ctx>(() => ({
    db, bodyUnit, liftUnit, themeId, theme, custom, home, bump: bumpData,
    setBodyUnit: u => { setBodyS(u); setSetting(db, 'body_unit', u).then(bumpData); },
    // 'unit' too: what an older app on another phone (0.5.0) reads, and the unit the server shows others your numbers in.
    setLiftUnit: u => { setLiftS(u); Promise.all([setSetting(db, 'lift_unit', u), setSetting(db, 'unit', u)]).then(bumpData); },
    setTheme: id => { setThemeS(id); setSetting(db, 'theme', id).then(bumpData); },
    setCustom: c => {
      setCustomS(c); setThemeS('custom');
      Promise.all([setSetting(db, 'theme_custom', c), setSetting(db, 'theme', 'custom')]).then(bumpData);
    },
    setHome: h => { setHomeS(h); setSetting(db, 'home', h).then(bumpData); },
    reload,
  }), [db, bodyUnit, liftUnit, themeId, theme, custom, home, reload]);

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
