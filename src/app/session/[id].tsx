import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { EverySet, openPost } from '@/components/Post';
import { Btn, Card, ConfirmBtn, Screen, Txt } from '@/components/ui';
import { deleteWorkout, getBreakdown, liftKey, stopSharing, type Breakdown } from '@/db/repo';
import { putOnFeed, useMe, type PostExercise } from '@/lib/social';
import { useApp, useData } from '@/lib/store';
import { syncNow } from '@/lib/sync';
import { sessionTotals } from '@/lib/training';
import { fmtDate, fmtTime } from '@/lib/util';

/** One of your finished workouts from this phone: every exercise and set, with or without an account or a post. */
export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, bump, unit } = useApp();
  const data = useData(d => getBreakdown(d, id), [id]);
  const me = useMe();
  const [deleted, setDeleted] = useState(false);
  if (data === undefined) return <Screen>{null}</Screen>;
  if (!data || deleted) return <Screen><Txt k="mute">This workout was deleted.</Txt></Screen>;
  const { session: s, items } = data;
  const totals = sessionTotals(items);
  const when = s.finished_at ?? s.started_at;

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Txt k="h2">{s.name}{s.week ? ` · week ${s.week}` : ''}</Txt>
        <Txt k="small">{fmtDate(when, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}, {fmtTime(when)}</Txt>
      </View>
      {s.caption ? <Txt>{s.caption}</Txt> : null}
      <Card style={{ flexDirection: 'row' }}>
        {[['Volume', `${Math.round(totals.volume).toLocaleString()} ${unit}`], ['Sets', String(totals.sets)]].map(([label, value]) => (
          <View key={label} style={{ flex: 1, gap: 2 }}><Txt k="small">{label}</Txt><Txt k="h3" num>{value}</Txt></View>
        ))}
      </Card>
      {items.length ? (
        <EverySet exercises={exercisesOf(data)} unit={unit}
          onLift={(lift, machine) => router.navigate({ pathname: '/progress', params: { lift, machine: machine ?? '', at: String(Date.now()) } })} />
      ) : <Txt k="mute">No exercises in this workout.</Txt>}
      {me ? <FeedPart me={me} data={data} /> : null}
      <View style={{ gap: 8, marginTop: 8 }}>
        <Txt k="mute">
          {me && s.share ? 'Deletes the workout and its sets from your history and Progress on every device, and the post with its photo, kudos and comments.'
            : 'Deletes the workout and its sets from your history and Progress on every device.'}
        </Txt>
        <ConfirmBtn title="Delete workout" confirm="Tap again to delete it for good" onPress={async () => {
          setDeleted(true);
          await deleteWorkout(db, s.id);
          bump();
          void syncNow(db);
          router.back();
        }} />
      </View>
    </Screen>
  );
}

/** On the feed or not, and the way back onto it. */
function FeedPart({ me, data }: { me: string; data: Breakdown }) {
  const { db, bump } = useApp();
  const s = data.session;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // Imported workouts have no length and never post.
  if (s.finished_at == null || s.finished_at <= s.started_at) return null;
  return (
    <Card>
      <Txt k="h3">{s.share ? 'On the feed' : 'Not on the feed'}</Txt>
      {s.share ? (
        <>
          <Btn title="See the post, kudos and comments" onPress={() => openPost({ user_id: me, id: s.id })} />
          <Txt k="small">Removing it from the feed keeps the workout here.</Txt>
          <ConfirmBtn kind="plain" title="Remove from feed" confirm="Tap again to remove it" onPress={async () => {
            setMsg('');
            await stopSharing(db, s.id);
            bump();
            void syncNow(db);
          }} />
        </>
      ) : (
        <>
          <Txt k="small">Your exercises, top sets and caption. Notes stay private.</Txt>
          <Btn kind="primary" title={busy ? 'Sharing…' : 'Put on the feed'} disabled={busy} onPress={async () => {
            setBusy(true); setMsg('');
            const r = await putOnFeed(db, me, s.id);
            setBusy(false);
            setMsg(r === 'later' ? 'It goes on the feed once there’s a connection.'
              : r === 'refused' ? 'This workout can’t go on the feed: it’s from before you joined, or it was taken down after a report.' : '');
            bump();
          }} />
        </>
      )}
      {msg ? <Txt k="mute">{msg}</Txt> : null}
    </Card>
  );
}

/** The same shape as a post's exercises, so the list looks the same as in the feed. */
function exercisesOf({ items, last }: Breakdown): (PostExercise & { note: string | null })[] {
  return items.map(({ ex, se, machine, sets }) => {
    const done = sets.filter(x => (x.reps ?? 0) > 0).map(x => [x.weight, x.reps!] as [number | null, number]);
    const best = done.reduce<[number | null, number] | null>((b, x) => (!b || score(x) > score(b) || (score(x) === score(b) && x[1] > b[1]) ? x : b), null);
    return {
      id: ex.id, name: ex.name, machine_id: se.machine_id, machine: machine?.name ?? null,
      weight: best?.[0] ?? null, reps: best?.[1] ?? 0, all: done, last: best ? last.get(liftKey(ex.id, se.machine_id)) ?? null : null, note: se.note,
    };
  });
}
const score = ([w, r]: [number | null, number]) => (w ?? 0) * (1 + r / 30);
