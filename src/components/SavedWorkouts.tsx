import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { createSavedWorkout, listSavedWorkouts, startSavedSession, type Session } from '@/db/repo';
import { openWorkout } from '@/lib/openWorkout';
import { useApp, useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';
import { Btn, Card, Field, Row, Sheet, Txt } from './ui';

/**
 * Train's saved workouts: single days to start any time, each its own workout with no program. `start` is Train's, which
 * asks first when a workout is in progress; `open` is that workout.
 */
export function SavedWorkouts({ open, start }: { open: Session | null; start: (begin: () => Promise<string>) => void }) {
  const { db, bump } = useApp();
  const saved = useData(listSavedWorkouts);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  const create = async () => {
    const id = await createSavedWorkout(db, name);
    setNaming(false); setName(''); bump();
    router.push({ pathname: '/saved/[id]', params: { id } });
  };

  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
        <Txt k="h3">Saved workouts</Txt>
        <Btn small title="+ New workout" onPress={() => setNaming(true)} />
      </Row>
      {(saved ?? []).map(w => {
        const running = !!open && !open.program_id && open.day_id === w.id;
        const about = [`${w.exercises} ${w.exercises === 1 ? 'exercise' : 'exercises'}`, w.last ? `last done ${fmtDate(w.last)}` : null, w.source ? `from ${w.source}` : null];
        return (
          <Card key={w.id} onPress={() => router.push({ pathname: '/saved/[id]', params: { id: w.id } })}>
            <Row gap={12}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt k="h3" numberOfLines={1}>{w.name}</Txt>
                <Txt k="small" numberOfLines={1}>{w.names ?? 'No exercises yet. Tap to add some.'}</Txt>
                <Txt k="dim">{about.filter(Boolean).join(' · ')}</Txt>
              </View>
              <Btn small kind="primary" title={running ? 'Resume' : 'Start'} label={`${running ? 'Resume' : 'Start'} ${w.name}`}
                onPress={() => (running ? void openWorkout(async () => open.id) : start(() => startSavedSession(db, w)))} />
            </Row>
          </Card>
        );
      })}
      {saved && !saved.length ? <Txt k="mute">Keep a workout here to start it any time. Make one, or tap Save as a workout on a day in a program.</Txt> : null}

      <Sheet open={naming} onClose={() => setNaming(false)} title="New saved workout">
        <Txt k="label">Name</Txt>
        <Field value={name} onChangeText={setName} placeholder="Arms and abs" />
        <Btn kind="primary" title="Create and add exercises" onPress={create} />
      </Sheet>
    </>
  );
}
