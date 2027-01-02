import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  addWeighin, bestSetSeries, getActiveProgram, liftsWithHistory, getOpenSession, listWeighins, programProgress,
  startProgramSession, trainingDays, type Weighin,
} from '@/db/repo';
import { openWorkout } from '@/lib/openWorkout';
import { useMe, useSocial, type FeedPage } from '@/lib/social';
import { useApp, useData } from '@/lib/store';
import { convert, exerciseUnit, weighinsIn } from '@/lib/units';
import { ago, DAY, fmtDate, fmtTime, fw, parseNum, startOfDay } from '@/lib/util';
import { LineChart } from './LineChart';
import { openPost } from './Post';
import { Btn, Card, Chip, Field, NUM, Row, Txt, useDisplay } from './ui';
import { WeighSheet } from './WeighSheet';

/* ---------- weigh-ins ---------- */
export function withAvg<T extends Pick<Weighin, 'ts' | 'weight'>>(rows: T[]) {
  return rows.map(x => {
    const win = rows.filter(y => y.ts <= x.ts && y.ts > x.ts - 7 * DAY);
    return { ...x, avg: win.reduce((a, b) => a + b.weight, 0) / win.length };
  });
}
const RANGES = { '2W': 14, '1M': 31, '3M': 92, All: 1e5 } as const;
/** The time when the card mounted; keeps render pure. */
const useNow = () => useState(() => Date.now())[0];

/** A change since some earlier point. `gain`: going up is good (a lift), so it's the green one. `unit`: after the number. */
export function Delta({ v, label, gain, unit }: { v: number | null; label: string; gain?: boolean; unit?: string }) {
  const { theme: t } = useApp();
  const font = useDisplay();
  if (v == null) return null;
  const r = Math.round(v * 10) / 10;
  return (
    <View>
      <Text style={[{ fontSize: 22, color: !r ? t.ink : r > 0 === !!gain ? t.down : t.up }, font('700'), NUM]}>{r > 0 ? '+' : ''}{fw(r)}{unit ? <Text style={[{ fontSize: 14 }, font('600')]}> {unit}</Text> : null}</Text>
      {label ? <Txt k="small">{label}</Txt> : null}
    </View>
  );
}

export function WeighTrendCard() {
  const { bodyUnit } = useApp();
  const rows = useData(listWeighins);
  const shown = useMemo(() => (rows ? weighinsIn(rows, bodyUnit) : undefined), [rows, bodyUnit]);
  return shown ? <WeighTrend rows={shown} unit={bodyUnit} empty="Log your first weigh-in and your trend shows up here." /> : null;
}

/** Weight over time: yours, or a friend's who shares it. `rows` are already in `unit`. */
export function WeighTrend({ rows, unit, empty }: { rows: Pick<Weighin, 'id' | 'ts' | 'weight'>[]; unit: string; empty: string }) {
  const [range, setRange] = useState<keyof typeof RANGES>('1M');
  const now = useNow();
  const all = useMemo(() => withAvg(rows), [rows]);
  const L = all[all.length - 1];
  const since = (d: number) => {
    const ref = [...all].reverse().find(x => x.ts <= now - d * DAY);
    return ref && L ? L.weight - ref.weight : null;
  };
  const week = since(7), month = since(30);
  const shown = all.filter(x => x.ts >= now - RANGES[range] * DAY);
  return (
    <Card>
      <Txt k="h3">Weigh-ins · {unit}</Txt>
      {!L ? <Txt k="mute">{empty}</Txt> : (
        <>
          <Row gap={12} style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><Txt k="big" num>{fw(L.weight)}<Txt k="mute"> {unit}</Txt></Txt><Txt k="small">Latest · {fmtDate(L.ts)}, {fmtTime(L.ts)}</Txt></View>
            <View style={{ flex: 1 }}><Txt k="h2" num>{fw(Math.round(L.avg * 10) / 10)}<Txt k="mute"> {unit}</Txt></Txt><Txt k="small">7-day average</Txt></View>
          </Row>
          {week == null && month == null ? null : (
            <Row gap={12}>
              {week == null ? null : <View style={{ flex: 1 }}><Delta v={week} unit={unit} label="vs a week ago" /></View>}
              <View style={{ flex: 1 }}><Delta v={month} unit={unit} label="vs a month ago" /></View>
            </Row>
          )}
          <Row style={{ flexWrap: 'wrap' }}>
            {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map(r => <Chip key={r} title={r} on={r === range} onPress={() => setRange(r)} />)}
          </Row>
          {shown.length ? (
            <LineChart legend={['Weigh-in', '7-day average']} unit={unit}
              points={shown.map(x => ({ t: x.ts, v: x.weight, v2: x.avg, label: `${fw(x.weight)} ${unit} · avg ${fw(Math.round(x.avg * 10) / 10)} ${unit}` }))} />
          ) : <Txt k="mute">No weigh-ins in this range.</Txt>}
        </>
      )}
    </Card>
  );
}

export function QuickWeighCard() {
  const { db, bump, bodyUnit: unit } = useApp();
  const rows = useData(listWeighins);
  const [v, setV] = useState('');
  const [other, setOther] = useState(false);
  const now = useNow();
  const stored = rows?.[rows.length - 1];
  const last = stored ? weighinsIn([stored], unit)[0] : undefined;
  const today = last && startOfDay(last.ts) === startOfDay(now);
  const log = async () => {
    const w = parseNum(v);
    if (!w || w <= 0) return;
    await addWeighin(db, Date.now(), w, unit);
    setV(''); bump();
  };
  return (
    <Card>
      <Txt k="h3">Weigh in</Txt>
      {today ? <Txt k="mute">Logged today: {fw(last!.weight)} {unit} at {fmtTime(last!.ts)}</Txt> : null}
      <Row>
        <Field big value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder={last ? fw(last.weight) : '0'} style={{ flex: 1 }}
          accessibilityLabel={`Weight in ${unit}`} onSubmitEditing={log} />
        <Btn kind="primary" title="Log" onPress={log} style={{ width: 96, minHeight: 60 }} />
      </Row>
      <Btn small title="Log for another day or time" onPress={() => setOther(true)} />
      <WeighSheet open={other} weight={v} onClose={() => setOther(false)} onSaved={() => setV('')} />
    </Card>
  );
}

/* ---------- next session ---------- */
export function NextSessionCard() {
  const { db, bump } = useApp();
  const data = useData(async d => {
    const open = await getOpenSession(d);
    const program = await getActiveProgram(d);
    const prog = program ? await programProgress(d, program) : null;
    return { open, program, prog };
  });
  if (!data) return null;
  const { open, program, prog } = data;
  if (open)
    return (
      <Card>
        <Txt k="label">Workout in progress</Txt>
        <Txt k="h2">{open.name}</Txt>
        <Txt k="mute">Started {fmtTime(open.started_at)}</Txt>
        <Btn kind="primary" title="Resume" onPress={() => openWorkout(async () => open.id)} />
      </Card>
    );
  if (!program || !prog?.days.length)
    return (
      <Card>
        <Txt k="h3">Start training</Txt>
        <Txt k="mute">Build a program, or start a new workout without one.</Txt>
        <Btn kind="primary" title="Go to Train" onPress={() => router.navigate('/train')} />
      </Card>
    );
  if (prog.blockDone)
    return (
      <Card>
        <Txt k="label">{program.name}</Txt>
        <Txt k="h2">Block {program.block} done</Txt>
        <Btn kind="primary" title="Review and start the next block" onPress={() => router.push({ pathname: '/program/[id]', params: { id: program.id } })} />
      </Card>
    );
  const next = prog.next!;
  return (
    <Card>
      <Txt k="label">Up next · {program.name}</Txt>
      <Txt k="h2">{next.name}</Txt>
      <Txt k="mute">Block {program.block} · week {prog.week} · {prog.days.filter(d => prog.doneIn(prog.week).has(d.id)).length} of {prog.days.length} days done</Txt>
      <Btn kind="primary" title={`Start ${next.name}`} onPress={() => openWorkout(() => startProgramSession(db, program, next, prog.week)).then(bump)} />
    </Card>
  );
}

/* ---------- consistency ---------- */
const WEEKS = 5;
const DAYS = Array.from({ length: 7 }, (_, i) => i);
/** Midnight `n` days after `t`, also when the clocks change in between. */
const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return startOfDay(d.getTime()); };
const weekStart = (t: number) => addDays(t, -new Date(t).getDay());

/** The last five weeks as a calendar: one row per week, the days you trained filled in. */
export function StreakCard() {
  const { theme: t } = useApp();
  const now = useNow();
  const rows = useData(d => trainingDays(d, 0));
  if (!rows) return null;
  const today = startOfDay(now), thisWeek = weekStart(now);
  const trained = new Set(rows.map(r => startOfDay(r.finished_at)));
  const perWeek = new Map<number, number>();
  for (const r of rows) { const w = weekStart(r.finished_at); perWeek.set(w, (perWeek.get(w) ?? 0) + 1); }
  // Weeks in a row with a workout. A week that's still going doesn't break it.
  let streak = 0;
  for (let w = perWeek.has(thisWeek) ? thisWeek : addDays(thisWeek, -7); perWeek.has(w); w = addDays(w, -7)) streak++;
  const count = perWeek.get(thisWeek) ?? 0;

  return (
    <Card>
      <Txt k="h3">Consistency</Txt>
      <Row gap={28}>
        <View><Txt k="h2" num>{count}</Txt><Txt k="small">{count === 1 ? 'workout' : 'workouts'} this week</Txt></View>
        <View><Txt k="h2" num>{streak}</Txt><Txt k="small">{streak === 1 ? 'week' : 'weeks'} in a row</Txt></View>
      </Row>
      <View style={{ gap: 4 }}>
        <Row gap={4}>
          {DAYS.map(i => <Txt key={i} k="small" style={{ flex: 1, textAlign: 'center' }}>{'SMTWTFS'[i]}</Txt>)}
        </Row>
        {Array.from({ length: WEEKS }, (_, i) => addDays(thisWeek, (i - WEEKS + 1) * 7)).map(w => (
          <View key={w} accessible accessibilityLabel={`Week of ${fmtDate(w)}: ${perWeek.get(w) ?? 0} workouts`} style={{ flexDirection: 'row', gap: 4 }}>
            {DAYS.map(i => {
              const day = addDays(w, i), on = trained.has(day), date = new Date(day).getDate();
              return (
                <View key={i} style={{
                  flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
                  borderColor: day === today ? t.acc : 'transparent', backgroundColor: on ? t.acc : day > today ? 'transparent' : t.s2,
                }}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[{ fontSize: date === 1 ? 11 : 13, fontWeight: on ? '700' : '500', color: on ? t.on : day > today ? t.dim : t.mute }, NUM]}>
                    {date === 1 ? fmtDate(day) : date}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <Txt k="small">{rows.length ? 'Filled days are days you trained. Today is outlined.' : 'Days you train get filled in.'}</Txt>
    </Card>
  );
}

/* ---------- strength movers ---------- */
export function MoversCard() {
  const { liftUnit } = useApp();
  // Each in its exercise's unit. Which gained most is compared in kg.
  const data = useData(async d => {
    const exs = await liftsWithHistory(d); // each machine on its own
    const out: { name: string; gain: number; now: number; reps: number; unit: string; kg: number }[] = [];
    for (const ex of exs) {
      const unit = exerciseUnit(ex, liftUnit);
      const s = await bestSetSeries(d, ex.id, ex.machine_id, unit);
      const recent = s.filter(x => x.t >= Date.now() - 30 * DAY);
      if (recent.length < 2) continue;
      const now = recent[recent.length - 1], gain = now.w - recent[0].w; // best-set weight
      out.push({ name: ex.machine_id ? `${ex.name} · ${ex.machine || 'Machine'}` : ex.name, gain, now: now.w, reps: now.r, unit, kg: convert(gain, unit, 'kg') });
    }
    return out.sort((a, b) => b.kg - a.kg).slice(0, 4);
  }, [liftUnit]);
  return (
    <Card>
      <Txt k="h3">Strength movers · 30 days</Txt>
      {!data?.length ? <Txt k="mute">Log an exercise twice in a month to see it here.</Txt> : data.map(m => (
        <Row key={m.name} style={{ justifyContent: 'space-between' }}>
          <Txt style={{ flex: 1 }} numberOfLines={1}>{m.name}</Txt>
          <Txt k="mute" num>{fw(m.now)} {m.unit} × {m.reps}</Txt>
          <Delta gain v={m.gain} unit={m.unit} label="" />
        </Row>
      ))}
    </Card>
  );
}

export function FriendsCard() {
  const me = useMe();
  if (me === undefined) return null;
  return (
    <Card>
      <Txt k="h3">Friends’ activity</Txt>
      {me ? <FriendsPosts me={me} /> : <Txt k="mute">Sign in under Profile to follow friends.</Txt>}
    </Card>
  );
}
function FriendsPosts({ me }: { me: string }) {
  const { data, msg } = useSocial<FeedPage>(me, 'feed', { whose: 'friends', how_many: 3 });
  const now = useNow();
  if (!data) return <Txt k="mute">{msg || 'Loading…'}</Txt>;
  if (!data.posts.length) return <Txt k="mute">Workouts from people you follow show up here.</Txt>;
  return (
    <>
      {data.posts.map(p => (
        <Pressable key={`${p.user_id}:${p.id}`} onPress={() => openPost(p, me)} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center' }}>
          <Txt numberOfLines={1}>@{p.handle} · {p.name}</Txt>
          <Txt k="small">{ago(p.finished_at, now)}</Txt>
        </Pressable>
      ))}
    </>
  );
}

export function EditHomeLink() {
  const { theme: t } = useApp();
  return (
    <Pressable onPress={() => router.push('/edit-home')} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', paddingLeft: 16 }}>
      <Text style={{ color: t.acc, fontWeight: '600' }}>Edit</Text>
    </Pressable>
  );
}
