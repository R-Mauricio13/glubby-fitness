import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { deleteWorkout, offFeed, stopSharing } from '@/db/repo';
import { distFor, fmtDuration, type CardioShown } from '@/lib/cardio';
import { photoUrl } from '@/lib/photos';
import { ownPhoto, removePostPhoto } from '@/lib/postPhotos';
import { exerciseName, postCardio, postIn, sinceLast, social, socialKey, socialMessage, useSocial, type FeedPage, type Person, type Post, type PostExercise } from '@/lib/social';
import { saveCache } from '@/lib/socialCache';
import { useApp, useData } from '@/lib/store';
import { alone, syncNow } from '@/lib/sync';
import type { Unit } from '@/lib/units';
import { ago, fmtDate, fw } from '@/lib/util';
import { alpha } from '@/theme/themes';
import { IconComment, IconHeart, IconMore } from './icons';
import { PhotoField, PhotoImage } from './PostPhoto';
import { ReportSheet } from './ReportSheet';
import { Btn, Card, ConfirmBtn, NUM, Row, Rows, Sheet, Toggle, Txt } from './ui';

const SHOWN = 4; // exercises before "+ 3 more"
export const openPerson = (id: string, handle: string) => router.push({ pathname: '/person/[id]', params: { id, handle } });
/** Open one workout. With the whole post (and who's looking) it shows at once, also offline. */
export const openPost = (p: Post | { user_id: string; id: string }, me?: string) => {
  if (me && 'exercises' in p) saveCache(socialKey(me, 'feed', { whose: 'post', person_id: p.user_id, only_post: p.id }), { posts: [p], more: false, requests: 0 });
  router.push({ pathname: '/post/[id]', params: { id: p.id, owner: p.user_id } });
};

/** Posts from one source, with "Show more". `feed` is the first page, loaded by the screen so it can refresh it. */
export function PostList({ me, feed, whose, personId }: {
  me: string; feed: ReturnType<typeof useSocial<FeedPage>>; whose: 'all' | 'person'; personId?: string;
}) {
  const { data, update } = feed;
  // Later pages belong to the first page they were loaded after; a refresh starts over.
  const [older, setOlder] = useState<{ after: number; posts: Post[]; more: boolean } | null>(null);
  // Your own posts you deleted or took off the feed here go at once, also before the server hears of it.
  const ids = [...(data?.posts ?? []), ...(older?.posts ?? [])].filter(p => p.user_id === me).map(p => p.id);
  const gone = useData(d => offFeed(d, ids), [ids.join()]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!data) return null;
  const end = data.posts.at(-1)?.finished_at ?? 0;
  const extra = older?.after === end ? older : null;
  const posts = (extra ? [...data.posts, ...extra.posts] : data.posts).filter(p => p.user_id !== me || !gone?.has(p.id));

  const change = (p: Post, to: Partial<Post> | null) => {
    const swap = (l: Post[]) => l.flatMap(x => (x.id !== p.id || x.user_id !== p.user_id ? [x] : to ? [{ ...x, ...to }] : []));
    update(d => ({ ...d, posts: swap(d.posts) }));
    setOlder(o => (o ? { ...o, posts: swap(o.posts) } : o));
  };
  const showMore = async () => {
    setBusy(true); setMsg('');
    try {
      const p = await social<FeedPage>('feed', { whose, person_id: personId ?? null, older_than: posts.at(-1)!.finished_at });
      setOlder({ after: end, posts: [...(extra?.posts ?? []), ...p.posts], more: p.more });
    } catch (e) { setMsg(socialMessage(e)); }
    setBusy(false);
  };

  return (
    <>
      {posts.map(p => <PostCard key={`${p.user_id}:${p.id}`} me={me} post={p} onChange={to => change(p, to)} link={whose !== 'person'} />)}
      {(extra ?? data).more ? <Btn title={busy ? 'Loading…' : 'Show more'} disabled={busy} onPress={showMore} /> : null}
      {msg ? <Txt k="mute">{msg}</Txt> : null}
    </>
  );
}

/** One post. In lists it's a summary that opens the whole workout; `full` is that whole workout. `onChange(null)`: it's gone. */
export function PostCard({ me, post, link, full, onChange }: {
  me: string; post: Post; /** The name opens their profile. */ link?: boolean; full?: boolean; onChange: (to: Partial<Post> | null) => void;
}) {
  const { db, bump, liftUnit, theme: t } = useApp();
  const p = postIn(post, liftUnit); // in the viewer's units
  const mine = p.user_id === me;
  // Your own lifts are in Progress, a friend's on their profile.
  const openLift = (lift: string, machine?: string | null) => (mine ? router.navigate({ pathname: '/progress', params: { lift, machine: machine ?? '', at: String(Date.now()) } })
    : router.push({ pathname: '/person/[id]', params: { id: p.user_id, handle: p.handle, lift, machine: machine ?? '' } }));
  const newer = useData(async d => (mine ? ownPhoto(d, p.id) : null), [mine, p.id]);
  const photo = newer ?? p.photo ?? null;
  const [sheet, setSheet] = useState<'kudos' | 'mine' | 'report' | null>(null);
  const [now] = useState(() => Date.now());
  const where = [p.program, p.block != null && p.week != null ? `block ${p.block}, week ${p.week}` : null].filter(Boolean).join(' · ');
  const cardio = postCardio(p.cardio, distFor(liftUnit)); // in the viewer's distance unit
  const rows = inOrder(p.exercises, cardio);
  const cardioTime = cardio.reduce((a, c) => a + c.time, 0);
  const openCardio = mine ? (id: string) => router.navigate({ pathname: '/progress', params: { cardio: id, at: String(Date.now()) } }) : undefined;

  const give = async () => {
    const on = !p.kudos_by_me;
    onChange({ kudos_by_me: on, kudos: p.kudos + (on ? 1 : -1) });
    try { onChange({ kudos: await social<number>('set_kudos', { post_owner: p.user_id, post_id: p.id, give: on }) }); }
    catch { onChange({ kudos_by_me: p.kudos_by_me, kudos: p.kudos }); }
  };

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable disabled={!link} onPress={() => openPerson(p.user_id, p.handle)} accessibilityRole={link ? 'button' : undefined}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minHeight: 40 }}>
          <Avatar handle={p.handle} photo={p.avatar} />
          <View style={{ flex: 1 }}><Txt style={{ fontWeight: '600' }} numberOfLines={1}>@{p.handle}</Txt><Txt k="small">{ago(p.finished_at, now)}</Txt></View>
        </Pressable>
        {mine ? <Btn small kind="ghost" title="Edit" onPress={() => setSheet('mine')} /> : p.comments == null ? null : (
          <Pressable onPress={() => setSheet('report')} accessibilityRole="button" accessibilityLabel="Report this post" style={{ width: 40, height: 40, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}>
            <IconMore color={t.mute} size={20} />
          </Pressable>
        )}
      </Row>
      <Pressable disabled={full} onPress={() => openPost(p, me)} accessibilityRole={full ? undefined : 'button'} accessibilityHint={full ? undefined : 'Shows every set and the comments'}
        style={({ pressed }) => ({ gap: 10, opacity: pressed ? 0.7 : 1 })}>
        <View>
          <Txt k="h3">{p.name}</Txt>
          {where ? <Txt k="small">{where}</Txt> : null}
        </View>
        {p.caption ? <Txt>{p.caption}</Txt> : null}
        {photo ? <PhotoImage photo={photo} full={full} label={`Photo from @${p.handle}`} /> : null}
        {photo && 'data' in photo ? <Txt k="small">Your photo is uploaded when there’s a connection.</Txt> : null}
        {rows.length && !full ? (
          <View style={{ gap: 6 }}>
            {rows.slice(0, SHOWN).map((r, i) => (r.kind === 'cardio' ? (
              <View key={i} style={{ gap: 2 }}>
                <Txt style={{ fontSize: 15 }} numberOfLines={1}>{r.c.name}</Txt>
                <Txt k="mute" num numberOfLines={1}>{r.c.line}</Txt>
              </View>
            ) : (
              <Row key={i} gap={10}>
                <Txt style={{ flex: 1, fontSize: 15 }} numberOfLines={1}>{exerciseName(r.e)}</Txt>
                <Txt k="mute" num>{setText(r.e.weight, r.e.reps)}</Txt>
                <View style={{ width: 68, alignItems: 'flex-end' }}><Change e={r.e} unit={p.unit} /></View>
              </Row>
            )))}
            <Text style={{ color: t.acc, fontSize: 14, fontWeight: '500', paddingTop: 4 }}>
              {rows.length > SHOWN ? `+ ${rows.length - SHOWN} more · see every set` : 'See every set'}
            </Text>
          </View>
        ) : null}
      </Pressable>
      {full ? <EverySet exercises={p.exercises} cardio={cardio} unit={p.unit} onLift={openLift} onCardio={openCardio} /> : null}
      {/* The heart's tap area is bigger than the heart: pull it out so the heart lines up with the card's edges. */}
      <Row style={{ justifyContent: 'space-between', marginTop: full ? -12 : -4, marginBottom: -8, marginRight: -8 }}>
        <Txt k="small" num>{[
          p.sets || !cardio.length ? `${p.sets} ${p.sets === 1 ? 'set' : 'sets'}${p.volume ? ` · ${Math.round(p.volume).toLocaleString()} ${p.unit}` : ''}` : '',
          cardioTime ? `${fmtDuration(cardioTime)} cardio` : '',
        ].filter(Boolean).join(' · ')}</Txt>
        <Row gap={2}>
          {p.comments == null || p.comments_off || full ? null : (
            <Pressable onPress={() => openPost(p, me)} accessibilityRole="button" accessibilityLabel={`${p.comments} ${p.comments === 1 ? 'comment' : 'comments'}`}
              style={({ pressed }) => ({ flexDirection: 'row', gap: 6, minHeight: 40, minWidth: 40, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
              {p.comments ? <Text style={[{ color: t.ink, fontSize: 15, fontWeight: '600' }, NUM]}>{p.comments}</Text> : null}
              <IconComment color={t.mute} />
            </Pressable>
          )}
          {p.kudos ? (
            <Pressable onPress={() => setSheet('kudos')} accessibilityRole="button" accessibilityLabel={`${p.kudos} kudos, see who`} style={{ minHeight: 40, minWidth: 32, marginRight: -4, alignItems: 'flex-end', justifyContent: 'center' }}>
              <Text style={[{ color: t.ink, fontSize: 15, fontWeight: '600' }, NUM]}>{p.kudos}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={give} disabled={mine} accessibilityRole="button" accessibilityLabel="Kudos" aria-selected={p.kudos_by_me} aria-disabled={mine}
            style={({ pressed }) => ({ minHeight: 40, minWidth: 40, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <IconHeart color={p.kudos_by_me ? t.acc : t.mute} fill={p.kudos_by_me} />
          </Pressable>
        </Row>
      </Row>
      <Sheet open={sheet === 'kudos'} onClose={() => setSheet(null)} title="Kudos">
        {sheet === 'kudos' ? <KudosFrom post={p} onOpen={x => { setSheet(null); openPerson(x.id, x.handle); }} /> : null}
      </Sheet>
      <ReportSheet what={{ kind: 'post', person_id: p.user_id, post_id: p.id }} open={sheet === 'report'} onClose={() => setSheet(null)} onDone={() => onChange(null)} />
      <Sheet open={sheet === 'mine'} onClose={() => setSheet(null)} title={p.name}>
        {p.comments == null ? null : (
          <Row gap={16} style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt k="h3">Comments</Txt>
              <Txt k="small">{p.comments_off ? 'Nobody can comment, and earlier ones are hidden.' : 'Anyone who can see this workout can comment.'}</Txt>
            </View>
            <Toggle value={!p.comments_off} onChange={async on => {
              onChange({ comments_off: !on });
              try { await social('set_comments_off', { post_id: p.id, is_off: !on }); } catch { onChange({ comments_off: on }); }
            }} />
          </Row>
        )}
        {p.photo === undefined ? null : (
          <View style={{ gap: 8 }}>
            <Txt k="h3">Photo</Txt>
            <PhotoField sessionId={p.id} photo={photo} onPicked={() => { bump(); void syncNow(db); }}
              onRemove={async () => { await alone(() => removePostPhoto(db, p.id, !!p.photo)); onChange({ photo: null }); bump(); }} />
          </View>
        )}
        <Txt k="mute">Removing it from the feed keeps the workout in your own history.</Txt>
        <ConfirmBtn title="Remove from feed" confirm="Tap again to remove it" onPress={async () => {
          setSheet(null);
          await stopSharing(db, p.id);
          onChange(null);
          bump();
          void syncNow(db);
        }} />
        <Txt k="mute">Deleting it removes the workout and its sets from your history and Progress, and the post with its photo, kudos and comments.</Txt>
        <ConfirmBtn title="Delete workout" confirm="Tap again to delete it for good" onPress={async () => {
          setSheet(null);
          await deleteWorkout(db, p.id);
          onChange(null);
          bump();
          void syncNow(db);
        }} />
      </Sheet>
    </Card>
  );
}

/** Lifts and cardio together, in workout order (0015 on; before it, lifts in order, then cardio). */
type Shown = { kind: 'lift'; e: PostExercise & { note?: string | null; unit?: Unit } } | { kind: 'cardio'; c: CardioShown };
function inOrder(lifts: (PostExercise & { note?: string | null; unit?: Unit })[], cardio: CardioShown[]): Shown[] {
  const all: Shown[] = [...lifts.map(e => ({ kind: 'lift' as const, e })), ...cardio.map(c => ({ kind: 'cardio' as const, c }))];
  const pos = (x: Shown) => (x.kind === 'lift' ? x.e.pos : x.c.pos);
  return all.every(x => pos(x) != null) ? all.map((x, i) => ({ x, i })).sort((a, b) => pos(a.x)! - pos(b.x)! || a.i - b.i).map(({ x }) => x) : all;
}

const setText = (weight: number | null, reps: number) => (weight == null ? `${fw(reps)} reps` : `${fw(weight)} × ${fw(reps)}`);

/** Better than last time in green, anything else in grey. */
function Change({ e, unit }: { e: PostExercise; unit: Unit }) {
  const { theme: t } = useApp();
  const c = sinceLast(e, unit);
  if (!c) return null;
  return (
    <View accessible accessibilityLabel={`${c.text} since last time`} style={{ borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: c.better ? alpha(t.down, 0.16) : 'transparent' }}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[{ fontSize: 13, fontWeight: c.better ? '700' : '500', color: c.better ? t.down : t.mute }, NUM]}>{c.text}</Text>
    </View>
  );
}

/**
 * Every set, and last time's best next to it. Also a workout's own page (`session/[id]`), with your notes. Weights are in
 * `unit`, or the exercise's own.
 */
export function EverySet({ exercises, cardio = [], unit, onLift, onCardio }: {
  exercises: (PostExercise & { note?: string | null; unit?: Unit })[]; /** Cardio exercises, with their totals. */ cardio?: CardioShown[];
  unit?: Unit; onLift: (id: string, machine?: string | null) => void; /** Opens a cardio exercise's chart; without it they don't open. */ onCardio?: (id: string) => void;
}) {
  const { theme: t } = useApp();
  return (
    <View>
      <Txt k="mute" style={{ paddingBottom: 10 }}>Tap an exercise to see its progress.</Txt>
      <Rows top>{inOrder(exercises, cardio).map((r, i) => (r.kind === 'cardio' ? <CardioRow key={i} c={r.c} onPress={onCardio} /> : (
        <Pressable key={i} onPress={() => onLift(r.e.id, r.e.machine_id)} accessibilityRole="button"
          style={({ pressed }) => ({ gap: 4, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}>
          <Row>
            <Txt style={{ flex: 1, fontWeight: '600' }}>{exerciseName(r.e)}</Txt>
            <Change e={r.e} unit={r.e.unit ?? unit ?? 'lb'} />
            <Text style={{ color: t.mute, fontSize: 18 }}>›</Text>
          </Row>
          <Txt num>{r.e.reps ? (r.e.all ?? [[r.e.weight, r.e.reps] as const]).map(([w, n]) => setText(w, n)).join('   ') : 'Skipped'}</Txt>
          {r.e.note?.trim() ? <Txt k="small">{r.e.note.trim()}</Txt> : null}
          {r.e.last ? <Txt k="small" num>Best set last time: {setText(r.e.last.weight, r.e.last.reps)}, {fmtDate(r.e.last.t)}</Txt> : null}
        </Pressable>
      )))}</Rows>
    </View>
  );
}

/** A cardio exercise in a workout's list: its totals, then each segment when there are several. */
function CardioRow({ c, onPress }: { c: CardioShown; onPress?: (id: string) => void }) {
  const { theme: t } = useApp();
  return (
    <Pressable disabled={!onPress} onPress={() => onPress?.(c.id)} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ gap: 4, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}>
      <Row>
        <Txt style={{ flex: 1, fontWeight: '600' }}>{c.name}</Txt>
        {onPress ? <Text style={{ color: t.mute, fontSize: 18 }}>›</Text> : null}
      </Row>
      {c.totals.some(x => x.sum) ? <Txt num>{c.totals.filter(x => x.sum).map(x => x.text).join('   ')}</Txt> : null}
      {c.totals.some(x => !x.sum) ? <Txt k="small" num>{c.totals.filter(x => !x.sum).map(x => `${x.label} ${x.text}`).join(' · ')}</Txt> : null}
      {c.segs.map((s, i) => <Txt key={i} k="small" num>{i + 1}. {s}</Txt>)}
      {c.note?.trim() ? <Txt k="small">{c.note.trim()}</Txt> : null}
    </Pressable>
  );
}

function KudosFrom({ post: p, onOpen }: { post: Post; onOpen: (x: Person) => void }) {
  const { data, msg } = useSocial<Person[]>('kudos', 'kudos_from', { post_owner: p.user_id, post_id: p.id });
  return <>{data ? data.map(x => <PersonRow key={x.id} person={x} onPress={() => onOpen(x)} />) : <Txt k="mute">{msg || 'Loading…'}</Txt>}</>;
}

/** `photo` is a path in the avatars bucket, or a picture just chosen (data:…). Without one, or while it loads, the first letter shows. */
export function Avatar({ handle, photo, size = 36 }: { handle: string; photo?: string | null; size?: number }) {
  const { theme: t } = useApp();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: t.plate, alignItems: 'center', justifyContent: 'center' }}>
      <Text allowFontScaling={false} style={{ color: t.acc, fontWeight: '700', fontSize: size * 0.42 }}>{(handle.match(/[a-z0-9]/)?.[0] ?? '?').toUpperCase()}</Text>
      {photo ? <Image source={{ uri: photoUrl(photo) }} accessibilityIgnoresInvertColors style={{ position: 'absolute', width: size, height: size }} /> : null}
    </View>
  );
}

export function PersonRow({ person: p, onPress, children }: { person: Person; onPress?: () => void; children?: React.ReactNode }) {
  return (
    <Row>
      <Pressable onPress={onPress ?? (() => openPerson(p.id, p.handle))} accessibilityRole="button"
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
        <Avatar handle={p.handle} photo={p.avatar} />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontWeight: '600' }} numberOfLines={1}>@{p.handle}</Txt>
          {p.state === 'requested' ? <Txt k="small">Requested</Txt> : p.private ? <Txt k="small">Private account</Txt> : null}
        </View>
      </Pressable>
      {children}
    </Row>
  );
}

/** Why a feed is empty or stale. */
export function FeedStatus({ feed }: { feed: ReturnType<typeof useSocial<FeedPage>> }) {
  if (feed.msg) return <Txt k="mute">{feed.msg}{feed.data?.posts.length ? ' Showing what was here last time.' : ''}</Txt>;
  return feed.data ? null : <Txt k="mute">Loading…</Txt>;
}
