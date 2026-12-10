import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Delta, withAvg } from '@/components/HomeCards';
import { LineChart } from '@/components/LineChart';
import { PlateLine } from '@/components/Plates';
import { Card, Chip, ConfirmBtn, Field, Row, Screen, Sheet, Txt } from '@/components/ui';
import { bestSetSeries, deleteWeighin, exercisesWithHistory, listWeighins, plateSetupOf } from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { fmtDate, fmtTime, fw } from '@/lib/util';

export default function Progress() {
  const { db, bump, unit, theme: t } = useApp();
  const [tab, setTab] = useState<'lifts' | 'weight'>('lifts');
  const exs = useData(exercisesWithHistory);
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const ex = exs?.find(e => e.id === sel) ?? exs?.[0];
  const series = useData(d => (ex ? bestSetSeries(d, ex.id) : Promise.resolve([])), [ex?.id]);
  const weigh = useData(listWeighins);
  const wAll = useMemo(() => withAvg(weigh ?? []).reverse(), [weigh]);
  const [platesFor, setPlatesFor] = useState<{ w: number; t: number } | null>(null);

  return (
    <Screen>
      <Txt k="h1">Progress</Txt>
      <Row>
        <Chip title="Lifts" on={tab === 'lifts'} onPress={() => setTab('lifts')} />
        <Chip title="Body weight" on={tab === 'weight'} onPress={() => setTab('weight')} />
      </Row>

      {tab === 'lifts' ? (
        !exs?.length ? <Card><Txt k="mute">Finish a workout and your lifts show up here.</Txt></Card> : (
          <>
            {ex && series ? (
              <Card>
                <Txt k="h2">{ex.name}</Txt>
                {ex.note ? <Txt k="dim">{ex.note}</Txt> : null}
                <LineChart legend={['Best set weight', 'Est. 1RM']} points={series.map(s => ({ t: s.t, v: s.w, v2: s.e, label: `${fw(s.w)}×${s.r} · e1RM ${Math.round(s.e)}` }))} />
                {series.length ? (
                  <Row gap={22} style={{ flexWrap: 'wrap' }}>
                    <View><Txt k="big" num>{fw(series[series.length - 1].w)}<Txt k="mute"> × {series[series.length - 1].r}</Txt></Txt><Txt k="small">Latest best set</Txt></View>
                    <View><Txt k="h2" num>{Math.round(Math.max(...series.map(s => s.e)))}</Txt><Txt k="small">Best est. 1RM, {unit}</Txt></View>
                    {series.length > 1 ? <Delta v={Math.round(series[series.length - 1].e - series[0].e)} label="e1RM since first" /> : null}
                  </Row>
                ) : null}
                <Txt k="small">Tap a row to see its plates</Txt>
                {[...series].reverse().slice(0, 8).map(s => (
                  <Pressable key={s.t} onPress={() => setPlatesFor({ w: s.w, t: s.t })} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderColor: t.line }}>
                    <Txt k="mute">{fmtDate(s.t)}</Txt><Txt num>{fw(s.w)} × {s.r}</Txt><Txt k="mute" num>{Math.round(s.e)}</Txt>
                  </Pressable>
                ))}
              </Card>
            ) : null}
            <Field value={q} onChangeText={setQ} placeholder="Search exercises" />
            {exs.filter(e => e.name.toLowerCase().includes(q.toLowerCase())).map(e => (
              <Pressable key={e.id} onPress={() => setSel(e.id)} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderColor: t.line }}>
                <Txt style={{ color: e.id === ex?.id ? t.acc : t.ink, flex: 1 }}>{e.name}</Txt>
                <Txt k="mute" num>{e.n}×</Txt>
              </Pressable>
            ))}
          </>
        )
      ) : (
        <>
          {!wAll.length ? <Card><Txt k="mute">Log weigh-ins from Home and they show up here.</Txt></Card> : (
            <Card style={{ paddingVertical: 4, gap: 0 }}>
              {wAll.map((x, i) => {
                const prev = wAll[i + 1];
                const d = prev ? Math.round((x.weight - prev.weight) * 10) / 10 : null;
                return (
                  <Row key={x.id} style={{ justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: i < wAll.length - 1 ? 1 : 0, borderColor: t.line }}>
                    <View>
                      <Txt num>{fw(x.weight)} <Txt k="small" style={{ color: d == null || d === 0 ? t.mute : d > 0 ? t.up : t.down }}>{d ? `${d > 0 ? '+' : ''}${fw(d)}` : ''}</Txt></Txt>
                      <Txt k="small">{fmtDate(x.ts, { weekday: 'short', month: 'short', day: 'numeric' })} · {fmtTime(x.ts)}</Txt>
                    </View>
                    <ConfirmBtn small title="Delete" confirm="Delete?" onPress={async () => { await deleteWeighin(db, x.id); bump(); }} />
                  </Row>
                );
              })}
            </Card>
          )}
        </>
      )}

      <Sheet open={!!platesFor} onClose={() => setPlatesFor(null)} title={platesFor ? `${fw(platesFor.w)} ${unit} on the bar` : ''}>
        {platesFor && ex ? <>
          <Txt k="mute">{ex.name} · {fmtDate(platesFor.t, { weekday: 'short', month: 'short', day: 'numeric' })}</Txt>
          <PlateLine total={platesFor.w} setup={plateSetupOf(ex, unit)} />
          <Txt k="small">Worked out from this exercise’s bar or sled setting.</Txt>
        </> : null}
      </Sheet>
    </Screen>
  );
}
