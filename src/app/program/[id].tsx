import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CardioTargetEditor, cardioPlanText } from '@/components/CardioTarget';
import { ExercisePicker } from '@/components/ExercisePicker';
import { IconDown, IconUp } from '@/components/icons';
import { SchemeEditor } from '@/components/SchemeEditor';
import { SwapListSheet } from '@/components/SwapSheet';
import { Btn, Card, Chip, ConfirmBtn, Field, Row, Screen, Seg, Sheet, Txt } from '@/components/ui';
import {
  addDay, addProgramExercise, deleteDay, deleteProgram, duplicateProgram, getActiveProgram, getProgramFull, moveProgramExercise, parseSwaps, programProgress,
  removeProgramExercise, setActiveProgram, updateDay, updateProgram, updateProgramExercise, type Exercise, type Program,
} from '@/db/repo';
import { isCardio } from '@/lib/cardio';
import { useApp, useData } from '@/lib/store';
import { DEFAULT_SCHEME, schemeSummary, type Scheme } from '@/lib/training';
import { exerciseUnit, type Unit } from '@/lib/units';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ProgramScreen() {
  const { id, copied } = useLocalSearchParams<{ id: string; copied?: string }>(); // `copied`: just copied from someone's profile
  const { db, bump, liftUnit, theme: t } = useApp();
  const data = useData(async d => {
    const full = await getProgramFull(d, id);
    return full ? { full, prog: await programProgress(d, full.program), active: await getActiveProgram(d) } : null;
  }, [id]);
  const [pickFor, setPickFor] = useState<string | null>(null); // day id
  // `cardio`: the exercise, when it's cardio: its target editor instead of sets and reps.
  const [scheme, setScheme] = useState<{ peId?: string; dayId?: string; exId?: string; name: string; initial?: Scheme; unit: Unit; cardio?: Exercise } | null>(null);
  const [swapList, setSwapList] = useState<{ peId: string; name: string } | null>(null);
  const [renaming, setRenaming] = useState<{ dayId: string; name: string } | null>(null);
  const [settings, setSettings] = useState(false);
  const [asking, setAsking] = useState(!!copied);
  const [busy, setBusy] = useState(false);
  const [pname, setPname] = useState('');
  const [pweeks, setPweeks] = useState('4');
  const [psched, setPsched] = useState<Program['schedule']>('rotation');

  if (data === undefined) return null;
  if (data === null) return <Screen><Txt k="mute">This program was deleted.</Txt></Screen>;
  const { full: { program, days }, prog, active } = data;
  const save = async (fn: () => Promise<unknown>) => { await fn(); bump(); };

  const duplicate = async () => {
    setBusy(true);
    const copy = await duplicateProgram(db, program.id);
    bump(); setBusy(false);
    if (copy) router.replace({ pathname: '/program/[id]', params: { id: copy } });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: program.name }} />
      <Card>
        <Txt k="h2">{program.name}</Txt>
        <Txt k="mute">{program.schedule === 'rotation' ? 'Rotation' : 'Fixed weekdays'} · {program.weeks}-week blocks · block {program.block}</Txt>
        {program.source ? <Txt k="small">From {program.source}</Txt> : null}
        <Row style={{ flexWrap: 'wrap' }}>
          {!program.active ? <Btn small kind="primary" title="Make active" onPress={() => save(() => setActiveProgram(db, program.id))} /> : <Chip title="Active program" on onPress={() => {}} />}
          <Btn small title="Settings" onPress={() => { setPname(program.name); setPweeks(String(program.weeks)); setPsched(program.schedule); setSettings(true); }} />
          <Btn small title="Duplicate" disabled={busy} onPress={duplicate} />
        </Row>
        {prog.blockDone ? (
          <View style={{ gap: 8 }}>
            <Txt k="label">All {program.weeks} weeks of block {program.block} are logged.</Txt>
            <Btn kind="primary" title={`Start block ${program.block + 1}`} onPress={() => save(() => updateProgram(db, program.id, { block: program.block + 1 }))} />
          </View>
        ) : null}
      </Card>

      {days.map(({ day, items }) => (
        <Card key={day.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Pressable onPress={() => setRenaming({ dayId: day.id, name: day.name })} accessibilityRole="button" style={{ flex: 1 }}>
              <Txt k="h3">{day.name}</Txt>
              <Txt k="small">Tap to rename{program.schedule === 'weekdays' ? ` · ${day.weekday != null ? WD[day.weekday] : 'no weekday'}` : ''}</Txt>
            </Pressable>
            <Txt k="small">{items.length} exercises</Txt>
          </Row>
          {program.schedule === 'weekdays' ? (
            <Row gap={4} style={{ flexWrap: 'wrap' }}>
              {WD.map((w, i) => <Chip key={w} title={w} on={day.weekday === i} onPress={() => save(() => updateDay(db, day.id, { weekday: day.weekday === i ? null : i }))} />)}
            </Row>
          ) : null}
          {items.map(({ pe, ex, scheme: s }, i) => {
            const picks = parseSwaps(pe.swaps).filter(x => x !== pe.exercise_id).length;
            return (
            <Row key={pe.id} style={{ borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
              <View>
                <Pressable onPress={() => save(() => moveProgramExercise(db, day.id, pe.id, -1))} style={{ padding: 2, opacity: i ? 1 : 0.3 }} accessibilityLabel={`Move ${ex.name} up`}><IconUp color={t.mute} size={18} /></Pressable>
                <Pressable onPress={() => save(() => moveProgramExercise(db, day.id, pe.id, 1))} style={{ padding: 2, opacity: i < items.length - 1 ? 1 : 0.3 }} accessibilityLabel={`Move ${ex.name} down`}><IconDown color={t.mute} size={18} /></Pressable>
              </View>
              <View style={{ flex: 1 }}>
                <Pressable onPress={() => setScheme({ peId: pe.id, name: ex.name, initial: s, unit: exerciseUnit(ex, liftUnit), cardio: isCardio(ex) ? ex : undefined })} accessibilityRole="button">
                  <Txt>{ex.name}</Txt>
                  <Txt k="small">{isCardio(ex) ? cardioPlanText(s, ex, liftUnit) : schemeSummary(s)} · tap to change</Txt>
                </Pressable>
                <Pressable onPress={() => setSwapList({ peId: pe.id, name: ex.name })} accessibilityRole="button" hitSlop={6} style={{ paddingTop: 6, alignSelf: 'flex-start' }}>
                  <Txt k="small" style={{ color: t.acc }}>{picks ? `Swap list · ${picks}` : '+ Swap list'}</Txt>
                </Pressable>
              </View>
              <Btn small kind="ghost" title="Remove" onPress={() => save(() => removeProgramExercise(db, pe.id))} />
            </Row>
            );
          })}
          <Row>
            <Btn small title="+ Add exercise" onPress={() => setPickFor(day.id)} style={{ flex: 1 }} />
            <ConfirmBtn small title="Delete day" confirm="Tap to delete" onPress={() => save(() => deleteDay(db, day.id))} />
          </Row>
        </Card>
      ))}

      <Btn title="+ Add a day" onPress={() => save(() => addDay(db, program.id, `Day ${days.length + 1}`))} />
      <ConfirmBtn title="Delete program" confirm="Tap again to delete this program" onPress={async () => { await deleteProgram(db, program.id); bump(); router.back(); }} />

      <ExercisePicker open={!!pickFor} onClose={() => setPickFor(null)} onPick={ex => {
        const dayId = pickFor!; setPickFor(null);
        setScheme({ dayId, exId: ex.id, name: ex.name, initial: DEFAULT_SCHEME, unit: exerciseUnit(ex, liftUnit), cardio: isCardio(ex) ? ex : undefined });
      }} />
      <CardioTargetEditor key={scheme?.cardio ? `c:${scheme.peId ?? `${scheme.dayId}:${scheme.exId}`}` : 'closed'} open={!!scheme?.cardio} onClose={() => setScheme(null)}
        ex={scheme?.cardio ?? null} initial={scheme?.initial}
        onSave={s => {
          const cur = scheme!; setScheme(null);
          save(() => (cur.peId ? updateProgramExercise(db, cur.peId, s) : addProgramExercise(db, cur.dayId!, cur.exId!, s)));
        }} />
      <SchemeEditor key={scheme ? scheme.peId ?? `${scheme.dayId}:${scheme.exId}` : 'closed'} open={!!scheme && !scheme.cardio} onClose={() => setScheme(null)} initial={scheme?.initial} unit={scheme?.unit ?? liftUnit} title={scheme?.name ?? ''}
        onSave={s => {
          const cur = scheme!; setScheme(null);
          save(() => (cur.peId ? updateProgramExercise(db, cur.peId, s) : addProgramExercise(db, cur.dayId!, cur.exId!, s)));
        }} />
      <SwapListSheet open={!!swapList} onClose={() => setSwapList(null)} peId={swapList?.peId ?? null} name={swapList?.name ?? ''} />
      <Sheet open={!!renaming} onClose={() => setRenaming(null)} title="Rename day">
        <Field value={renaming?.name ?? ''} onChangeText={v => setRenaming(r => (r ? { ...r, name: v } : r))} autoFocus />
        <Btn kind="primary" title="Save" onPress={() => { const r = renaming!; setRenaming(null); save(() => updateDay(db, r.dayId, { name: r.name.trim() || 'Day' })); }} />
      </Sheet>
      <Sheet open={asking && !program.active} onClose={() => setAsking(false)} title="Make it your active program?">
        <Txt k="mute">{`${program.name} is yours now: change anything you like.${active ? ` Making it active replaces ${active.name}, which stays in your programs.` : ''}`}</Txt>
        <Btn kind="primary" title="Make active" onPress={() => { setAsking(false); void save(() => setActiveProgram(db, program.id)); }} />
        <Btn title="Not now" onPress={() => setAsking(false)} />
      </Sheet>
      <Sheet open={settings} onClose={() => setSettings(false)} title="Program settings">
        <Txt k="label">Name</Txt><Field value={pname} onChangeText={setPname} />
        <Txt k="label">What comes next</Txt>
        <Seg value={psched} onChange={setPsched} options={[{ v: 'rotation', label: 'Rotation' }, { v: 'weekdays', label: 'Fixed weekdays' }]} />
        <Txt k="label">Weeks per block</Txt><Field value={pweeks} onChangeText={setPweeks} keyboardType="number-pad" />
        <Btn kind="primary" title="Save" onPress={() => { setSettings(false); save(() => updateProgram(db, program.id, { name: pname.trim() || program.name, schedule: psched, weeks: Math.max(1, Math.round(+pweeks || 4)) })); }} />
      </Sheet>
    </Screen>
  );
}
