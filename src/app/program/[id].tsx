import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { DayCard, useDayEditor } from '@/components/DayEditor';
import { Btn, Card, Chip, ConfirmBtn, Field, Row, Screen, Seg, Sheet, Txt } from '@/components/ui';
import {
  addDay, copyDay, deleteDay, deleteProgram, duplicateProgram, getActiveProgram, getProgramFull, programProgress, SAVED, setActiveProgram, updateProgram,
  type Program,
} from '@/db/repo';
import { useApp, useData } from '@/lib/store';

export default function ProgramScreen() {
  const { id, copied } = useLocalSearchParams<{ id: string; copied?: string }>(); // `copied`: just copied from someone's profile
  const { db, bump } = useApp();
  const data = useData(async d => {
    const full = await getProgramFull(d, id);
    return full ? { full, prog: await programProgress(d, full.program), active: await getActiveProgram(d) } : null;
  }, [id]);
  const [settings, setSettings] = useState(false);
  const [asking, setAsking] = useState(!!copied);
  const [busy, setBusy] = useState(false);
  const [pname, setPname] = useState('');
  const [pweeks, setPweeks] = useState('4');
  const [psched, setPsched] = useState<Program['schedule']>('rotation');
  const edit = useDayEditor('day');

  if (data === undefined) return null;
  if (data === null) return <Screen><Txt k="mute">This program was deleted.</Txt></Screen>;
  const { full: { program, days }, prog, active } = data;
  const save = async (fn: () => Promise<unknown>) => { await fn(); bump(); };

  // A copy of the day on Train's saved workouts, shown so it can be renamed.
  const saveAsWorkout = async (dayId: string) => {
    const copy = await copyDay(db, dayId, SAVED);
    bump();
    if (copy) router.push({ pathname: '/saved/[id]', params: { id: copy } });
  };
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
        <DayCard key={day.id} day={day} items={items} weekdays={program.schedule === 'weekdays'} open={edit.open} actions={<>
          <Btn small title="Save as a workout" onPress={() => saveAsWorkout(day.id)} />
          <ConfirmBtn small title="Delete day" confirm="Tap to delete" onPress={() => save(() => deleteDay(db, day.id))} />
        </>} />
      ))}

      <Btn title="+ Add a day" onPress={() => save(() => addDay(db, program.id, `Day ${days.length + 1}`))} />
      <ConfirmBtn title="Delete program" confirm="Tap again to delete this program" onPress={async () => { await deleteProgram(db, program.id); bump(); router.back(); }} />

      {edit.sheets}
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
