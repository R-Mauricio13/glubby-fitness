import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { cardioSegments, cardioWithHistory, type Exercise } from '@/db/repo';
import {
  cardioConfig, cardioLine, cardioTotals, distOf, fieldsOf, fmtField, orderedTotals, parseSegment, type CardioConfig, type Dist, type FieldDef, type Segment,
} from '@/lib/cardio';
import { useApp, useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';
import { LiftList } from './Lifts';
import { LineChart } from './LineChart';
import { Card, Chip, Row, Rows, Txt } from './ui';

/** Lower is better for these: a faster pace. */
const LOWER = new Set(['pace', 'split']);
/** A chart's number: minutes for times, else as shown. */
const chartValue = (d: FieldDef, x: number) => (d.kind === 'time' || d.kind === 'pace' ? x / 60 : x);

/** Each workout's totals for one cardio exercise, oldest first, in `du`. */
function perWorkout(rows: { session_id: string; finished_at: number; data: string; note: string | null }[], cfg: CardioConfig, du: Dist) {
  const by = new Map<string, { t: number; note: string | null; segs: Segment[] }>();
  for (const r of rows) {
    const seg = parseSegment(r.data);
    if (!seg) continue;
    const w = by.get(r.session_id) ?? { t: r.finished_at, note: r.note, segs: [] };
    w.segs.push(seg);
    by.set(r.session_id, w);
  }
  const defs = fieldsOf(cfg);
  return [...by.values()].map(w => ({ t: w.t, note: w.note, totals: cardioTotals(w.segs, du, defs) }));
}

/**
 * Progress for cardio: pick an exercise, then the number to follow (time, distance, pace, incline…). One point per workout:
 * its total, or its average for numbers that don't add up.
 */
export function CardioProgress({ open }: { /** "time|exercise id": an exercise to show (from a post or a workout's page); a new time shows it again. */ open?: string }) {
  const { liftUnit } = useApp();
  const list = useData(cardioWithHistory);
  const [sel, setSel] = useState<string | null>(null);
  const [seen, setSeen] = useState<string>();
  if (open && open !== seen) { setSeen(open); setSel(open.slice(open.indexOf('|') + 1)); }
  const ex = list?.find(e => e.id === sel) ?? list?.[0];
  if (!list) return null;
  if (!list.length || !ex) return <Card><Txt k="mute">Log a cardio exercise in a workout, like Treadmill or Outdoor run, and it shows up here.</Txt></Card>;
  return (
    <>
      <CardioCard key={ex.id} ex={ex} du={distOf(cardioConfig(ex), liftUnit)} />
      <LiftList lifts={list.map(e => ({ key: e.id, exercise: e.name, machine: null, n: e.n }))} sel={ex.id} onSel={setSel} />
    </>
  );
}

function CardioCard({ ex, du }: { ex: Exercise; du: Dist }) {
  const cfg = cardioConfig(ex);
  const rows = useData(d => cardioSegments(d, ex.id), [ex.id]);
  const series = rows ? perWorkout(rows, cfg, du) : [];
  // Every number that has a value in some workout, in the exercise's order.
  const keys = new Set(series.flatMap(s => Object.keys(s.totals)));
  const fields = orderedTotals(Object.fromEntries([...keys].map(k => [k, 1])), cfg).map(x => x.def);
  const [pick, setPick] = useState<string | null>(null);
  const field = fields.find(f => f.key === pick) ?? fields.find(f => f.key === 'dist') ?? fields.find(f => f.key === 'time') ?? fields[0];
  if (!rows) return null;
  const pts = field ? series.filter(s => s.totals[field.key] != null) : [];
  const last = pts.at(-1);
  const vals = pts.map(s => s.totals[field!.key]);
  const best = vals.length ? (LOWER.has(field!.key) ? Math.min(...vals) : Math.max(...vals)) : null;
  const what = field ? (field.sum ? field.label : `Avg ${field.label.toLowerCase()}`) : '';
  return (
    <Card>
      <Txt k="h2">{ex.name}</Txt>
      {ex.note ? <Txt k="dim">{ex.note}</Txt> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {fields.map(f => <Chip key={f.key} title={f.label} on={f.key === field?.key} onPress={() => setPick(f.key)} />)}
      </ScrollView>
      {field && last ? (
        <>
          <LineChart legend={[`${what}${field.kind === 'time' || field.kind === 'pace' ? ', minutes' : ''}`]}
            points={pts.map(s => ({ t: s.t, v: chartValue(field, s.totals[field.key]), label: fmtField(field, s.totals[field.key], du) }))} />
          <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 22, rowGap: 10 }}>
            <View><Txt k="big" num>{fmtField(field, last.totals[field.key], du)}</Txt><Txt k="small">Latest · {what.toLowerCase()}</Txt></View>
            {best != null && pts.length > 1 ? <View><Txt k="h2" num>{fmtField(field, best, du)}</Txt><Txt k="small">{LOWER.has(field.key) ? 'Fastest' : 'Best'}</Txt></View> : null}
          </Row>
        </>
      ) : <Txt k="mute">No numbers logged yet.</Txt>}
      <View style={{ marginBottom: -8 }}><Rows top>{[...series].reverse().slice(0, 8).map(s => (
        <View key={s.t} style={{ gap: 4, paddingVertical: 12 }}>
          <Row style={{ justifyContent: 'space-between', gap: 12 }}>
            <Txt k="mute">{fmtDate(s.t)}</Txt><Txt num style={{ flex: 1, textAlign: 'right' }}>{cardioLine(s.totals, cfg, du)}</Txt>
          </Row>
          {s.note?.trim() ? <Txt k="small">{s.note.trim()}</Txt> : null}
        </View>
      ))}</Rows></View>
    </Card>
  );
}
