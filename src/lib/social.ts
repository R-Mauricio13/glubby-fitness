import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { EXERCISE_LIBRARY, libraryId } from '@/data/exercises';
import { authMessage, useSession } from './auth';
import { readCache, saveCache } from './socialCache';
import { useData } from './store';
import { supabase } from './supabase';
import { linkedUser } from './sync';

/**
 * Follows, the feed and kudos. Unlike workouts these live only on the server (supabase/migrations/0002): the functions
 * there decide who may see what. The last answer of each screen is kept on the phone, to show at once and offline.
 */
export type Person = { id: string; handle: string; avatar?: string | null; private: boolean; state: 'me' | 'none' | 'requested' | 'following' | 'blocked' };
export type Profile = Person & { bio?: string | null; followers: number; following: number; sees: boolean; follows_me: boolean };
export type People = { me: Person; requests: Person[]; following: Person[]; followers: Person[]; blocked: Person[] };
export type Post = {
  user_id: string; id: string; handle: string; avatar?: string | null; name: string; program: string | null; block: number | null; week: number | null;
  finished_at: number; caption: string | null; unit: string; sets: number; volume: number;
  exercises: { id: string; name: string | null; weight: number | null; reps: number }[];
  kudos: number; kudos_by_me: boolean;
};
export type FeedPage = { posts: Post[]; more: boolean; requests: number };

/** Run a server function. */
export async function social<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export function socialMessage(e: unknown) {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  if (code === 'PGRST202' || /bucket not found/i.test(message ?? '')) return 'This isn’t switched on yet on the server.';
  if (code === 'P0002') return 'That’s no longer available.';
  return authMessage(e);
}

/** The signed-in user's id once this phone is linked to the account; null without one, undefined while loading. */
export function useMe() {
  const session = useSession();
  const linked = useData(linkedUser, [session?.user.id]);
  if (session === undefined || linked === undefined) return undefined;
  return session && session.user.id === linked ? linked : null;
}

/**
 * A server function's answer for a screen: the saved one first, then fresh each time the screen is shown (and whenever
 * `version` changes). `update` shows a change before the server confirms it.
 */
export function useSocial<T>(me: string, fn: string, args: Record<string, unknown> = {}, version: unknown = 0) {
  const json = JSON.stringify(args), key = `${me}:${fn}:${json}`;
  const [got, setGot] = useState<{ key: string; data?: T }>(() => ({ key, data: readCache<T>(key) }));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const last = useRef(0);

  const refresh = useCallback(async () => {
    const my = ++last.current;
    setBusy(true);
    try {
      const data = await social<T>(fn, JSON.parse(json) as Record<string, unknown>);
      if (my !== last.current) return;
      saveCache(key, data);
      setGot({ key, data }); setMsg('');
    } catch (e) { if (my === last.current) setMsg(socialMessage(e)); }
    if (my === last.current) setBusy(false);
  }, [fn, json, key]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` only triggers a refresh
  useFocusEffect(useCallback(() => { void Promise.resolve().then(refresh); }, [refresh, version]));

  const update = (change: (d: T) => T) => setGot(g => (g.data === undefined ? g : { ...g, data: change(g.data) }));
  return { data: got.key === key ? got.data : undefined, msg, busy, refresh, update };
}

/* ---------- showing posts ---------- */
const LIBRARY = new Map(EXERCISE_LIBRARY.map(e => [libraryId(e.name), e.name]));
/** The server only knows the names of exercises someone added or edited; the built-in ones are found by id. */
export const exerciseName = (e: Post['exercises'][number]) => e.name ?? LIBRARY.get(e.id) ?? 'Exercise';
