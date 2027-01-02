import { useState } from 'react';
import { TextInput, View } from 'react-native';
import type { Exercise } from '@/db/repo';
import {
  boxNum, boxValue, cardioConfig, distOf, minSec, planText, secondsOf, segmentCount, segmentIn, shownFields, unitText, type Dist, type FieldDef,
} from '@/lib/cardio';
import { useApp, useTheme } from '@/lib/store';
import type { Scheme } from '@/lib/training';
import { Btn, NUM, Row, Sheet, Stepper, Txt } from './ui';

const isClock = (d: FieldDef) => d.kind === 'time' || d.kind === 'pace';

/** A cardio slot's scheme: 1 × 1 straight sets for older apps, `sets` = segments to start with, and the target. */
export const cardioScheme = (segments: number, target: Record<string, number>, du: Dist): Scheme =>
  ({ type: 'straight', sets: segments, repsLo: 1, repsHi: 1, warmups: [], cardio: { ...(Object.keys(target).length ? { target } : {}), du } });

/** The line under a cardio exercise in a program: "Target 20:00 · 2 mi" or "No target", and its segments. */
export const cardioPlanText = (s: Scheme, ex: Exercise, lift: 'lb' | 'kg') => { const cfg = cardioConfig(ex); return planText(s, cfg, distOf(cfg, lift)); };

/**
 * The optional target for a cardio exercise in a program (or saved workout): a number for any of its fields, and how many
 * segments the workout starts with. Shown in the workout next to last time.
 */
export function CardioTargetEditor({ open, onClose, ex, initial, onSave }: {
  open: boolean; onClose: () => void; ex: Exercise | null; initial?: Scheme; onSave: (s: Scheme) => void;
}) {
  const { liftUnit } = useApp();
  const t = useTheme();
  // The parent remounts this editor (via `key`) for each exercise, so state starts from `initial`.
  const cfg = cardioConfig(ex), du = distOf(cfg, liftUnit), fields = shownFields(cfg);
  const [segments, setSegments] = useState(String(initial ? segmentCount({ ...initial, extra: 0 }) : 1));
  const [boxes, setBoxes] = useState<Record<string, string>>(() => {
    const plan = initial?.cardio, out: Record<string, string> = {};
    if (!plan?.target) return out;
    for (const [k, x] of Object.entries(segmentIn({ du: plan.du ?? du, v: plan.target }, du))) {
      const d = fields.find(f => f.key === k);
      if (d && isClock(d)) { const m = minSec(x); out[`${k}.m`] = m.m; out[`${k}.s`] = m.s; } else if (d) out[k] = boxValue(d, x);
    }
    return out;
  });
  const set = (k: string, v: string) => setBoxes(b => ({ ...b, [k]: v.replace(',', '.').replace(/[^\d.]/g, '') }));
  const box = { minWidth: 0, height: 48, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, color: t.ink, fontSize: 18, textAlign: 'center' as const };

  const save = () => {
    const target: Record<string, number> = {};
    for (const f of fields) {
      const x = isClock(f) ? secondsOf(boxes[`${f.key}.m`], boxes[`${f.key}.s`]) : boxNum(boxes[f.key]);
      if (x != null && x > 0) target[f.key] = Math.min(f.max, x);
    }
    onSave(cardioScheme(Math.min(20, Math.max(1, Math.round(+segments || 1))), target, du));
  };

  return (
    <Sheet open={open} onClose={onClose} title={ex?.name ?? ''}>
      <Txt k="mute">A target is optional: fill in only what you aim for, like 20 minutes, or 2 {du} at 12%. It shows in the workout next to last time.</Txt>
      {fields.map(f => (
        <View key={f.key} style={{ gap: 4 }}>
          <Txt k="label">{f.label}{unitText(f, du) ? ` · ${unitText(f, du)}` : ''}</Txt>
          {isClock(f) ? (
            <Row gap={6}>
              <TextInput value={boxes[`${f.key}.m`] ?? ''} onChangeText={v => set(`${f.key}.m`, v)} keyboardType="number-pad" placeholder="min" placeholderTextColor={t.dim}
                accessibilityLabel={`Target ${f.label.toLowerCase()}, minutes`} style={[box, { flex: 1 }, NUM]} />
              <Txt k="mute">:</Txt>
              <TextInput value={boxes[`${f.key}.s`] ?? ''} onChangeText={v => set(`${f.key}.s`, v)} keyboardType="number-pad" placeholder="sec" placeholderTextColor={t.dim}
                accessibilityLabel={`Target ${f.label.toLowerCase()}, seconds`} style={[box, { flex: 1 }, NUM]} />
            </Row>
          ) : (
            <TextInput value={boxes[f.key] ?? ''} onChangeText={v => set(f.key, v)} keyboardType="decimal-pad" placeholder="—" placeholderTextColor={t.dim}
              accessibilityLabel={`Target ${f.label.toLowerCase()}`} style={[box, NUM]} />
          )}
        </View>
      ))}
      {!fields.length ? <Txt k="mute">This exercise has no fields switched on. Pick them on its page in a workout.</Txt> : null}
      <View style={{ gap: 4 }}>
        <Txt k="label">Segments to start with</Txt>
        <Row><Stepper value={segments} onChange={setSegments} step={1} min={1} label="segments" /></Row>
        <Txt k="small">One for a steady session; more for intervals. You can add more in the workout.</Txt>
      </View>
      <Row>
        <Btn title="No target" style={{ flex: 1 }} onPress={() => setBoxes({})} />
        <Btn kind="primary" title="Save" style={{ flex: 1 }} onPress={save} />
      </Row>
    </Sheet>
  );
}
