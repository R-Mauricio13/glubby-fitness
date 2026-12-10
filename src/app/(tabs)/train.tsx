import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Field, Row, Screen, Seg, Sheet, Txt } from '@/components/ui';
import {
  createProgram, getOpenSession, listPrograms, programProgress, startProgramSession, startQuickSession, type Program,
} from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';

export default function Train() {
  const { db, bump } = useApp();
  const data = useData(async d => {
    const programs = await listPrograms(d);
    const active = programs.find(p => p.active) ?? null;
    return { programs, active, prog: active ? await programProgress(d, active) : null, open: await getOpenSession(d) };
  });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [schedule, setSchedule] = useState<Program['schedule']>('rotation');
  const [weeks, setWeeks] = useState('4');

  if (!data) return null;
  const { programs, active, prog, open } = data;

  const quick = async () => {
    const id = open ? open.id : await startQuickSession(db);
    bump(); router.push({ pathname: '/workout', params: { id } });
  };
  const create = async () => {
    const id = await createProgram(db, name, schedule, Math.max(1, Math.round(+weeks || 4)));
    setCreating(false); setName(''); bump();
    router.push({ pathname: '/program/[id]', params: { id } });
  };

  return (
    <Screen>
      <Txt k="h1">Train</Txt>
      {open ? (
        <Card>
          <Txt k="label">In progress</Txt>
          <Txt k="h2">{open.name}</Txt>
          <Btn kind="primary" title="Resume workout" onPress={() => router.push({ pathname: '/workout', params: { id: open.id } })} />
        </Card>
      ) : null}

      {active && prog ? (
        <Card>
          <Txt k="label">Active program</Txt>
          <Txt k="h2">{active.name}</Txt>
          <Txt k="mute">Block {active.block} · week {prog.week} of {active.weeks}</Txt>
          <View style={{ gap: 8 }}>
            {prog.days.map(day => {
              const done = prog.doneIn(prog.week).has(day.id);
              const isNext = prog.next?.id === day.id;
              return (
                <Card key={day.id} style={{ backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'center', padding: 12 }}
                  onPress={open ? undefined : async () => {
                    const id = await startProgramSession(db, active, day, prog.week);
                    bump(); router.push({ pathname: '/workout', params: { id } });
                  }}>
                  <View style={{ flex: 1 }}>
                    <Txt k="h3">{day.name}</Txt>
                    {day.weekday != null && active.schedule === 'weekdays' ? <Txt k="small">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.weekday]}</Txt> : null}
                  </View>
                  <Txt k={done ? 'mute' : 'label'}>{done ? `✓ ${fmtDate(prog.sessions.find(s => s.day_id === day.id && s.week === prog.week)?.finished_at ?? 0)}` : isNext ? 'Next' : 'Start'}</Txt>
                </Card>
              );
            })}
            {!prog.days.length ? <Txt k="mute">No days yet. Open the program to add some.</Txt> : null}
          </View>
          <Btn title="Edit program" onPress={() => router.push({ pathname: '/program/[id]', params: { id: active.id } })} />
        </Card>
      ) : null}

      <Btn kind={active ? 'plain' : 'primary'} title={open ? 'Resume quick workout' : 'Quick workout'} onPress={quick} />

      <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
        <Txt k="h3">Programs</Txt>
        <Btn small title="+ New program" onPress={() => setCreating(true)} />
      </Row>
      {programs.map(p => (
        <Card key={p.id} onPress={() => router.push({ pathname: '/program/[id]', params: { id: p.id } })}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt k="h3">{p.name}</Txt>
            <Txt k="small">{p.active ? 'Active' : ''}</Txt>
          </Row>
          <Txt k="dim">{p.schedule === 'rotation' ? 'Rotation' : 'Fixed weekdays'} · {p.weeks}-week blocks</Txt>
        </Card>
      ))}
      {!programs.length ? <Txt k="mute">No programs yet. Create one, or import your RJ Program backup from Profile.</Txt> : null}

      <Sheet open={creating} onClose={() => setCreating(false)} title="New program">
        <Txt k="label">Name</Txt>
        <Field value={name} onChangeText={setName} placeholder="Upper / lower 4-day" />
        <Txt k="label">What comes next</Txt>
        <Seg value={schedule} onChange={setSchedule} options={[{ v: 'rotation', label: 'Rotation' }, { v: 'weekdays', label: 'Fixed weekdays' }]} />
        <Txt k="small">{schedule === 'rotation' ? 'Next unfinished day, then the next week. Missing a day never breaks it.' : 'Each day has a weekday; Home suggests today’s day first.'}</Txt>
        <Txt k="label">Weeks per block</Txt>
        <Field value={weeks} onChangeText={setWeeks} keyboardType="number-pad" />
        <Btn kind="primary" title="Create and add days" onPress={create} />
      </Sheet>
    </Screen>
  );
}
