import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { DayCard, useDayEditor } from '@/components/DayEditor';
import { IconNext } from '@/components/icons';
import { Btn, Card, ConfirmBtn, Row, Rows, Screen, Sheet, Txt } from '@/components/ui';
import { copyDay, deleteDay, getSavedWorkout, listPrograms } from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';

/** One saved workout (Train): its exercises in the program builder's day editor, plus Add to a program and Delete. */
export default function SavedWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, bump, theme: t } = useApp();
  const data = useData(async d => {
    const saved = await getSavedWorkout(d, id);
    return saved ? { ...saved, programs: await listPrograms(d) } : null;
  }, [id]);
  const edit = useDayEditor('workout');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  if (data === undefined) return null;
  if (data === null) return <Screen><Txt k="mute">This saved workout was deleted.</Txt></Screen>;
  const { day, items, last, programs } = data;

  const addTo = async (programId: string) => {
    if (busy) return;
    setBusy(true);
    const copy = await copyDay(db, day.id, programId);
    setBusy(false); setAdding(false); bump();
    if (copy) router.push({ pathname: '/program/[id]', params: { id: programId } });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: day.name }} />
      <Card>
        <Txt k="label">Saved workout</Txt>
        <Txt k="h2">{day.name}</Txt>
        <Txt k="mute">{last ? `Last done ${fmtDate(last)}` : 'Not done yet'} · start it from Train</Txt>
        {day.source ? <Txt k="small">From {day.source}</Txt> : null}
        <Row style={{ flexWrap: 'wrap' }}>
          <Btn small title="Add to a program" onPress={() => setAdding(true)} />
          <ConfirmBtn small title="Delete" confirm="Tap again to delete it" onPress={async () => { await deleteDay(db, day.id); bump(); router.back(); }} />
        </Row>
      </Card>

      <DayCard day={day} items={items} weekdays={false} open={edit.open} />

      {edit.sheets}
      <Sheet open={adding} onClose={() => setAdding(false)} title={`Add ${day.name} to a program`}>
        <Txt k="mute">It goes in as a new day at the end. This saved workout stays as it is.</Txt>
        {programs.length ? (
          <Rows>
            {programs.map(p => (
              <Pressable key={p.id} onPress={() => addTo(p.id)} disabled={busy} accessibilityRole="button"
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }, pressed && { opacity: 0.7 }]}>
                <Txt style={{ flex: 1 }} numberOfLines={1}>{p.name}</Txt>
                {p.active ? <Txt k="small">Active</Txt> : null}
                <IconNext size={18} color={t.mute} />
              </Pressable>
            ))}
          </Rows>
        ) : <Txt k="mute">No programs yet. Create one on Train first.</Txt>}
      </Sheet>
    </Screen>
  );
}
