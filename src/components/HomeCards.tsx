import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  addWeighin, bestSetSeries, exercisesWithHistory, getActiveProgram, getOpenSession, listWeighins, programProgress,
  startProgramSession, trainingDays, type Weighin,
} from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { DAY, fmtDate, fmtTime, fw, parseNum, startOfDay } from '@/lib/util';
import { LineChart } from './LineChart';
import { Btn, Card, Chip, Field, NUM, Row, Txt } from './ui';

/* ---------- weigh-ins ---------- */
export function withAvg(rows: Weighin[]) {
  return rows.map(x => {
    const win = rows.filter(y => y.ts <= x.ts && y.ts > x.ts - 7 * DAY);
    return { ...x, avg: win.reduce((a, b) => a + b.weight, 0) / win.length };
  });
}
const RANGES = { '2W': 14, '1M': 31, '3M': 92, All: 1e5 } as const;
/** The time when the card mounted; keeps render pure. */
const useNow = () => useState(() => Date.now())[0];

export function Delta({ v, label }: { v: number | null; label: string }) {
  const { theme: t } = useApp();
  if (v == null) return null;
  const r = Math.round(v * 10) / 10;
  return (
    <View>
      <Text style={[{ fontSize: 22, fontWeight: '700', color: r > 0 ? t.up : r < 0 ? t.down : t.ink }, NUM]}>{r > 0 ? '+' : ''}{fw(r)}</Text>
      <Txt k="small">{label}</Txt>
    </View>
  );
}

export function WeighTrendCard() {
  const { unit } = useApp();
  const rows = useData(listWeighins);
  const [range, setRange] = useState<keyof typeof RANGES>('1M');
  const now = useNow();
  const all = useMemo(() => withAvg(rows ?? []), [rows]);
  if (!rows) return null;
  const L = all[all.length - 1];
  const since = (d: number) => {
    const ref = [...all].reverse().find(x => x.ts <= now - d * DAY);
    return ref && L ? L.weight - ref.weight : null;
  };
  const shown = all.filter(x => x.ts >= now - RANGES[range] * DAY);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}><Txt k="h3">Weigh-ins</Txt><Txt k="small">{unit}</Txt></Row>
      {!L ? <Txt k="mute">Log your first weigh-in and your trend shows up here.</Txt> : (
        <>
          <Row gap={22} style={{ flexWrap: 'wrap' }}>
            <View><Txt k="big" num>{fw(L.weight)}</Txt><Txt k="small">Latest · {fmtDate(L.ts)}, {fmtTime(L.ts)}</Txt></View>
            <View><Txt k="h2" num>{fw(Math.round(L.avg * 10) / 10)}</Txt><Txt k="small">7-day average</Txt></View>
            <Delta v={since(7)} label="vs a week ago" />
            <Delta v={since(30)} label="vs a month ago" />
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map(r => <Chip key={r} title={r} on={r === range} onPress={() => setRange(r)} />)}
          </Row>
          {shown.length ? (
            <LineChart legend={['Weigh-in', '7-day average']}
              points={shown.map(x => ({ t: x.ts, v: x.weight, v2: x.avg, label: `${fw(x.weight)} · avg ${fw(Math.round(x.avg * 10) / 10)}` }))} />
          ) : <Txt k="mute">No weigh-ins in this range.</Txt>}
        </>
      )}
    </Card>
  );
}

export function QuickWeighCard() {
  const { db, bump, unit } = useApp();
  const rows = useData(listWeighins);
  const [v, setV] = useState('');
  const now = useNow();
  const last = rows?.[rows.length - 1];
  const today = last && startOfDay(last.ts) === startOfDay(now);
  const log = async () => {
    const w = parseNum(v);
    if (!w || w <= 0) return;
    await addWeighin(db, Date.now(), w);
    setV(''); bump();
  };
  return (
    <Card>
      <Txt k="h3">Weigh in</Txt>
      {today ? <Txt k="mute">Logged {fw(last!.weight)} {unit} today at {fmtTime(last!.ts)}.</Txt> : null}
      <Row>
        <Field big value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder={last ? fw(last.weight) : '0'} style={{ flex: 1 }}
          accessibilityLabel={`Weight in ${unit}`} onSubmitEditing={log} />
        <Btn kind="primary" title="Log" onPress={log} style={{ width: 96, minHeight: 60 }} />
      </Row>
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
        <Btn kind="primary" title="Resume" onPress={() => router.push({ pathname: '/workout', params: { id: open.id } })} />
      </Card>
    );
  if (!program || !prog?.days.length)
    return (
      <Card>
        <Txt k="h3">Start training</Txt>
        <Txt k="mute">Build a program or jump into a quick workout.</Txt>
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
      <Btn kind="primary" title={`Start ${next.name}`} onPress={async () => {
        const id = await startProgramSession(db, program, next, prog.week);
        bump(); router.push({ pathname: '/workout', params: { id } });
      }} />
    </Card>
  );
}

/* ---------- streak ---------- */
export function StreakCard() {
  const { theme: t } = useApp();
  const weeks = 12;
  const now = useNow();
  const start = startOfDay(now - (weeks * 7 - 1) * DAY);
  const rows = useData(d => trainingDays(d, start));
  if (!rows) return null;
  const days = new Set(rows.map(r => startOfDay(r.finished_at)));
  // current streak in weeks with at least one session
  const weekOf = (ts: number) => Math.floor((startOfDay(now) - startOfDay(ts)) / (7 * DAY));
  const active = new Set(rows.map(r => weekOf(r.finished_at)));
  let streak = 0; while (active.has(streak)) streak++;
  const thisWeek = rows.filter(r => weekOf(r.finished_at) === 0).length;
  const cells = Array.from({ length: weeks * 7 }, (_, i) => startOfDay(now - (weeks * 7 - 1 - i) * DAY));
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt k="h3">Consistency</Txt>
        <Txt k="small">{streak} week streak · {thisWeek} this week</Txt>
      </Row>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {Array.from({ length: weeks }, (_, w) => (
          <View key={w} style={{ flex: 1, gap: 3 }}>
            {cells.slice(w * 7, w * 7 + 7).map(d => (
              <View key={d} style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: days.has(d) ? t.acc : t.s2 }} />
            ))}
          </View>
        ))}
      </View>
      <Txt k="small">Last 12 weeks, one square per day</Txt>
    </Card>
  );
}

/* ---------- strength movers ---------- */
export function MoversCard() {
  const { unit } = useApp();
  const data = useData(async d => {
    const exs = await exercisesWithHistory(d);
    const out: { name: string; gain: number; now: number }[] = [];
    for (const ex of exs) {
      const s = await bestSetSeries(d, ex.id);
      const recent = s.filter(x => x.t >= Date.now() - 30 * DAY);
      if (recent.length < 2) continue;
      out.push({ name: ex.name, gain: recent[recent.length - 1].e - recent[0].e, now: recent[recent.length - 1].e });
    }
    return out.sort((a, b) => b.gain - a.gain).slice(0, 4);
  });
  return (
    <Card>
      <Txt k="h3">Strength movers · 30 days</Txt>
      {!data?.length ? <Txt k="mute">Log an exercise twice in a month to see it here.</Txt> : data.map(m => (
        <Row key={m.name} style={{ justifyContent: 'space-between' }}>
          <Txt style={{ flex: 1 }} numberOfLines={1}>{m.name}</Txt>
          <Txt k="mute" num>{Math.round(m.now)} {unit} e1RM</Txt>
          <Delta v={Math.round(m.gain)} label="" />
        </Row>
      ))}
    </Card>
  );
}

export function FriendsCard() {
  return (
    <Card>
      <Txt k="h3">Friends’ activity</Txt>
      <Txt k="mute">Following and the feed arrive in phase 2.</Txt>
    </Card>
  );
}

export function EditHomeLink() {
  const { theme: t } = useApp();
  return (
    <Pressable onPress={() => router.push('/edit-home')} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 }}>
      <Text style={{ color: t.acc, fontWeight: '600' }}>Edit</Text>
    </Pressable>
  );
}
