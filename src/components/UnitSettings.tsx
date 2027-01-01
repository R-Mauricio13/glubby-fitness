import { View } from 'react-native';
import { useApp } from '@/lib/store';
import type { Unit } from '@/lib/units';
import { Seg, Txt } from './ui';

const OPTIONS: { v: Unit; label: string }[] = [{ v: 'lb', label: 'lb' }, { v: 'kg', label: 'kg' }];

/** The two unit settings: body weight and lifting. Switching changes only how numbers show; each keeps the unit it was typed in. */
export function UnitSettings() {
  const { bodyUnit, setBodyUnit, liftUnit, setLiftUnit } = useApp();
  return (
    <>
      <View style={{ gap: 6 }}>
        <Txt k="label">Body weight</Txt>
        <Seg<Unit> value={bodyUnit} onChange={setBodyUnit} options={OPTIONS} />
      </View>
      <View style={{ gap: 6 }}>
        <Txt k="label">Lifting</Txt>
        <Seg<Unit> value={liftUnit} onChange={setLiftUnit} options={OPTIONS} />
      </View>
    </>
  );
}
