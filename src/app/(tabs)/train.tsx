import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { IconNext } from '@/components/icons';
import { SavedWorkouts } from '@/components/SavedWorkouts';
import { Btn, Card, ConfirmBtn, Field, Row, Rows, Screen, Seg, Sheet, Txt } from '@/components/ui';
import {
  closeSession, createProgram, deleteSession, getOpenSession, listPrograms, loggedSets, programProgress, startProgramSession, startQuickSession,
  type Program, type Session,
} from '@/db/repo';
import { openWorkout } from '@/lib/openWorkout';
import { stopRest } from '@/lib/restTimer';
import { useApp, useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';
import { alpha } from '@/theme/themes';

export default function Train() {
  const { db, bump } = useApp();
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

      {active && prog ? <ActiveProgram program={active} prog={prog} open={open} onStart={start} onResume={resume} /> : null}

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

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * The active program as the hero of Train: accent-tinted, with an "Active" pill, block and week, a bar of this week's
 * days, the next day's Start, and every day (done ones ticked with their date). Other programs stay plain below.
 */
function ActiveProgram({ program: p, prog, open, onStart, onResume }: {
  program: Program; prog: Awaited<ReturnType<typeof programProgress>>; open: Session | null | undefined;
  onStart: (begin: () => Promise<string>) => void; onResume: (id: string) => void;
}) {
  const { db, theme: t } = useApp();
  const doneNow = prog.doneIn(prog.week);
  const doneCount = prog.days.filter(d => doneNow.has(d.id)).length;
  const runs = (dayId: string) => !!open && open.day_id === dayId && open.week === prog.week && open.block === p.block;
  const tap = (day: (typeof prog.days)[number]) => (runs(day.id) ? onResume(open!.id) : onStart(() => startProgramSession(db, p, day, prog.week)));
  const next = prog.next;
  const edit = () => router.push({ pathname: '/program/[id]', params: { id: p.id } });
  return (
    <View style={{ borderRadius: 18, borderWidth: 1.5, borderColor: t.acc, backgroundColor: alpha(t.acc, 0.1), padding: 16, gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ backgroundColor: t.acc, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Txt style={{ color: t.on, fontSize: 12, lineHeight: 16, fontWeight: '700' }}>Active</Txt>
        </View>
        <Txt k="mute" num>Block {p.block} · week {prog.week} of {p.weeks}</Txt>
      </Row>
      <Txt k="h2">{p.name}</Txt>
      {prog.days.length ? (
        <View style={{ gap: 6 }}>
          <Txt k="small" num>{prog.blockDone ? `Block ${p.block} done` : `${doneCount} of ${prog.days.length} days done this week`}</Txt>
          <View accessibilityRole="progressbar" aria-valuemin={0} aria-valuemax={prog.days.length} aria-valuenow={doneCount}
            style={{ height: 6, borderRadius: 3, backgroundColor: alpha(t.acc, 0.22), overflow: 'hidden' }}>
            <View style={{ width: `${(100 * doneCount) / prog.days.length}%`, height: '100%', borderRadius: 3, backgroundColor: t.acc }} />
          </View>
        </View>
      ) : null}
      {prog.blockDone ? <Btn kind="primary" title="Review and start the next block" onPress={edit} />
        : next ? <Btn kind="primary" title={runs(next.id) ? `Resume ${next.name}` : `Start ${next.name}`} onPress={() => tap(next)} /> : null}

      {prog.days.length ? (
        <View style={{ marginVertical: -4 }}>
          <Rows>{prog.days.map(day => {
            const done = doneNow.has(day.id), isNext = next?.id === day.id, running = runs(day.id);
            const when = done ? fmtDate(prog.sessions.find(s => s.day_id === day.id && s.week === prog.week)?.finished_at ?? 0) : null;
            return (
              <Pressable key={day.id} onPress={() => tap(day)} accessibilityRole="button"
                accessibilityLabel={`${day.name}${done ? ', done' : isNext ? ', up next' : ''}${running ? ', in progress' : ''}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
                  borderWidth: 1.5, borderColor: done || isNext || running ? t.acc : t.dim, backgroundColor: done ? t.acc : 'transparent' }}>
                  {done ? <Txt style={{ color: t.on, fontSize: 14, lineHeight: 18, fontWeight: '700' }}>✓</Txt> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt k="h3" style={done && !running ? { color: t.mute } : undefined}>{day.name}</Txt>
                  {day.weekday != null && p.schedule === 'weekdays' ? <Txt k="small">{WEEKDAYS[day.weekday]}</Txt> : null}
                </View>
                {running ? <Txt k="label" style={{ color: t.acc }}>In progress</Txt>
                  : when ? <Txt k="mute" num>{when}</Txt>
                  : isNext ? <Txt k="label" style={{ color: t.acc }}>Up next</Txt>
                  : null}
                <IconNext size={20} color={t.mute} />
              </Pressable>
            );
          })}</Rows>
        </View>
      ) : <Txt k="mute">No days yet. Open the program to add some.</Txt>}
      <Btn small kind="ghost" title="Edit program" onPress={edit} style={{ alignSelf: 'flex-start', marginLeft: -14, borderWidth: 0 }} />
    </View>
  );
}
