import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardioPage } from '@/components/CardioPage';
import { ExercisePage } from '@/components/ExercisePage';
import { ExercisePicker } from '@/components/ExercisePicker';
import { IconClose } from '@/components/icons';
import { PhotoField } from '@/components/PostPhoto';
import { RestBar } from '@/components/RestBar';
import { SwapListSheet, SwapSheet } from '@/components/SwapSheet';
import { Btn, Card, ConfirmBtn, KeyboardScroll, Row, Sheet, Toggle, Txt, useAppWidth } from '@/components/ui';
import {
  addProgramWarmup, addSessionExercise, deleteSession, finishSession, getSessionFull, removeSessionExercise, setSessionMachine, swapSessionExercise,
  updateSessionScheme, type Exercise, type SessionExercise,
} from '@/db/repo';
import { cardioConfig, distOf, isCardio, isDone, summarize } from '@/lib/cardio';
import { dropWaitingPhoto, waitingPhoto } from '@/lib/postPhotos';
import { stopRest } from '@/lib/restTimer';
import { usePagerKeys } from '@/lib/sideWheel';
import { useApp, useData } from '@/lib/store';
import { useMe } from '@/lib/social';
import { DEFAULT_SCHEME, sessionTotals } from '@/lib/training';
import { exerciseUnit, liftIn, unitOr } from '@/lib/units';
import { fw } from '@/lib/util';

export default function Workout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, bump, liftUnit, theme: t } = useApp();
  const width = useAppWidth();
  const ins = useSafeAreaInsets();
  // `rev` reloads just this workout (e.g. for the review page) without refreshing every other screen.
  const [rev, setRev] = useState(0);
  const reload = () => setRev(r => r + 1);
  const data = useData(d => getSessionFull(d, id), [id, rev]);
  const photo = useData(d => waitingPhoto(d, id), [id, rev]);
  // Sets with reps per exercise (keyed by slot + exercise, so a swap starts fresh) as you type, so the progress bar is live without a reload.
  const [loggedNow, setLoggedNow] = useState<Record<string, number>>({});
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where the pager is, in pages, as it moves: the bar on top follows the finger instead of waiting for the swipe to end.
  const scrollX = useSharedValue(0);
  const onPagerScroll = useAnimatedScrollHandler({ onScroll: e => { scrollX.set(e.contentOffset.x); } });
  const [barW, setBarW] = useState(0);
  const [idx, setIdx] = useState(0);
  const [foot, setFoot] = useState(0); // height of everything under the pages
  const [picking, setPicking] = useState<'add' | SessionExercise | null>(null);
  // Swap in a program workout: the slot's list first (`swapFor`), its editor, then "just today or for good?" (`swapChoice`).
  const [swapFor, setSwapFor] = useState<{ se: SessionExercise; ex: Exercise } | null>(null);
  const [editList, setEditList] = useState<{ se: SessionExercise; ex: Exercise } | null>(null);
  const [swapChoice, setSwapChoice] = useState<{ se: SessionExercise; ex: Exercise; fromList: boolean } | null>(null);
  const [addToList, setAddToList] = useState(true);
  const [leaving, setLeaving] = useState(false); // the ✕ asks: keep for later, finish now or discard
  const [caption, setCaption] = useState('');
  const [share, setShare] = useState(true);
  const me = useMe();
  // Show an exercise that was just added. A browser keeps the page you were on in view instead, so it seemed nothing happened.
  const [added, setAdded] = useState<string | null>(null);
  const addedAt = added ? data?.items.findIndex(x => x.se.id === added) ?? -1 : -1;
  useEffect(() => {
    if (addedAt < 0) return;
    // Not at once: the browser only jumps back to its page when it next draws.
    const f = setTimeout(() => { pager.current?.scrollTo({ x: addedAt * width, animated: false }); setIdx(addedAt); setAdded(null); }, 80);
    return () => clearTimeout(f);
  }, [addedAt, width]);
  // In a browser each page sits in an extra box that doesn't hold it to the pager's height; without `flex` it couldn't scroll.
  const page = Platform.OS === 'web' ? { width, flex: 1 } : { width };
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dots = useRef<ComponentRef<typeof View>>(null);
  // A computer: arrow keys, a sideways wheel, or the wheel over the dots turn pages (touch swiping is the ScrollView's own).
  const pages = data ? data.items.length + (data.session.program_id ? 0 : 1) + 1 : 0; // exercises, [add page], review
  const go = (i: number) => {
    const j = Math.max(0, Math.min(pages - 1, i));
    pager.current?.scrollTo({ x: j * width, animated: true });
    setIdx(j);
    if (j === pages - 1) reload(); // the review page lists what was logged
  };
  usePagerKeys(pager, dots, !!data, by => go(idx + by));
  // The dots row: 18 padding each side, 3 between slots.
  const slot = pages ? (barW - 36 - 3 * (pages - 1)) / pages : 0;
  const here = useAnimatedStyle(() => ({ width: slot, transform: [{ translateX: 18 + (scrollX.get() / (width || 1)) * (slot + 3) }] }));

  if (!data) return <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} />;
  const { session, items } = data;
  const totals = sessionTotals(items, liftUnit);
  const quick = !session.program_id;
  const saved = quick && !!session.day_id; // started from a saved workout
  const swiped = (x: number) => {
    const j = Math.round(x / width);
    if (j !== idx) { setIdx(j); if (j === pages - 1) reload(); }
  };
  const isLogged = (it: (typeof items)[number]) => (loggedNow[`${it.se.id}:${it.ex.id}`] ?? it.sets.filter(isDone).length) > 0;
  const logged = items.filter(isLogged);
  const reviewIdx = pages - 1;
  // The swap sheets load for the page you're on, before you tap Swap.
  const cur = items[idx]?.se.program_exercise_id ? { se: items[idx].se, ex: items[idx].ex } : null;
  const swapTarget = swapFor ?? editList ?? cur;

  const discard = async () => { await deleteSession(db, session.id); stopRest(db); bump(); router.back(); };
  const finish = async () => {
    await finishSession(db, session.id, caption.trim(), share && !!me);
    stopRest(db);
    bump(); router.back();
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: t.bg }}>
      <Row style={{ paddingLeft: 8, paddingRight: 18, paddingTop: 6 }}>
        <Pressable onPress={() => setLeaving(true)} accessibilityLabel="Close workout" style={{ padding: 10 }}>
          <IconClose color={t.mute} />
        </Pressable>
        <Txt k="h3" style={{ flex: 1 }} numberOfLines={1}>{session.name}{session.week ? ` · week ${session.week}` : ''}</Txt>
        <Txt k="mute" num>{idx < items.length ? `${idx + 1}/${items.length}` : idx === reviewIdx ? 'Review' : 'Add'}</Txt>
      </Row>
      <View ref={dots} onLayout={e => setBarW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 18, paddingTop: 4 }}>
        {Array.from({ length: pages }, (_, i) => (
          <Pressable key={i} onPress={() => go(i)} style={{ flex: 1, height: 20, justifyContent: 'center' }} accessibilityLabel={`Go to page ${i + 1}`}
            aria-current={i === idx ? 'page' : undefined}>
            <View style={{ height: 4, borderRadius: 3, backgroundColor: i < items.length && isLogged(items[i]) ? t.acc + '88' : t.line }} />
          </Pressable>
        ))}
        {barW ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 11, height: 6, borderRadius: 3, backgroundColor: t.acc }, here]} /> : null}
      </View>

      <Animated.ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={e => swiped(e.nativeEvent.contentOffset.x)}
        // Browsers don't say when a swipe has ended.
        scrollEventThrottle={16} onScroll={Platform.OS === 'web' ? e => {
          const x = e.nativeEvent.contentOffset.x;
          scrollX.set(x);
          clearTimeout(settle.current);
          settle.current = setTimeout(() => swiped(x), 150);
        } : onPagerScroll} style={{ flex: 1 }}>
        {items.map(it => (
          // A new machine starts the page again; a new unit converts it in place (ExercisePage).
          <View key={`${it.se.id}:${it.ex.id}:${it.machine?.id ?? ''}`} style={page}>
            <KeyboardScroll below={foot} contentContainerStyle={{ padding: 18, paddingTop: 10, paddingBottom: 24 }}>
              {isCardio(it.ex) ? (
                <CardioPage seId={it.se.id} sessionId={session.id} ex={it.ex} machine={it.machine} cue={it.cue} scheme={it.scheme} sets={it.sets} note={it.se.note}
                  onMachine={async m => { await setSessionMachine(db, it.se.id, m); reload(); }}
                  onSwap={() => (it.se.program_exercise_id ? setSwapFor({ se: it.se, ex: it.ex }) : setPicking(it.se))}
                  onRemove={async () => { await removeSessionExercise(db, it.se.id); reload(); }}
                  onScheme={s => { void updateSessionScheme(db, it.se.id, s); }}
                  onLogged={(_, n) => setLoggedNow(m => ({ ...m, [`${it.se.id}:${it.ex.id}`]: n }))} />
              ) : <ExercisePage seId={it.se.id} sessionId={session.id} ex={it.ex} machine={it.machine} cue={it.cue} scheme={it.scheme} sets={it.sets} note={it.se.note}
                slot={saved ? it.se.program_exercise_id : null}
                onMachine={async m => { await setSessionMachine(db, it.se.id, m); reload(); }}
                onSwap={() => (it.se.program_exercise_id ? setSwapFor({ se: it.se, ex: it.ex }) : setPicking(it.se))}
                onRemove={async () => { await removeSessionExercise(db, it.se.id); reload(); }}
                onScheme={s => { void updateSessionScheme(db, it.se.id, s); }}
                onKeepWarmup={it.se.program_exercise_id ? async w => { await addProgramWarmup(db, it.se.program_exercise_id!, w); bump(); } : undefined}
                onLogged={(_, n) => setLoggedNow(m => ({ ...m, [`${it.se.id}:${it.ex.id}`]: n }))} />}
            </KeyboardScroll>
          </View>
        ))}
        {quick ? (
          <ScrollView style={page} contentContainerStyle={{ padding: 18, paddingTop: 10, gap: 12 }}>
            <Txt k="h2">Add an exercise</Txt>
            <Txt k="mute">Pick from the library or add your own. It goes before this page.</Txt>
            <Btn kind="primary" title="+ Add exercise" onPress={() => setPicking('add')} />
          </ScrollView>
        ) : null}
        <View style={page}>
          <KeyboardScroll below={foot} contentContainerStyle={{ padding: 18, paddingTop: 10, gap: 12 }}>
            <Txt k="h2">{logged.length} of {items.length} logged</Txt>
            <Card style={{ flexDirection: 'row' }}>
              {[
                ['Volume', `${Math.round(totals.volume).toLocaleString()} ${liftUnit}`],
                ['Sets', String(totals.sets)],
              ].map(([label, value]) => (
                <View key={label} style={{ flex: 1, gap: 2 }}><Txt k="small">{label}</Txt><Txt k="h3" num>{value}</Txt></View>
              ))}
            </Card>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              {items.map((it, i) => {
                const done = it.sets.filter(s => (s.reps ?? 0) > 0), u = exerciseUnit(it.ex, liftUnit);
                const cfg = isCardio(it.ex) ? cardioConfig(it.ex) : null, cardio = cfg && summarize(it.sets, cfg, distOf(cfg, liftUnit));
                return (
                  <Pressable key={it.se.id} onPress={() => go(i)} style={{ gap: 4, paddingVertical: 12, borderBottomWidth: i < items.length - 1 ? 1 : 0, borderColor: t.line }}>
                    <Row gap={12} style={{ justifyContent: 'space-between' }}>
                      <Txt style={{ flex: 1 }} numberOfLines={1}>{it.ex.name}{it.machine ? ` · ${it.machine.name}` : ''}</Txt>
                      <Txt k="mute" num>{cfg ? cardio?.line || 'skipped' : done.length ? done.map(s => `${fw(liftIn(s.weight, unitOr(s.unit, u), u))}×${s.reps}`).join(' · ') : 'skipped'}</Txt>
                    </Row>
                    {it.se.note?.trim() ? <Txt k="small">{it.se.note.trim()}</Txt> : null}
                  </Pressable>
                );
              })}
              {!items.length ? <Txt k="mute" style={{ paddingVertical: 12 }}>No exercises yet.</Txt> : null}
            </Card>
            <TextInput value={caption} onChangeText={setCaption} placeholder="Caption (optional)" placeholderTextColor={t.dim} multiline
              style={{ minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, color: t.ink, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'top', fontSize: 16 }} />
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 2 }}><Txt>Share to feed</Txt><Txt k="small">{me ? 'Your exercises, top sets, caption and photo. Notes stay private.' : 'Sign in under Profile first to post your workouts.'}</Txt></View>
              <Toggle value={share && !!me} onChange={v => me && setShare(v)} />
            </Row>
            {share && me ? (
              <PhotoField sessionId={session.id} photo={photo ?? null} onPicked={reload}
                onRemove={async () => { await dropWaitingPhoto(db, session.id); reload(); }} />
            ) : null}
            <ConfirmBtn title="Discard workout" confirm="Tap again to discard everything" onPress={discard} />
          </KeyboardScroll>
        </View>
      </Animated.ScrollView>

      <View onLayout={e => setFoot(e.nativeEvent.layout.height + ins.bottom)}>
        <RestBar ex={items[idx]?.ex ?? null} />
        <Row style={{ paddingHorizontal: 18, paddingBottom: 10 }}>
          <Btn title="Back" onPress={() => go(idx - 1)} disabled={idx === 0} style={{ flex: 1 }} />
          <Btn kind="primary" style={{ flex: 1 }}
            title={idx === reviewIdx ? 'Finish workout' : idx === reviewIdx - 1 ? 'Review' : 'Next'}
            onPress={() => (idx === reviewIdx ? finish() : go(idx + 1))} disabled={idx === reviewIdx && !logged.length} />
        </Row>
      </View>

      <ExercisePicker open={picking != null} onClose={() => setPicking(null)} title={picking === 'add' ? 'Add an exercise' : 'Swap for…'}
        onPick={async ex => {
          const p = picking; setPicking(null);
          if (p === 'add') { setAdded(await addSessionExercise(db, session.id, ex.id, DEFAULT_SCHEME)); reload(); return; }
          if (p && p.program_exercise_id) { setAddToList(true); setSwapChoice({ se: p, ex, fromList: false }); }
          else if (p) { await swapSessionExercise(db, p, ex.id, false); reload(); }
        }} />
      <SwapSheet open={!!swapFor} onClose={() => setSwapFor(null)} peId={swapTarget?.se.program_exercise_id ?? null} current={swapTarget?.ex ?? null}
        onPick={ex => { const f = swapFor!; setSwapFor(null); setSwapChoice({ se: f.se, ex, fromList: true }); }}
        onBrowse={() => { const f = swapFor!; setSwapFor(null); setPicking(f.se); }}
        onEdit={() => { setEditList(swapFor); setSwapFor(null); }} />
      <SwapListSheet open={!!editList} peId={swapTarget?.se.program_exercise_id ?? null} name={swapTarget?.ex.name ?? ''}
        onClose={() => { setSwapFor(editList); setEditList(null); }} />
      <Sheet open={leaving} onClose={() => setLeaving(false)} title={session.name}>
        <Btn kind="primary" title="Keep it for later" onPress={() => { setLeaving(false); bump(); router.back(); }} />
        <Txt k="small">Everything you logged stays. Resume it from Train.</Txt>
        <Btn title="Finish now" onPress={() => { setLeaving(false); go(reviewIdx); }} />
        <ConfirmBtn title="Discard workout" confirm={logged.length ? 'Tap again to discard everything you logged' : 'Tap again to discard it'} onPress={() => { setLeaving(false); void discard(); }} />
      </Sheet>
      <Sheet open={!!swapChoice} onClose={() => setSwapChoice(null)} title={`Swap to ${swapChoice?.ex.name ?? ''}`}>
        {swapChoice && !swapChoice.fromList ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}><Txt>Add to this spot’s swap list</Txt><Txt k="small">So it shows first next time you swap here.</Txt></View>
            <Toggle value={addToList} onChange={setAddToList} />
          </Row>
        ) : null}
        <Btn kind="primary" title="Just today" onPress={async () => {
          const c = swapChoice!, add = !c.fromList && addToList; setSwapChoice(null);
          await swapSessionExercise(db, c.se, c.ex.id, false, add);
          if (add) bump(); else reload(); // the program changed too
        }} />
        <Btn title={saved ? 'Make it permanent in the saved workout' : 'Make it permanent in the program'} onPress={async () => { const c = swapChoice!; setSwapChoice(null); await swapSessionExercise(db, c.se, c.ex.id, true); bump(); }} />
      </Sheet>
    </SafeAreaView>
  );
}
