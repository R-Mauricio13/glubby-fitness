import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useApp } from '@/lib/store';
import { barFor, PLATES, stackTotal, type PlateSetup } from '@/lib/training';
import type { Unit } from '@/lib/units';
import { fw, parseNum } from '@/lib/util';
import { Btn, Chip, NUM, Row, Seg, Sheet, Txt, useDisplay } from './ui';
import { wheelSideways } from '@/lib/sideWheel';

type Props = {
  /** `setup` and every weight here are in `unit`, the exercise's. */
  exName: string; setup: PlateSetup; unit: Unit;
  /** Saved as you go, so the exercise keeps its bar, sides and plates. */
  onChange: (s: PlateSetup) => void;
  /** Where the weight goes, e.g. "as top set" or "for set 2". */
  target: string; onUse: (total: number) => void;
  /** Fill several sets at once; left out when there's only one to fill. */
  all?: { label: string; onUse: (total: number) => void };
};

/** Load the bar by tapping plates; tap one on the bar to take it off. Same layout as the RJ Program web app. */
export function PlateCalc({ open, onClose, ...rest }: Props & { open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="Plate calculator"><Body {...rest} /></Sheet>;
}

function Body({ exName, setup, unit, onChange, target, onUse, all }: Props) {
  const { theme: t } = useApp();
  const font = useDisplay();
  const plates = PLATES[unit];
  const stack = setup.stack ?? [];
  const bar = barFor(unit);
  const [other, setOther] = useState(setup.base && setup.base !== bar ? fw(setup.base) : '');
  const total = stackTotal(setup);
  const load = (next: number[]) => onChange({ ...setup, stack: next, unit });
  // Biggest plate nearest the collar; keep each plate's place in the stack so Undo still takes off the last one added.
  const onBar = stack.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const sum = stack.length
    ? `${setup.base ? `${fw(setup.base)} base + ` : ''}${setup.both ? '2 × ' : ''}(${stack.map(fw).join(' + ')})${setup.both ? ` = ${fw(total)}` : ''}`
    : setup.base ? `${fw(setup.base)} base only` : ' ';

  return (
    <>
      <Txt k="mute">{exName}</Txt>
      <View>
        <Row style={{ justifyContent: 'center', alignItems: 'baseline' }}>
          <Text style={[{ color: t.acc, fontSize: 56 }, font('700'), NUM]}>{fw(total)}</Text>
          <Txt k="mute">{unit}</Txt>
        </Row>
        <Txt k="mute" num style={{ textAlign: 'center' }}>{sum}</Txt>
      </View>

      <View style={{ height: 100, justifyContent: 'center' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: t.line }} />
        <ScrollView ref={wheelSideways} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ alignItems: 'center', gap: 2, paddingRight: 10 }}>
          <View style={{ width: 14, height: 26, borderRadius: 3, backgroundColor: t.dim, marginRight: 2 }} />
          {onBar.map(({ v, i }) => (
            <Pressable key={i} onPress={() => load(stack.filter((_, j) => j !== i))} accessibilityRole="button"
              accessibilityLabel={`Remove ${fw(v)} ${unit} plate`} style={{ height: 100, justifyContent: 'center' }}>
              {({ pressed }) => (
                <View style={{ width: v >= plates[0] / 2 ? 34 : 30, height: Math.round(34 + 62 * Math.sqrt(v / plates[0])), borderRadius: 5, borderWidth: 1,
                  borderColor: t.acc, backgroundColor: t.plate, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 }}>
                  <Text numberOfLines={1} style={[{ color: t.acc, fontSize: 11, fontWeight: '600' }, NUM]}>{fw(v)}</Text>
                </View>
              )}
            </Pressable>
          ))}
        </ScrollView>
        {!stack.length ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 0, alignItems: 'center' }}>
            <Txt k="dim" style={{ backgroundColor: t.s1, paddingHorizontal: 10 }}>Tap plates below to load the bar</Txt>
          </View>
        ) : null}
      </View>

      <Row gap={6}>
        {plates.map(v => (
          <Pressable key={v} onPress={() => load([...stack, v])} accessibilityRole="button" accessibilityLabel={`Add ${fw(v)} ${unit} plate`}
            style={({ pressed }) => ({ flex: 1, aspectRatio: 1, borderRadius: 99, borderWidth: 1, padding: 5,
              borderColor: pressed ? t.acc : t.line, backgroundColor: t.s2 })}>
            <View style={{ flex: 1, borderRadius: 99, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} style={[{ color: t.ink, fontSize: 14, fontWeight: '600' }, NUM]}>{fw(v)}</Text>
            </View>
          </Pressable>
        ))}
      </Row>
      <Row>
        <Btn small title="Undo" onPress={() => load(stack.slice(0, -1))} disabled={!stack.length} style={{ flex: 1 }} />
        <Btn small title="Clear" onPress={() => load([])} disabled={!stack.length} style={{ flex: 1 }} />
      </Row>

      <Txt k="label">Plates count</Txt>
      <Seg value={setup.both ? '2' : '1'} onChange={v => onChange({ ...setup, both: v === '2', unit })}
        options={[{ v: '2', label: 'Both sides ×2' }, { v: '1', label: 'One side' }]} />
      <Txt k="label">Bar / sled</Txt>
      <Row>
        {[0, bar].map(v => (
          <Chip key={v} title={v ? fw(v) : 'None'} on={setup.base === v} onPress={() => { setOther(''); onChange({ ...setup, base: v, unit }); }} />
        ))}
        <TextInput value={other} placeholder="Other" placeholderTextColor={t.dim} keyboardType="decimal-pad" accessibilityLabel="Bar or sled weight"
          onChangeText={s => { setOther(s); onChange({ ...setup, base: Math.max(0, parseNum(s) ?? 0), unit }); }}
          style={[{ flex: 1, minWidth: 0, height: 40, borderRadius: 10, borderWidth: 1, borderColor: other ? t.acc : t.line, backgroundColor: t.well,
            color: t.ink, textAlign: 'center', fontSize: 16, padding: 0 }, NUM]} />
      </Row>
      <Btn kind="primary" title={`Use ${fw(total)} ${unit} ${target}`} onPress={() => onUse(total)} disabled={!(total > 0)} />
      {all ? <Btn title={all.label} onPress={() => all.onUse(total)} disabled={!(total > 0)} /> : null}
    </>
  );
}
