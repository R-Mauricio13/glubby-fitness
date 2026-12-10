import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSetting, setSetting } from '@/db/repo';
import { themeOf, type Theme } from '@/theme/themes';
import type { Unit } from './util';

export type HomeCardId = 'weigh-trend' | 'quick-weigh' | 'next' | 'streak' | 'movers' | 'friends';
export type HomeCard = { id: HomeCardId; on: boolean };
export const HOME_CARD_INFO: Record<HomeCardId, { name: string; desc: string }> = {
  'weigh-trend': { name: 'Weigh-in trend', desc: 'Chart with 7-day average and week/month change' },
  'quick-weigh': { name: 'Quick weigh-in', desc: "Log today's weight from Home" },
  next: { name: 'Next session', desc: 'Up next in your program, or resume a workout' },
  streak: { name: 'Streak and consistency', desc: 'Training days over the last 12 weeks' },
  movers: { name: 'Strength movers', desc: 'Biggest estimated 1RM gains in 30 days' },
  friends: { name: "Friends' activity", desc: 'Latest posts from people you follow (phase 2)' },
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
  version: number; bump: () => void;
};
const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [unit, setUnitS] = useState<Unit>('lb');
  const [themeId, setThemeS] = useState('ice');
  const [home, setHomeS] = useState<HomeCard[]>(DEFAULT_HOME);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    (async () => {
      setUnitS(await getSetting<Unit>(db, 'unit', 'lb'));
      setThemeS(await getSetting(db, 'theme', 'ice'));
      const saved = await getSetting<HomeCard[]>(db, 'home', DEFAULT_HOME);
      // keep any card added in a later version
      const ids = new Set(saved.map(c => c.id));
      setHomeS([...saved.filter(c => c.id in HOME_CARD_INFO), ...DEFAULT_HOME.filter(c => !ids.has(c.id))]);
      setReady(true);
    })();
  }, [db]);

  const bump = useCallback(() => setVersion(v => v + 1), []);
  const value = useMemo<Ctx>(() => ({
    db, unit, themeId, theme: themeOf(themeId), home, version, bump,
    setUnit: u => { setUnitS(u); setSetting(db, 'unit', u); },
    setTheme: id => { setThemeS(id); setSetting(db, 'theme', id); },
    setHome: h => { setHomeS(h); setSetting(db, 'home', h); },
  }), [db, unit, themeId, home, version, bump]);

  if (!ready) return null;
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}
export const useTheme = () => useApp().theme;

/** Runs a query and re-runs it whenever any screen writes (bump) or the deps change. */
export function useData<T>(fn: (db: SQLiteDatabase) => Promise<T>, deps: unknown[] = []): T | undefined {
  const { db, version } = useApp();
  const [data, setData] = useState<T>();
  useEffect(() => {
    let live = true;
    fn(db).then(d => { if (live) setData(d); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, version, ...deps]);
  return data;
}
