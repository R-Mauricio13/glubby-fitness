import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { stopSharing } from '@/db/repo';
import { photoUrl } from '@/lib/photos';
import { exerciseName, sinceLast, social, socialMessage, useSocial, type FeedPage, type Person, type Post, type PostExercise } from '@/lib/social';
import { useApp } from '@/lib/store';
import { syncNow } from '@/lib/sync';
import { ago, fmtDate, fw, type Unit } from '@/lib/util';
import { alpha } from '@/theme/themes';
import { IconHeart } from './icons';
import { Btn, Card, ConfirmBtn, NUM, Row, Rows, Sheet, Txt } from './ui';

const SHOWN = 4; // exercises before "+ 3 more"
export const openPerson = (id: string, handle: string) => router.push({ pathname: '/person/[id]', params: { id, handle } });

/** Posts from one source, with "Show more". `feed` is the first page, loaded by the screen so it can refresh it. */
export function PostList({ me, feed, whose, personId, onLift }: {
  me: string; feed: ReturnType<typeof useSocial<FeedPage>>; whose: 'all' | 'person'; personId?: string;
  /** Show a lift of theirs; without it, their profile opens on that lift. Your own open in Progress. */ onLift?: (id: string) => void;
}) {
  const { data, update } = feed;
  // Later pages belong to the first page they were loaded after; a refresh starts over.
  const [older, setOlder] = useState<{ after: number; posts: Post[]; more: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!data) return null;
  const end = data.posts.at(-1)?.finished_at ?? 0;
  const extra = older?.after === end ? older : null;
  const posts = extra ? [...data.posts, ...extra.posts] : data.posts;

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
      {posts.map(p => <PostCard key={`${p.user_id}:${p.id}`} post={p} mine={p.user_id === me} onChange={to => change(p, to)} link={whose !== 'person'}
        onLift={lift => (p.user_id === me ? router.navigate({ pathname: '/progress', params: { lift, at: String(Date.now()) } })
          : onLift ? onLift(lift) : router.push({ pathname: '/person/[id]', params: { id: p.user_id, handle: p.handle, lift } }))} />)}
      {(extra ?? data).more ? <Btn title={busy ? 'Loading…' : 'Show more'} disabled={busy} onPress={showMore} /> : null}
      {msg ? <Txt k="mute">{msg}</Txt> : null}
    </>
  );
}

function PostCard({ post: p, mine, link, onChange, onLift }: {
  post: Post; mine: boolean; link: boolean; onChange: (to: Partial<Post> | null) => void; onLift: (id: string) => void;
}) {
  const { db, theme: t } = useApp();
  const [sheet, setSheet] = useState<'workout' | 'kudos' | 'mine' | null>(null);
  const [now] = useState(() => Date.now());
  const where = [p.program, p.block != null && p.week != null ? `block ${p.block}, week ${p.week}` : null].filter(Boolean).join(' · ');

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
        {mine ? <Btn small kind="ghost" title="Edit" onPress={() => setSheet('mine')} /> : null}
      </Row>
      <Pressable onPress={() => setSheet('workout')} accessibilityRole="button" accessibilityHint="Shows every set" style={({ pressed }) => ({ gap: 10, opacity: pressed ? 0.7 : 1 })}>
        <View>
          <Txt k="h3">{p.name}</Txt>
          {where ? <Txt k="small">{where}</Txt> : null}
        </View>
        {p.caption ? <Txt>{p.caption}</Txt> : null}
        {p.exercises.length ? (
          <View style={{ gap: 6 }}>
            {p.exercises.slice(0, SHOWN).map((e, i) => (
              <Row key={i} gap={10}>
                <Txt style={{ flex: 1, fontSize: 15 }} numberOfLines={1}>{exerciseName(e)}</Txt>
                <Txt k="mute" num>{setText(e.weight, e.reps)}</Txt>
                <View style={{ width: 68, alignItems: 'flex-end' }}><Change e={e} unit={p.unit} /></View>
              </Row>
            ))}
            <Text style={{ color: t.acc, fontSize: 14, fontWeight: '500', paddingTop: 4 }}>
              {p.exercises.length > SHOWN ? `+ ${p.exercises.length - SHOWN} more · see every set` : 'See every set'}
            </Text>
          </View>
        ) : null}
      </Pressable>
      {/* The heart's tap area is bigger than the heart: pull it out so the heart lines up with the card's edges. */}
      <Row style={{ justifyContent: 'space-between', marginTop: -4, marginBottom: -8, marginRight: -8 }}>
        <Txt k="small" num>{p.sets} {p.sets === 1 ? 'set' : 'sets'}{p.volume ? ` · ${Math.round(p.volume).toLocaleString()} ${p.unit}` : ''}</Txt>
        <Row gap={2}>
          {p.kudos ? (
            <Pressable onPress={() => setSheet('kudos')} accessibilityRole="button" accessibilityLabel={`${p.kudos} kudos, see who`} style={{ minHeight: 40, minWidth: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[{ color: t.ink, fontSize: 15, fontWeight: '600' }, NUM]}>{p.kudos}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={give} disabled={mine} accessibilityRole="button" accessibilityLabel="Kudos" accessibilityState={{ selected: p.kudos_by_me, disabled: mine }}
            style={({ pressed }) => ({ minHeight: 40, minWidth: 40, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <IconHeart color={p.kudos_by_me ? t.acc : t.mute} fill={p.kudos_by_me} />
          </Pressable>
        </Row>
      </Row>
      <Sheet open={sheet === 'workout'} onClose={() => setSheet(null)} title={p.name}>
        <Workout post={p} onLift={id => { setSheet(null); onLift(id); }} />
      </Sheet>
      <Sheet open={sheet === 'kudos'} onClose={() => setSheet(null)} title="Kudos">
        {sheet === 'kudos' ? <KudosFrom post={p} onOpen={x => { setSheet(null); openPerson(x.id, x.handle); }} /> : null}
      </Sheet>
      <Sheet open={sheet === 'mine'} onClose={() => setSheet(null)} title={p.name}>
        <Txt k="mute">Removing it from the feed keeps the workout in your own history.</Txt>
        <ConfirmBtn title="Remove from feed" confirm="Tap again to remove it" onPress={async () => {
          setSheet(null);
          await stopSharing(db, p.id);
          onChange(null);
          void syncNow(db);
        }} />
      </Sheet>
    </Card>
  );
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

/** A posted workout in full: every set, and last time's best next to it. */
function Workout({ post: p, onLift }: { post: Post; onLift: (id: string) => void }) {
  const { theme: t } = useApp();
  return (
    <>
      <Txt k="mute">Tap an exercise to see its progress.</Txt>
      <Rows top>{p.exercises.map((e, i) => (
        <Pressable key={i} onPress={() => onLift(e.id)} accessibilityRole="button"
          style={({ pressed }) => ({ gap: 4, paddingVertical: 14, opacity: pressed ? 0.7 : 1 })}>
          <Row>
            <Txt style={{ flex: 1, fontWeight: '600' }}>{exerciseName(e)}</Txt>
            <Change e={e} unit={p.unit} />
            <Text style={{ color: t.mute, fontSize: 18 }}>›</Text>
          </Row>
          <Txt num>{(e.all ?? [[e.weight, e.reps] as const]).map(([w, r]) => setText(w, r)).join('   ')}</Txt>
          {e.last ? <Txt k="small" num>Best set last time: {setText(e.last.weight, e.last.reps)}, {fmtDate(e.last.t)}</Txt> : null}
        </Pressable>
      ))}</Rows>
    </>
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
