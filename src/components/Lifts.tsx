import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/lib/store';
import type { Unit } from '@/lib/units';
import { fmtDate, fw } from '@/lib/util';
import { Delta } from './HomeCards';
import { LineChart } from './LineChart';
import { Card, Field, Row, Rows, Txt } from './ui';

/**
 * The best set of one workout, in the unit shown: `w` rounded for showing, `e` its estimated 1RM from the exact weight. `note`:
 * that workout's note for the exercise (your own lifts only).
 */
export type LiftPoint = { t: number; w: number; r: number; e: number; note?: string | null };

/** How one lift is going: chart, latest and best, and the last workouts. Used for your own lifts and for a friend's. */
export function LiftCard({ name, note, series, unit, onRow }: {
  name: string; note?: string | null; series: LiftPoint[]; unit: Unit; onRow?: (s: LiftPoint) => void;
}) {
  const last = series.at(-1);
  return (
    <Card>
      <Txt k="h2">{name}</Txt>
      {note ? <Txt k="dim">{note}</Txt> : null}
      {!last ? <Txt k="mute">No sets with a weight, so there’s no strength chart.</Txt> : (
        <>
          <LineChart legend={[`Best set · ${unit}`, `Est. 1RM · ${unit}`]} unit={unit}
            points={series.map(s => ({ t: s.t, v: s.w, v2: s.e, label: `${fw(s.w)} ${unit} × ${s.r} · e1RM ${Math.round(s.e)} ${unit}` }))} />
          <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 22, rowGap: 10 }}>
            <View><Txt k="big" num>{fw(last.w)}<Txt k="mute"> {unit} × {last.r}</Txt></Txt><Txt k="small">Latest best set</Txt></View>
            <View><Txt k="h2" num>{Math.round(Math.max(...series.map(s => s.e)))}<Txt k="mute"> {unit}</Txt></Txt><Txt k="small">Best est. 1RM</Txt></View>
            {series.length > 1 ? <Delta gain v={Math.round(last.e - series[0].e)} unit={unit} label="e1RM since first" /> : null}
          </Row>
          {onRow ? <Txt k="small">Tap a row to see its plates</Txt> : null}
          <View style={{ marginBottom: -8 }}><Rows top>{[...series].reverse().slice(0, 8).map(s => (
            <Pressable key={s.t} disabled={!onRow} onPress={() => onRow?.(s)} style={{ gap: 4, paddingVertical: 12 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt k="mute">{fmtDate(s.t)}</Txt><Txt num>{fw(s.w)} {unit} × {s.r}</Txt><Txt k="mute" num>e1RM {Math.round(s.e)}</Txt>
              </Row>
              {s.note?.trim() ? <Txt k="small">{s.note.trim()}</Txt> : null}
            </Pressable>
          ))}</Rows></View>
        </>
      )}
    </Card>
  );
}

/** A lift in the list: an exercise, on one machine or without one (`machine` null). `key` tells them apart; `n` = workouts it was in. */
export type LiftRow = { key: string; exercise: string; machine: string | null; n: number };

/**
 * Pick which lift to look at. An exercise's machines are grouped under it, each its own line; without machines it's one
 * line as before. Latest first, by the first line of each exercise.
 */
export function LiftList({ lifts, sel, onSel }: { lifts: LiftRow[]; sel?: string; onSel: (key: string) => void }) {
  const t = useTheme();
  const [q, setQ] = useState('');
  const groups = new Map<string, LiftRow[]>();
  for (const l of lifts) groups.set(l.exercise, [...(groups.get(l.exercise) ?? []), l]);
  const find = q.trim().toLowerCase();
  const found = [...groups.entries()].map(([name, rows]) => {
    const all = name.toLowerCase().includes(find);
    return { name, rows: all ? rows : rows.filter(r => r.machine?.toLowerCase().includes(find)) };
  }).filter(g => g.rows.length);
  /** `n` null: the exercise's name above its machines, when it has no workouts without one (it opens the first machine). */
  const line = (key: string, label: string, n: number | null, indent: boolean) => {
    const on = n != null && key === sel;
    return (
      <Pressable key={n == null ? `${key}:name` : key} onPress={() => onSel(key)} accessibilityRole="button" aria-selected={on}
        style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: indent ? 10 : 14, paddingLeft: indent ? 16 : 0 }}>
        <Txt k={indent && !on ? 'dim' : 'body'} style={on ? { color: t.acc, flex: 1 } : { flex: 1 }}>{label}</Txt>
        {n == null ? null : <Txt k="mute" num>{n}×</Txt>}
      </Pressable>
    );
  };
  return (
    <>
      <Field value={q} onChangeText={setQ} placeholder="Search exercises" />
      <Card style={{ paddingVertical: 2 }}>
        {found.length ? null : <Txt k="mute" style={{ paddingVertical: 14 }}>No matches.</Txt>}
        <Rows>{found.map(({ name, rows }) => {
          const plain = rows.find(r => !r.machine), machines = rows.filter(r => r.machine);
          if (!machines.length) return line(plain!.key, name, plain!.n, false);
          return (
            <View key={name} style={{ paddingBottom: 6 }}>
              {line(plain?.key ?? machines[0].key, name, plain ? plain.n : null, false)}
              {machines.map(m => line(m.key, m.machine!, m.n, true))}
            </View>
          );
        })}</Rows>
      </Card>
    </>
  );
}
