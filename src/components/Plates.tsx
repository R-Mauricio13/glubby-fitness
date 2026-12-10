import { Text, View } from 'react-native';
import { useApp } from '@/lib/store';
import { platesFor, PLATES, type PlateSetup } from '@/lib/training';
import { fw } from '@/lib/util';

/** One bar sleeve with its plates, biggest first, plus the per-side text. */
export function PlateLine({ total, setup }: { total: number; setup: PlateSetup }) {
  const { theme: t, unit } = useApp();
  if (!(total > 0)) return null;
  const r = platesFor(total, setup, unit);
  const mx = PLATES[unit][0];
  const words = r.under ? `Less than the ${fw(setup.base)} ${unit} bar/sled`
    : !r.stack.length ? (setup.base ? `Just the ${fw(setup.base)} ${unit} bar/sled` : 'No plates')
    : `${setup.both ? 'per side ' : 'one side '}${r.stack.map(fw).join(' + ')}${r.left > 0.01 ? ` · +${fw(r.left)} not makeable` : ''}`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30 }}>
      {r.stack.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 30, paddingRight: 8 }}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 13.5, height: 3, backgroundColor: t.line }} />
          <View style={{ width: 6, height: 12, borderRadius: 2, backgroundColor: t.dim, marginRight: 2 }} />
          {r.stack.map((v, i) => (
            <View key={i} style={{ width: 7, height: Math.round(10 + 18 * Math.sqrt(v / mx)), borderRadius: 2, backgroundColor: t.plate, borderWidth: 1, borderColor: t.acc }} />
          ))}
        </View>
      ) : null}
      <Text style={{ color: t.mute, fontSize: 12, fontVariant: ['tabular-nums'], flexShrink: 1 }}>{words}</Text>
    </View>
  );
}
