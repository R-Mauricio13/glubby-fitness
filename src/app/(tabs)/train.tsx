import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { IconNext } from '@/components/icons';
import { SavedWorkouts } from '@/components/SavedWorkouts';
import { Btn, Card, ConfirmBtn, Field, Row, Screen, Seg, Sheet, Txt } from '@/components/ui';
import {
  closeSession, createProgram, deleteSession, getOpenSession, listPrograms, loggedSets, programProgress, startProgramSession, startQuickSession, type Program,
} from '@/db/repo';
import { openWorkout } from '@/lib/openWorkout';
import { stopRest } from '@/lib/restTimer';
import { useApp, useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';

export default function Train() {
  const { db, bump, theme: t } = useApp();
  const data = useData(async d => {
    const programs = await listPrograms(d);
    const active = programs.find(p => p.active) ?? null;
    const open = await getOpenSession(d);
    return { programs, active, prog: active ? await programProgress(d, active) : null, open, logged: open ? await loggedSets(d, open.id) : 0 };
  });
  // What to start once the workout in progress is dealt with.
  const [waiting, setWaiting] = useState<(() => Promise<string>) | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [schedule, setSchedule] = useState<Program['schedule']>('rotation');
  const [weeks, setWeeks] = useState('4');

  if (!data) return null;
  const { programs, active, prog, open, logged } = data;

  const resume = (id: string) => openWorkout(async () => id);
  /** Only one workout runs at a time: with one in progress, ask what to do with it first. */
  const start = (begin: () => Promise<string>) => {
    if (open) setWaiting(() => begin);
    else void openWorkout(begin).then(bump);
  };
  const startAfter = async (putAway: typeof closeSession) => {
    const begin = waiting;
    if (!open || !begin) return;
    setWaiting(null);
    await openWorkout(async () => { await putAway(db, open.id); stopRest(db); return begin(); });
    bump();
  };
  const quick = () => start(() => startQuickSession(db));
  const create = async () => {
    const id = await createProgram(db, name, schedule, Math.max(1, Math.round(+weeks || 4)));
    setCreating(false); setName(''); bump();
    router.push({ pathname: '/program/[id]', params: { id } });
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt k="h1">Train</Txt>
        {active || open ? <Btn small title="Start new workout" onPress={quick} /> : null}
      </Row>
      {open ? (
        <Card>
          <Txt k="label">In progress</Txt>
          <Txt k="h2">{open.name}</Txt>
          <Btn kind="primary" title="Resume workout" onPress={() => resume(open.id)} />
          <ConfirmBtn title="Discard workout" confirm={logged ? `Tap again to discard the ${logged} ${logged === 1 ? 'set' : 'sets'} you logged` : 'Tap again to discard it'}
            onPress={async () => { await deleteSession(db, open.id); stopRest(db); bump(); }} />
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
              const running = !!open && open.day_id === day.id && open.week === prog.week && open.block === active.block;
              return (
                <Card key={day.id} onPress={() => (running ? resume(open.id) : start(() => startProgramSession(db, active, day, prog.week)))}
                  style={[{ backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
                    done && !running && { opacity: 0.6 }, (isNext || running) && { borderColor: t.acc, borderWidth: 1.5 }]}>
                  <View accessibilityLabel={done ? 'Done' : undefined} style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
                    borderWidth: 1.5, borderColor: done ? t.acc : t.dim, backgroundColor: done ? t.acc : 'transparent' }}>
                    {done ? <Txt style={{ color: t.on, fontSize: 14, lineHeight: 18, fontWeight: '700' }}>✓</Txt> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt k="h3">{day.name}</Txt>
                    {day.weekday != null && active.schedule === 'weekdays' ? <Txt k="small">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.weekday]}</Txt> : null}
                  </View>
                  {running ? <Txt k="label">In progress</Txt>
                    : done ? <Txt k="mute" num>{fmtDate(prog.sessions.find(s => s.day_id === day.id && s.week === prog.week)?.finished_at ?? 0)}</Txt>
                    : isNext ? <View style={{ backgroundColor: t.acc, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}><Txt style={{ color: t.on, fontWeight: '700', fontSize: 14 }}>Start</Txt></View>
                    : null}
                  <IconNext size={20} color={t.mute} />
                </Card>
              );
            })}
            {!prog.days.length ? <Txt k="mute">No days yet. Open the program to add some.</Txt> : null}
          </View>
          <Btn title="Edit program" onPress={() => router.push({ pathname: '/program/[id]', params: { id: active.id } })} />
        </Card>
      ) : null}

      {active || open ? null : <Btn kind="primary" title="Start new workout" onPress={quick} />}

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
          <Txt k="dim">{p.schedule === 'rotation' ? 'Rotation' : 'Fixed weekdays'} · {p.weeks}-week blocks{p.source ? ` · from ${p.source}` : ''}</Txt>
        </Card>
      ))}
      {!programs.length ? <Txt k="mute">No programs yet. Create one, or import your RJ Program backup from Profile.</Txt> : null}

      <SavedWorkouts open={open} start={start} />

      <Sheet open={!!waiting && !!open} onClose={() => setWaiting(null)} title={`${open?.name ?? 'A workout'} is still in progress`}>
        <Btn kind="primary" title={`Resume ${open?.name ?? ''}`} onPress={() => { setWaiting(null); if (open) void resume(open.id); }} />
        <Btn title={logged ? 'Finish it and start the new one' : 'Start the new one'} onPress={() => startAfter(closeSession)} />
        <Txt k="small">{logged ? `Saves the ${logged} ${logged === 1 ? 'set' : 'sets'} you logged to your history, without posting to the feed.` : 'Nothing is logged in it yet, so it’s simply removed.'}</Txt>
        {logged ? <ConfirmBtn title="Discard it and start the new one" confirm="Tap again to discard what you logged" onPress={() => startAfter(async (d, id) => { await deleteSession(d, id); })} /> : null}
      </Sheet>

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
