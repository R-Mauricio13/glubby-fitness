import { useState } from 'react';
import { View } from 'react-native';
import { DEFAULT_SCHEME, type Scheme } from '@/lib/training';
import { Btn, Field, Row, Seg, Sheet, Txt } from './ui';

/** Edit how an exercise's working sets are laid out. */
export function SchemeEditor({ open, onClose, initial, onSave, title }: {
  open: boolean; onClose: () => void; initial?: Scheme; onSave: (s: Scheme) => void; title: string;
}) {
  // The parent remounts this editor (via `key`) for each exercise, so state starts from `initial`.
  const s0 = initial ?? DEFAULT_SCHEME;
  const [type, setType] = useState<Scheme['type']>(s0.type);
  const [backPct, setBackPct] = useState(s0.type === 'topback' ? String(s0.backPct) : '85');
  const [sets, setSets] = useState(s0.type === 'straight' ? String(s0.sets) : '3');
  const [lo, setLo] = useState(s0.type === 'straight' ? String(s0.repsLo) : '8');
  const [hi, setHi] = useState(s0.type === 'straight' ? String(s0.repsHi) : '12');
  const [custom, setCustom] = useState<string[]>(s0.type === 'custom' ? s0.sets.map(x => x.reps) : ['8', '8', '8']);

  const save = () => {
    const n = (v: string, d: number) => Math.max(1, Math.round(+v || d));
    onSave(type === 'topback' ? { type, backPct: Math.min(100, n(backPct, 85)) }
      : type === 'straight' ? { type, sets: n(sets, 3), repsLo: n(lo, 8), repsHi: Math.max(n(lo, 8), n(hi, 12)) }
      : { type, sets: custom.map(r => ({ reps: r.trim() })) });
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Seg value={type} onChange={setType} options={[{ v: 'topback', label: 'Top + backdown' }, { v: 'straight', label: 'Straight' }, { v: 'custom', label: 'Custom' }]} />
      {type === 'topback' ? (
        <View style={{ gap: 6 }}>
          <Txt k="mute">One heavy top set, then a backdown at a % of it. Warm-ups are suggested from the top set.</Txt>
          <Txt k="label">Backdown %</Txt>
          <Field value={backPct} onChangeText={setBackPct} keyboardType="number-pad" />
        </View>
      ) : type === 'straight' ? (
        <View style={{ gap: 6 }}>
          <Txt k="mute">Same weight for every set, aiming for a rep range.</Txt>
          <Row>
            <View style={{ flex: 1, gap: 4 }}><Txt k="label">Sets</Txt><Field value={sets} onChangeText={setSets} keyboardType="number-pad" /></View>
            <View style={{ flex: 1, gap: 4 }}><Txt k="label">Reps from</Txt><Field value={lo} onChangeText={setLo} keyboardType="number-pad" /></View>
            <View style={{ flex: 1, gap: 4 }}><Txt k="label">to</Txt><Field value={hi} onChangeText={setHi} keyboardType="number-pad" /></View>
          </Row>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Txt k="mute">Define each set yourself, e.g. 12, 10, 8 or “AMRAP”.</Txt>
          {custom.map((r, i) => (
            <Row key={i}>
              <Txt k="label" style={{ width: 52 }}>Set {i + 1}</Txt>
              <Field value={r} onChangeText={v => setCustom(custom.map((x, j) => (j === i ? v : x)))} placeholder="reps" style={{ flex: 1 }} />
              <Btn small title="Remove" onPress={() => setCustom(custom.filter((_, j) => j !== i))} disabled={custom.length < 2} />
            </Row>
          ))}
          <Btn small title="+ Add a set" onPress={() => setCustom([...custom, custom[custom.length - 1] ?? '8'])} />
        </View>
      )}
      <Btn kind="primary" title="Save" onPress={save} />
    </Sheet>
  );
}
