import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable } from 'react-native';
import { CardioProgress } from '@/components/CardioProgress';
import { withAvg } from '@/components/HomeCards';
import { LiftCard, LiftList } from '@/components/Lifts';
import { PlateLine } from '@/components/Plates';
import { WeighSheet } from '@/components/WeighSheet';
import { Card, ConfirmBtn, Row, Screen, Seg, Sheet, Txt } from '@/components/ui';
import { bestSetSeries, deleteWeighin, liftKey, liftsWithHistory, listWeighins, plateSetupOf, type Weighin } from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { exerciseUnit, weighinsIn } from '@/lib/units';
import { fmtDate, fmtTime, fw } from '@/lib/util';

export default function Progress() {
  const { db, bump, bodyUnit, liftUnit, theme: t } = useApp();
  const [tab, setTab] = useState<'lifts' | 'cardio' | 'weight'>('lifts');
  // One per exercise and machine: each machine is its own lift, listed under its exercise.
  const exs = useData(liftsWithHistory);
  const lifts = useMemo(() => (exs ?? []).map(e => ({ key: liftKey(e.id, e.machine_id), exercise: e.name, machine: e.machine_id ? e.machine || 'Machine' : null, n: e.n })), [exs]);
  const [sel, setSel] = useState<string | null>(null);
  // Opened from one of your posts: show that lift. `at` tells a second tap on the same lift from the first.
  const { lift, machine, cardio, at } = useLocalSearchParams<{ lift?: string; machine?: string; cardio?: string; at?: string }>();
  const [opened, setOpened] = useState<string>();
  if ((lift || cardio) && at !== opened) { setOpened(at); if (cardio) setTab('cardio'); else { setSel(liftKey(lift!, machine)); setTab('lifts'); } }
  const ex = exs?.find(e => liftKey(e.id, e.machine_id) === sel) ?? exs?.[0];
  const name = ex ? `${ex.name}${ex.machine_id ? ` · ${ex.machine || 'Machine'}` : ''}` : '';
  const own = ex?.machine_id ? { note: ex.m_note, plate_setup: ex.m_plates, equipment: ex.equipment } : ex;
  const unit = exerciseUnit(ex, liftUnit); // each lift in its exercise's unit
  const series = useData(d => (ex ? bestSetSeries(d, ex.id, ex.machine_id, unit) : Promise.resolve([])), [ex?.id, ex?.machine_id, unit]);
  const weigh = useData(listWeighins);
  // Shown in the body-weight unit; `stored` is the weigh-in as typed, for editing.
  const wAll = useMemo(() => withAvg(weighinsIn((weigh ?? []).map(w => ({ ...w, stored: w })), bodyUnit)).reverse(), [weigh, bodyUnit]);
  const [editing, setEditing] = useState<Weighin | null>(null); // as stored
  const [editOpen, setEditOpen] = useState(false);
  const [platesFor, setPlatesFor] = useState<{ w: number; t: number } | null>(null);

  return (
    <Screen>
      <Txt k="h1">Progress</Txt>
      <Seg value={tab} onChange={setTab} options={[{ v: 'lifts', label: 'Lifts' }, { v: 'cardio', label: 'Cardio' }, { v: 'weight', label: 'Body weight' }]} />

      {tab === 'cardio' ? <CardioProgress open={cardio ? `${at ?? ''}|${cardio}` : undefined} /> : tab === 'lifts' ? (
        !exs?.length ? <Card><Txt k="mute">Finish a workout and your lifts show up here.</Txt></Card> : (
          <>
            {ex && series ? <LiftCard name={name} note={own?.note} series={series} unit={unit} onRow={setPlatesFor} /> : null}
            <LiftList lifts={lifts} sel={ex ? liftKey(ex.id, ex.machine_id) : undefined} onSel={setSel} />
          </>
        )
      ) : (
        <>
          {wAll.length ? <Txt k="mute">Tap a weigh-in to change its weight, day or time.</Txt> : null}
          {!wAll.length ? <Card><Txt k="mute">Log weigh-ins from Home and they show up here.</Txt></Card> : (
            <Card style={{ paddingVertical: 4, gap: 0 }}>
              {wAll.map((x, i) => {
                const prev = wAll[i + 1];
                const d = prev ? Math.round((x.weight - prev.weight) * 10) / 10 : null;
                return (
                  <Row key={x.id} style={{ justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: i < wAll.length - 1 ? 1 : 0, borderColor: t.line }}>
                    <Pressable onPress={() => { setEditing(x.stored); setEditOpen(true); }} accessibilityRole="button" accessibilityHint="Edit this weigh-in" style={{ flex: 1, gap: 2 }}>
                      <Txt num>{fw(x.weight)} {bodyUnit} <Txt k="small" style={{ color: d == null || d === 0 ? t.mute : d > 0 ? t.up : t.down }}>{d ? `${d > 0 ? '+' : ''}${fw(d)}` : ''}</Txt></Txt>
                      <Txt k="small">{fmtDate(x.ts, { weekday: 'short', month: 'short', day: 'numeric' })} · {fmtTime(x.ts)}</Txt>
                    </Pressable>
                    <ConfirmBtn small title="Delete" confirm="Delete?" onPress={async () => { await deleteWeighin(db, x.id); bump(); }} />
                  </Row>
                );
              })}
            </Card>
          )}
        </>
      )}

      <WeighSheet open={editOpen} entry={editing} onClose={() => setEditOpen(false)} />
      <Sheet open={!!platesFor} onClose={() => setPlatesFor(null)} title={platesFor ? `${fw(platesFor.w)} ${unit} on the bar` : ''}>
        {platesFor && ex && own ? <>
          <Txt k="mute">{name} · {fmtDate(platesFor.t, { weekday: 'short', month: 'short', day: 'numeric' })}</Txt>
          <PlateLine total={platesFor.w} setup={plateSetupOf(own, unit)} unit={unit} />
          <Txt k="small">{ex.machine_id ? 'Worked out from this machine’s bar or sled setting.' : 'Worked out from this exercise’s bar or sled setting.'}</Txt>
        </> : null}
      </Sheet>
    </Screen>
  );
}
