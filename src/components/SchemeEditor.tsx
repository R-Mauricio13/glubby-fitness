import { useState } from 'react';
import { View } from 'react-native';
import { DEFAULT_SCHEME, isTyped, SUGGESTED_WARMUPS, warmupsOf, type Scheme } from '@/lib/training';
import { liftIn, unitOr, type Unit } from '@/lib/units';
import { fw } from '@/lib/util';
import { Btn, Field, Row, Seg, Sheet, Stepper, Txt } from './ui';

/**
 * One warm-up being edited: `pct` for a % of the top set, or `weight` for a typed weight (in the exercise's unit). `raw`: the
 * typed weight as saved, while `weight` shows it converted from the other unit; typing a new one drops it.
 */
type WarmRow = { typed: boolean; pct: string; weight: string; reps: string; raw?: { weight: number; unit: Unit } };

/** Edit how an exercise's sets are laid out, and its warm-ups. */
export function SchemeEditor({ open, onClose, initial, unit, onSave, title }: {
  open: boolean; onClose: () => void; initial?: Scheme; /** The exercise's. */ unit: Unit; onSave: (s: Scheme) => void; title: string;
}) {
  // The parent remounts this editor (via `key`) for each exercise, so state starts from `initial`.
  const s0 = initial ?? DEFAULT_SCHEME;
  const [type, setType] = useState<Scheme['type']>(s0.type);
  const [backPct, setBackPct] = useState(s0.type === 'topback' ? String(s0.backPct) : '85');
  const [sets, setSets] = useState(s0.type === 'straight' ? String(s0.sets) : '3');
  const [reps, setReps] = useState(s0.type === 'straight' ? String(s0.repsLo) : '10');
  const [upTo, setUpTo] = useState(s0.type === 'straight' && s0.repsHi > s0.repsLo ? String(s0.repsHi) : '');
  const [custom, setCustom] = useState<string[]>(s0.type === 'custom' ? s0.sets.map(x => x.reps) : ['10', '10', '10']);
  const [warm, setWarm] = useState<WarmRow[]>(() => warmupsOf(s0).map(w => {
    if (!isTyped(w)) return { typed: false, pct: String(w.pct), weight: '', reps: w.reps };
    const from = unitOr(w.unit, unit);
    return { typed: true, pct: '', weight: fw(liftIn(w.weight!, from, unit)), reps: w.reps, ...(from !== unit ? { raw: { weight: w.weight!, unit: from } } : {}) };
  }));
  const setRow = (i: number, v: Partial<WarmRow>) => setWarm(warm.map((x, j) => (j !== i ? x : 'weight' in v ? { ...x, ...v, raw: undefined } : { ...x, ...v })));

  const save = () => {
    const n = (v: string, d: number) => Math.max(1, Math.round(+v || d));
    const warmups = warm.flatMap(w => (w.typed
      ? (+w.weight > 0 ? [w.raw ? { pct: 0, reps: w.reps.trim(), ...w.raw } : { pct: 0, reps: w.reps.trim(), weight: Math.min(2000, +w.weight), unit }] : [])
      : (+w.pct > 0 ? [{ pct: Math.min(100, Math.max(1, Math.round(+w.pct))), reps: w.reps.trim() }] : [])));
    const lo = n(reps, 10);
    onSave(type === 'topback' ? { type, backPct: Math.min(100, n(backPct, 85)), warmups }
      : type === 'straight' ? { type, sets: n(sets, 3), repsLo: lo, repsHi: upTo.trim() ? Math.max(lo, n(upTo, lo)) : lo, warmups }
      : { type, sets: custom.map(r => ({ reps: r.trim() })), warmups });
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Seg value={type} onChange={setType} options={[{ v: 'straight', label: 'Sets × reps' }, { v: 'topback', label: 'Top + backdown' }, { v: 'custom', label: 'Custom' }]} />
      {type === 'topback' ? (
        <View style={{ gap: 6 }}>
          <Txt k="mute">One heavy top set, then a backdown at a % of it.</Txt>
          <Txt k="label">Backdown %</Txt>
          <Field value={backPct} onChangeText={setBackPct} keyboardType="number-pad" />
        </View>
      ) : type === 'straight' ? (
        <View style={{ gap: 6 }}>
          <Txt k="mute">Same target for every set, like 3 × 10. Add a range if you like, like 8 to 12.</Txt>
          {/* − and + so nobody needs the keyboard to add or remove a set. */}
          <Row>
            <View style={{ flex: 1, gap: 4 }}><Txt k="label">Sets</Txt><Row><Stepper value={sets} onChange={setSets} step={1} min={1} label="sets" /></Row></View>
            <View style={{ flex: 1, gap: 4 }}><Txt k="label">Reps</Txt><Row><Stepper value={reps} onChange={setReps} step={1} min={1} label="reps" /></Row></View>
          </Row>
          <Txt k="label">Up to (optional)</Txt>
          <Field value={upTo} onChangeText={setUpTo} keyboardType="number-pad" placeholder="e.g. 12" />
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Txt k="mute">Set each one yourself, like 12, 10, 8 or “AMRAP”.</Txt>
          {custom.map((r, i) => (
            <Row key={i}>
              <Txt k="label" style={{ width: 52 }}>Set {i + 1}</Txt>
              <Field value={r} onChangeText={v => setCustom(custom.map((x, j) => (j === i ? v : x)))} placeholder="reps" style={{ flex: 1 }} />
              <Btn small title="Remove" onPress={() => setCustom(custom.filter((_, j) => j !== i))} disabled={custom.length < 2} />
            </Row>
          ))}
          <Btn small title="+ Add a set" onPress={() => setCustom([...custom, custom[custom.length - 1] ?? '10'])} />
        </View>
      )}

      <View style={{ gap: 6, marginTop: 6 }}>
        <Txt k="label">Warm-ups</Txt>
        <Txt k="mute">
          {warm.length
            ? `Each is a weight you type, or a % of your ${type === 'topback' ? 'top set' : 'first set'} worked out in the workout.`
            : 'None. Add some if you warm up on this exercise.'}
        </Txt>
        {warm.map((w, i) => (
          <Row key={i}>
            <Txt k="label" style={{ width: 28 }}>W{i + 1}</Txt>
            <Btn small kind="ghost" title={w.typed ? unit : '%'} label={w.typed ? `Typed weight in ${unit}. Switch to a percent` : 'Percent of the top set. Switch to a typed weight'}
              onPress={() => setRow(i, { typed: !w.typed })} style={{ minWidth: 44 }} />
            {w.typed
              ? <Field value={w.weight} onChangeText={v => setRow(i, { weight: v })} keyboardType="decimal-pad" placeholder={unit} style={{ flex: 1 }} accessibilityLabel={`Warm-up ${i + 1} weight`} />
              : <Field value={w.pct} onChangeText={v => setRow(i, { pct: v })} keyboardType="number-pad" placeholder="%" style={{ flex: 1 }} accessibilityLabel={`Warm-up ${i + 1} percent`} />}
            <Txt k="mute">×</Txt>
            <Field value={w.reps} onChangeText={v => setRow(i, { reps: v })} placeholder="reps" style={{ flex: 1 }} accessibilityLabel={`Warm-up ${i + 1} reps`} />
            <Btn small title="Remove" onPress={() => setWarm(warm.filter((_, j) => j !== i))} />
          </Row>
        ))}
        <Row>
          <Btn small title="+ Add warm-up" style={{ flex: 1 }}
            onPress={() => setWarm([...warm, { typed: false, pct: warm.length ? String(Math.min(95, +warm[warm.length - 1].pct + 20 || 60)) : '50', weight: '', reps: warm.length ? '3' : '8' }])} />
          {!warm.length ? (
            <Btn small title="50% × 8, 80% × 2–4" style={{ flex: 1 }} onPress={() => setWarm(SUGGESTED_WARMUPS.map(w => ({ typed: false, pct: String(w.pct), weight: '', reps: w.reps })))} />
          ) : null}
        </Row>
      </View>
      <Btn kind="primary" title="Save" onPress={save} />
    </Sheet>
  );
}
