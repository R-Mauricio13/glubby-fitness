import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Share } from 'react-native';
import { EXERCISE_LIBRARY, libraryId } from '@/data/exercises';
import { authMessage, useSession } from './auth';
import type { SQLiteDatabase } from 'expo-sqlite';
import { shareSession, stopSharing } from '@/db/repo';
import { dropMissingPhoto, type PostPhoto } from './postPhotos';
import { readCache, saveCache } from './socialCache';
import { useData } from './store';
import { supabase } from './supabase';
import { alone, linkedUser, syncNow } from './sync';
import type { SharedProgram, Weighin } from '@/db/repo';
import { cardioConfig, MAX_SEGMENTS, showCardio, type CardioShown, type Dist } from './cardio';
import { convert, liftIn, unitOr, type Unit } from './units';
import { fw } from './util';

/**
 * Follows, the feed and kudos. Unlike workouts these live only on the server (supabase/migrations/0002): the functions
 * there decide who may see what. The last answer of each screen is kept on the phone, to show at once and offline.
 */
export type Person = { id: string; handle: string; avatar?: string | null; private: boolean; state: 'me' | 'none' | 'requested' | 'following' | 'blocked' };
export type Profile = Person & { bio?: string | null; followers: number; following: number; sees: boolean; follows_me: boolean;
  // From 0004 on. `weighins`: you may see theirs; on your own profile, whether followers see yours.
  weighins?: boolean; unit?: Unit;
  /** For the admin, on their own profile: how much is waiting for review. */ reviews?: number | null };
export type People = { me: Person; requests: Person[]; following: Person[]; followers: Person[]; blocked: Person[] };
type Best = { weight: number | null; reps: number };
/** The best set, and since 0004 every set ([weight, reps]) and the best set the last time they did this exercise. */
export type PostExercise = Best & { id: string; name: string | null; all?: [number | null, number][]; last?: (Best & { t: number }) | null; /** 0015 on: its place in the workout. */ pos?: number } & Machined;
/**
 * From 0015 on: a cardio exercise in a post. `fields`: its owner's field settings (null: the defaults); `segs`: each
 * segment's numbers as the owner's phone stored them. Written on someone else's phone: `postCardio` checks them.
 */
export type PostCardio = { id: string; name: string | null; fields?: string | null; segs?: unknown; pos?: number } & Machined;
/** From 0012 on: the machine it was done on (null: none, or a server before 0012). `last` is then that machine's. */
type Machined = { machine_id?: string | null; machine?: string | null };
export type Post = {
  user_id: string; id: string; handle: string; avatar?: string | null; name: string; program: string | null; block: number | null; week: number | null;
  /** Every weight in it is in `unit`, its owner's lifting unit (the server converts each set from the unit it was typed in). */
  finished_at: number; caption: string | null; unit: Unit; sets: number; volume: number;
  exercises: PostExercise[];
  /** From 0015 on. */ cardio?: PostCardio[];
  kudos: number; kudos_by_me: boolean;
  /** From 0005 on. */ comments?: number; comments_off?: boolean;
  /** From 0006 on; null without one. */ photo?: PostPhoto | null;
};
export type FeedPage = { posts: Post[]; more: boolean; requests: number };

/* ---------- profile link (0008) ---------- */
export type PublicSwitches = { highlights: boolean; weighins: boolean; program: boolean };
export type ProgramsFor = 'followers' | 'anyone';
export type PublicPin = { id: string; name: string | null; series: { t: number; w: number; r: number }[] };
/**
 * What anyone with someone's link sees, without an account (`public_profile`). Null parts are switched off. On your own
 * (`mine`) the headline and pins come back while switched off too, for the settings, with `switches`.
 */
export type PublicProfile = {
  /** `unit`: what its numbers are in, their lifting unit. `body_unit` (0013 on): their body-weight unit, for the web page. */
  id: string; handle: string; private: boolean; avatar: string | null; bio: string | null; unit: Unit; body_unit?: Unit; mine: boolean;
  switches: PublicSwitches | null; headline: string | null; pins: PublicPin[] | null; weighins: Weighin[] | null;
  /** The current program, all a server before 0010 sends. */
  program: { name: string; days: { name: string; exercises: { id: string; name: string | null; scheme: string }[] }[] } | null;
  /** From 0010 on: every program they show, the current one first. */ programs?: SharedProgram[] | null;
  /** From 0010 on, on your own: which programs are ticked, whether cues and swap lists show, and which the admin removed. */
  /** From 0011 on, on your own: who sees the ticked ones. */ programs_for?: ProgramsFor | null;
  shared?: string[] | null; details?: boolean | null; removed?: string[] | null;
};
export const profileLink = (handle: string) => `https://r-mauricio13.github.io/glubby-fitness/?u=${handle}`;
/** Open the share sheet with someone's profile link. */
export const shareProfile = (handle: string, mine: boolean) =>
  Share.share({ message: `${mine ? 'Follow me' : `@${handle}`} on Glubby Fitness: ${profileLink(handle)}` }).catch(() => {});

/** Run a server function. */
export async function social<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export function socialMessage(e: unknown) {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  if (code === 'PGRST202' || /bucket not found/i.test(message ?? '')) return 'This isn’t switched on yet on the server.';
  if (code === '54000') return 'That’s a lot of comments. Try again in a few minutes.';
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

/** Where the last answer of a server function is kept on the phone. */
export const socialKey = (me: string, fn: string, args: Record<string, unknown>) => `${me}:${fn}:${JSON.stringify(args)}`;

/**
 * A server function's answer for a screen: the saved one first, then fresh each time the screen is shown (and whenever
 * `version` changes). `update` shows a change before the server confirms it.
 */
export function useSocial<T>(me: string, fn: string, args: Record<string, unknown> = {}, version: unknown = 0) {
  const json = JSON.stringify(args), key = socialKey(me, fn, args);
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
/** The server only knows the names of exercises someone added or edited; the built-in ones are found by id. "Leg press · Cybex" with a machine. */
export const exerciseName = (e: { id: string; name: string | null } & Machined) =>
  `${e.name ?? LIBRARY.get(e.id) ?? 'Exercise'}${e.machine ? ` · ${e.machine}` : ''}`;

/** A post's cardio exercises, totalled in `du`; ones without numbers drop out. */
export const postCardio = (list: PostCardio[] | undefined, du: Dist): CardioShown[] => (Array.isArray(list) ? list.slice(0, 60) : []).flatMap(c => {
  const name = exerciseName(c);
  const rows = (Array.isArray(c.segs) ? c.segs.slice(0, MAX_SEGMENTS) : []).map(x => ({ data: typeof x === 'string' ? x : null }));
  const shown = showCardio({ id: String(c.id), machine_id: c.machine_id ?? null, name, pos: typeof c.pos === 'number' ? c.pos : undefined },
    cardioConfig({ name: c.name ?? LIBRARY.get(c.id) ?? '', cardio: typeof c.fields === 'string' ? c.fields : null }), rows, du);
  return shown ? [shown] : [];
});

/** Someone's lifts (`lifts`): each exercise, and from 0012 on how often it was done on each machine (`id` null: without one). */
export type FriendLift = { id: string; name: string | null; n: number; machines?: { id: string | null; name: string | null; n: number }[] };

/**
 * How the best set compares with last time. More weight counts as better whatever happened to the reps; at the same
 * weight more reps do. Anything else is neutral, never marked as bad. Null the first time.
 */
export function sinceLast({ weight, reps, last }: PostExercise, unit: Unit): { better: boolean; text: string } | null {
  if (!last) return null;
  const w = Math.round(((weight ?? 0) - (last.weight ?? 0)) * 100) / 100, r = Math.round((reps - last.reps) * 100) / 100;
  const by = (n: number, what: string) => ({ better: n > 0, text: `${n > 0 ? '+' : '−'}${fw(Math.abs(n))} ${what}` });
  return w ? by(w, unit) : r ? by(r, Math.abs(r) === 1 ? 'rep' : 'reps') : { better: false, text: 'Same' };
}

/** A post in the viewer's lifting unit: weights rounded for showing, volume exact. */
export function postIn(p: Post, to: Unit): Post {
  const from = unitOr(p.unit, 'lb');
  if (from === to) return p;
  const w = (x: number | null) => liftIn(x, from, to);
  return {
    ...p, unit: to, volume: convert(p.volume, from, to),
    exercises: p.exercises.map(e => ({
      ...e, weight: w(e.weight), all: e.all?.map(([x, r]) => [w(x), r] as [number | null, number]), last: e.last && { ...e.last, weight: w(e.last.weight) },
    })),
  };
}

/* ---------- putting a workout back on the feed ---------- */
/**
 * Share a finished workout again (or for the first time). 'posted' once the server shows it; 'later' without a connection
 * (it posts with the next sync); 'refused' when the server won't show it (from before you joined, or taken down after a
 * report), and then it's off again on the phone too.
 */
export async function putOnFeed(db: SQLiteDatabase, me: string, id: string): Promise<'posted' | 'later' | 'refused'> {
  await shareSession(db, id);
  if (!(await syncNow(db))) return 'later';
  const args = { whose: 'post', person_id: me, only_post: id };
  let page: FeedPage;
  try { page = await social<FeedPage>('feed', args); } catch { return 'later'; }
  const post = page.posts[0];
  if (!post) { await stopSharing(db, id); void syncNow(db); return 'refused'; }
  if (post.photo) {
    const photo = post.photo;
    try { await alone(() => dropMissingPhoto(db, id, photo)); } catch {}
  }
  return 'posted';
}
