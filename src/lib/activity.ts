import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { social, useMe } from './social';
import { useSyncStatus } from './sync';

/** How many new things happened (comments, kudos, followers) since the list was last opened. Outside React: the tab bar and the feed both show it. */
let count = 0;
const listeners = new Set<() => void>();
const set = (n: number) => { if (n !== count) { count = n; listeners.forEach(f => f()); } };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const useNewActivity = () => useSyncExternalStore(subscribe, () => count, () => 0);

/** The list was opened: everything so far has been seen. */
export async function sawActivity() {
  set(0);
  await social('activity_saw').catch(() => {}); // offline: they simply show as new again
}

/** Keeps the count fresh: when the app opens or comes back, and after each sync. Used once, by the tab bar. */
export function useActivityWatch() {
  const me = useMe();
  const { at } = useSyncStatus();
  useEffect(() => {
    if (!me) { set(0); return; }
    const check = () => { social<number>('activity_count').then(set, () => {}); };
    check();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') check(); });
    return () => sub.remove();
  }, [me, at]);
}
