import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { EverySet, openPost } from '@/components/Post';
import { Btn, Card, ConfirmBtn, Screen, Txt } from '@/components/ui';
import { deleteWorkout, getBreakdown, liftKey, stopSharing, type Breakdown } from '@/db/repo';
import { cardioConfig, distOf, fmtDuration, isCardio, showCardio, type CardioShown } from '@/lib/cardio';
import { putOnFeed, useMe, type PostExercise } from '@/lib/social';
import { useApp, useData } from '@/lib/store';
import { syncNow } from '@/lib/sync';
import { sessionTotals } from '@/lib/training';
import { convert, exerciseUnit, liftIn, unitOr, type Unit } from '@/lib/units';
import { fmtDate, fmtTime } from '@/lib/util';

/** One of your finished workouts from this phone: every exercise and set, with or without an account or a post. */
export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, bump, liftUnit } = useApp();
  const data = useData(d => getBreakdown(d, id), [id]);
  const me = useMe();
  const [deleted, setDeleted] = useState(false);
  if (data === undefined) return <Screen>{null}</Screen>;
  if (!data || deleted) return <Screen><Txt k="mute">This workout was deleted.</Txt></Screen>;
  const { session: s, items } = data;
  const totals = sessionTotals(items, liftUnit);
  const cardio = cardioOf(data, liftUnit), cardioTime = cardio.reduce((a, c) => a + c.time, 0);
  const when = s.finished_at ?? s.started_at;

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Txt k="h2">{s.name}{s.week ? ` · week ${s.week}` : ''}</Txt>
        <Txt k="small">{fmtDate(when, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}, {fmtTime(when)}</Txt>
      </View>
      {s.caption ? <Txt>{s.caption}</Txt> : null}
      <Card style={{ flexDirection: 'row' }}>
        {[['Volume', `${Math.round(totals.volume).toLocaleString()} ${liftUnit}`], ['Sets', String(totals.sets)], ...(cardioTime ? [['Cardio', fmtDuration(cardioTime)]] : [])].map(([label, value]) => (
          <View key={label} style={{ flex: 1, gap: 2 }}><Txt k="small">{label}</Txt><Txt k="h3" num>{value}</Txt></View>
        ))}
      </Card>
      {items.length ? (
        <EverySet exercises={exercisesOf(data, liftUnit)} cardio={cardio}
          onLift={(lift, machine) => router.navigate({ pathname: '/progress', params: { lift, machine: machine ?? '', at: String(Date.now()) } })}
          onCardio={id => router.navigate({ pathname: '/progress', params: { cardio: id, at: String(Date.now()) } })} />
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

/** The same shape as a post's exercises, so the list looks the same as in the feed. Each in its exercise's unit. */
function exercisesOf({ items, last }: Breakdown, liftUnit: Unit): (PostExercise & { note: string | null; unit: Unit })[] {
  return items.filter(it => !isCardio(it.ex)).map(({ ex, se, machine, sets }) => {
    const unit = exerciseUnit(ex, liftUnit), shown = (w: number | null, u: string | null) => liftIn(w, unitOr(u, unit), unit);
    // Best by the exact weight; shown rounded.
    const done = sets.filter(x => (x.reps ?? 0) > 0).map(x => ({ w: shown(x.weight, x.unit), exact: convert(x.weight ?? 0, unitOr(x.unit, unit), unit), r: x.reps! }));
    const best = done.reduce<(typeof done)[number] | null>((b, x) => (!b || score(x) > score(b) || (score(x) === score(b) && x.r > b.r) ? x : b), null);
    const prev = best ? last.get(liftKey(ex.id, se.machine_id)) ?? null : null;
    return {
      id: ex.id, name: ex.name, machine_id: se.machine_id, machine: machine?.name ?? null,
      weight: best?.w ?? null, reps: best?.r ?? 0, all: done.map(x => [x.w, x.r] as [number | null, number]), note: se.note, unit, pos: se.position,
      last: prev && { ...prev, weight: shown(prev.weight, prev.unit) },
    };
  });
}
/** Its cardio exercises with their totals, each in its own distance unit. */
const cardioOf = ({ items }: Breakdown, liftUnit: Unit): CardioShown[] => items.filter(it => isCardio(it.ex)).flatMap(({ ex, se, machine, sets }) => {
  const cfg = cardioConfig(ex);
  const shown = showCardio({ id: ex.id, machine_id: se.machine_id, name: `${ex.name}${machine ? ` · ${machine.name}` : ''}`, pos: se.position, note: se.note }, cfg, sets, distOf(cfg, liftUnit));
  return shown ? [shown] : [];
});
const score = (x: { exact: number; r: number }) => x.exact * (1 + x.r / 30);
