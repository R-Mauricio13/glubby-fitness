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
          <LineChart legend={['Best set weight', 'Est. 1RM']} points={series.map(s => ({ t: s.t, v: s.w, v2: s.e, label: `${fw(s.w)}×${s.r} · e1RM ${Math.round(s.e)}` }))} />
          <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 22, rowGap: 10 }}>
            <View><Txt k="big" num>{fw(last.w)}<Txt k="mute"> × {last.r}</Txt></Txt><Txt k="small">Latest best set</Txt></View>
            <View><Txt k="h2" num>{Math.round(Math.max(...series.map(s => s.e)))}</Txt><Txt k="small">Best est. 1RM, {unit}</Txt></View>
            {series.length > 1 ? <Delta gain v={Math.round(last.e - series[0].e)} label="e1RM since first" /> : null}
          </Row>
          {onRow ? <Txt k="small">Tap a row to see its plates</Txt> : null}
          <View style={{ marginBottom: -8 }}><Rows top>{[...series].reverse().slice(0, 8).map(s => (
            <Pressable key={s.t} disabled={!onRow} onPress={() => onRow?.(s)} style={{ gap: 4, paddingVertical: 12 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt k="mute">{fmtDate(s.t)}</Txt><Txt num>{fw(s.w)} × {s.r}</Txt><Txt k="mute" num>{Math.round(s.e)}</Txt>
              </Row>
              {s.note?.trim() ? <Txt k="small">{s.note.trim()}</Txt> : null}
            </Pressable>
          ))}</Rows></View>
        </>
      )}
    </Card>
  );
}

/** Pick which lift to look at. `n` = workouts it was in. */
export function LiftList({ lifts, sel, onSel }: { lifts: { id: string; name: string; n: number }[]; sel?: string; onSel: (id: string) => void }) {
  const t = useTheme();
  const [q, setQ] = useState('');
  const found = lifts.filter(e => e.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Field value={q} onChangeText={setQ} placeholder="Search exercises" />
      <Card style={{ paddingVertical: 2 }}>
        {found.length ? null : <Txt k="mute" style={{ paddingVertical: 14 }}>No matches.</Txt>}
        <Rows>{found.map(e => (
        <Pressable key={e.id} onPress={() => onSel(e.id)} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 14 }}>
          <Txt style={{ color: e.id === sel ? t.acc : t.ink, flex: 1 }}>{e.name}</Txt>
          <Txt k="mute" num>{e.n}×</Txt>
        </Pressable>
        ))}</Rows>
      </Card>
    </>
  );
}
