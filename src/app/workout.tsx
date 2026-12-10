import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExercisePage } from '@/components/ExercisePage';
import { ExercisePicker } from '@/components/ExercisePicker';
import { IconClose } from '@/components/icons';
import { RestBar } from '@/components/RestBar';
import { Btn, Card, ConfirmBtn, Row, Sheet, Toggle, Txt } from '@/components/ui';
import {
  addSessionExercise, deleteSession, finishSession, getSessionFull, removeSessionExercise, swapSessionExercise,
  updateSessionScheme, type Exercise, type SessionExercise,
} from '@/db/repo';
import { stopRest } from '@/lib/restTimer';
import { useApp, useData } from '@/lib/store';
import { DEFAULT_SCHEME, sessionTotals } from '@/lib/training';
import { fmtDuration, fw } from '@/lib/util';

export default function Workout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, bump, unit, theme: t } = useApp();
  const { width } = useWindowDimensions();
  // `rev` reloads just this workout (e.g. for the review page) without refreshing every other screen.
  const [rev, setRev] = useState(0);
  const reload = () => setRev(r => r + 1);
  const data = useData(async d => {
    const full = await getSessionFull(d, id);
    return full && { ...full, loadedAt: Date.now() }; // opening the review page reloads, so its duration is current
  }, [id, rev]);
  // Sets with reps per exercise (keyed by slot + exercise, so a swap starts fresh) as you type, so the progress bar is live without a reload.
  const [loggedNow, setLoggedNow] = useState<Record<string, number>>({});
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [idx, setIdx] = useState(0);
  const [picking, setPicking] = useState<'add' | SessionExercise | null>(null);
  const [swapChoice, setSwapChoice] = useState<{ se: SessionExercise; ex: Exercise } | null>(null);
  const [caption, setCaption] = useState('');
  const [share, setShare] = useState(true);

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} />;
  const { session, items, loadedAt } = data;
  const totals = sessionTotals(items);
  const quick = !session.program_id;
  const pages = items.length + (quick ? 1 : 0) + 1; // exercises, [add page], review
  const go = (i: number) => {
    const j = Math.max(0, Math.min(pages - 1, i));
    pager.current?.scrollTo({ x: j * width, animated: true });
    setIdx(j);
    if (j === pages - 1) reload(); // the review page lists what was logged
  };
  const isLogged = (it: (typeof items)[number]) => (loggedNow[`${it.se.id}:${it.ex.id}`] ?? it.sets.filter(s => (s.reps ?? 0) > 0).length) > 0;
  const logged = items.filter(isLogged);
  const reviewIdx = pages - 1;

  const finish = async () => {
    await finishSession(db, session.id, caption.trim(), share);
    stopRest(db);
    bump(); router.back();
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: t.bg }}>
      <Row style={{ paddingHorizontal: 12, paddingTop: 6 }}>
        <Pressable onPress={() => { bump(); router.back(); }} accessibilityLabel="Close workout, progress is saved" style={{ padding: 10 }}>
          <IconClose color={t.mute} />
        </Pressable>
        <Txt k="h3" style={{ flex: 1 }} numberOfLines={1}>{session.name}{session.week ? ` · week ${session.week}` : ''}</Txt>
        <Txt k="mute" num>{idx < items.length ? `${idx + 1}/${items.length}` : idx === reviewIdx ? 'Review' : 'Add'}</Txt>
      </Row>
      <Row gap={3} style={{ paddingHorizontal: 18, paddingVertical: 8 }}>
        {Array.from({ length: pages }, (_, i) => (
          <Pressable key={i} onPress={() => go(i)} style={{ flex: 1, height: 20, justifyContent: 'center' }} accessibilityLabel={`Go to page ${i + 1}`}>
            <View style={{ height: i === idx ? 6 : 4, borderRadius: 3,
              backgroundColor: i === idx ? t.acc : i < items.length && isLogged(items[i]) ? t.acc + '88' : t.line }} />
          </Pressable>
        ))}
      </Row>

      <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={e => {
          const j = Math.round(e.nativeEvent.contentOffset.x / width);
          if (j !== idx) { setIdx(j); if (j === pages - 1) reload(); }
        }} style={{ flex: 1 }}>
        {items.map(it => (
          <ScrollView key={`${it.se.id}:${it.ex.id}`} style={{ width }} contentContainerStyle={{ padding: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <ExercisePage seId={it.se.id} sessionId={session.id} ex={it.ex} cue={it.cue} scheme={it.scheme} sets={it.sets}
              onSwap={() => setPicking(it.se)}
              onRemove={async () => { await removeSessionExercise(db, it.se.id); reload(); }}
              onScheme={async s => { await updateSessionScheme(db, it.se.id, s); reload(); }}
              onLogged={(_, n) => setLoggedNow(m => ({ ...m, [`${it.se.id}:${it.ex.id}`]: n }))} />
          </ScrollView>
        ))}
        {quick ? (
          <ScrollView style={{ width }} contentContainerStyle={{ padding: 18, gap: 12 }}>
            <Txt k="h2">Add an exercise</Txt>
            <Txt k="mute">Pick from the library or add your own. It goes before this page.</Txt>
            <Btn kind="primary" title="+ Add exercise" onPress={() => setPicking('add')} />
          </ScrollView>
        ) : null}
        <ScrollView style={{ width }} contentContainerStyle={{ padding: 18, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Txt k="h2">{logged.length} of {items.length} logged</Txt>
          <Card style={{ flexDirection: 'row' }}>
            {[
              ['Duration', fmtDuration((session.finished_at ?? loadedAt) - session.started_at)],
              ['Volume', `${Math.round(totals.volume).toLocaleString()} ${unit}`],
              ['Sets', String(totals.sets)],
            ].map(([label, value]) => (
              <View key={label} style={{ flex: 1, gap: 2 }}><Txt k="small">{label}</Txt><Txt k="h3" num>{value}</Txt></View>
            ))}
          </Card>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {items.map((it, i) => {
              const done = it.sets.filter(s => (s.reps ?? 0) > 0);
              return (
                <Pressable key={it.se.id} onPress={() => go(i)} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: i < items.length - 1 ? 1 : 0, borderColor: t.line }}>
                  <Txt style={{ flex: 1 }} numberOfLines={1}>{it.ex.name}</Txt>
                  <Txt k="mute" num>{done.length ? done.map(s => `${fw(s.weight)}×${s.reps}`).join(' · ') : 'skipped'}</Txt>
                </Pressable>
              );
            })}
            {!items.length ? <Txt k="mute" style={{ paddingVertical: 12 }}>No exercises yet.</Txt> : null}
          </Card>
          <TextInput value={caption} onChangeText={setCaption} placeholder="Caption (optional)" placeholderTextColor={t.dim} multiline
            style={{ minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, color: t.ink, padding: 12, fontSize: 16 }} />
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><Txt>Share to feed</Txt><Txt k="small">Your followers see it once the feed launches.</Txt></View>
            <Toggle value={share} onChange={setShare} />
          </Row>
          <Btn kind="primary" title="Finish workout" onPress={finish} disabled={!logged.length} />
          <ConfirmBtn title="Discard workout" confirm="Tap again to discard everything" onPress={async () => { await deleteSession(db, session.id); stopRest(db); bump(); router.back(); }} />
        </ScrollView>
      </ScrollView>

      <RestBar ex={items[idx]?.ex ?? null} />
      <Row style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
        <Btn title="Back" onPress={() => go(idx - 1)} disabled={idx === 0} style={{ flex: 1 }} />
        <Btn kind="primary" style={{ flex: 1 }}
          title={idx === reviewIdx ? 'Finish' : idx === reviewIdx - 1 ? 'Review' : 'Next'}
          onPress={() => (idx === reviewIdx ? finish() : go(idx + 1))} disabled={idx === reviewIdx && !logged.length} />
      </Row>

      <ExercisePicker open={picking != null} onClose={() => setPicking(null)} title={picking === 'add' ? 'Add an exercise' : 'Swap for…'}
        onPick={async ex => {
          const p = picking; setPicking(null);
          if (p === 'add') { await addSessionExercise(db, session.id, ex.id, DEFAULT_SCHEME); reload(); return; }
          if (p && p.program_exercise_id) setSwapChoice({ se: p, ex });
          else if (p) { await swapSessionExercise(db, p, ex.id, false); reload(); }
        }} />
      <Sheet open={!!swapChoice} onClose={() => setSwapChoice(null)} title={`Swap to ${swapChoice?.ex.name ?? ''}`}>
        <Btn kind="primary" title="Just today" onPress={async () => { const c = swapChoice!; setSwapChoice(null); await swapSessionExercise(db, c.se, c.ex.id, false); reload(); }} />
        <Btn title="Make it permanent in the program" onPress={async () => { const c = swapChoice!; setSwapChoice(null); await swapSessionExercise(db, c.se, c.ex.id, true); bump(); }} />
      </Sheet>
    </SafeAreaView>
  );
}
