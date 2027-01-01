import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { addSwap, parseSwaps, setSwaps, swapOptions, type Exercise, type SwapOption } from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { exerciseUnit, liftIn, type Unit } from '@/lib/units';
import { fw } from '@/lib/util';
import { ExercisePicker } from './ExercisePicker';
import { Btn, Rows, Sheet, Txt } from './ui';

/** Its best set last time, in the exercise's unit. */
const lastOf = (o: SwapOption, lifting: Unit) => {
  const u = exerciseUnit(o, lifting);
  return o.last_r ? `Last ${fw(liftIn(o.last_w, o.last_u, u))} ${u} × ${o.last_r} · ${o.times} workout${o.times === 1 ? '' : 's'}` : 'Never done';
};

/**
 * Swap in a program workout: the slot's hand-picked list first, the full library one tap away. `current` is today's
 * exercise; picking it again does nothing. Loads while closed, so pass the page you're on and the sheet opens full.
 */
export function SwapSheet({ open, onClose, peId, current, onPick, onBrowse, onEdit }: {
  open: boolean; onClose: () => void; peId: string | null; current: Exercise | null;
  onPick: (ex: Exercise) => void; onBrowse: () => void; onEdit: () => void;
}) {
  const { liftUnit, theme: t } = useApp();
  const data = useData(d => (peId ? swapOptions(d, peId, current?.id) : Promise.resolve(null)), [peId, current?.id]);
  const list = data?.list ?? [];
  return (
    <Sheet open={open} onClose={onClose} title={`Swap ${current?.name ?? ''}`}>
      {list.length > 1 ? <Txt k="mute">Your picks for this spot in the program.</Txt>
        : data ? <Txt k="mute">No picks for this spot yet. Add some, or browse the whole library.</Txt> : null}
      <Rows>{list.map(o => {
        const on = o.id === current?.id;
        return (
          <Pressable key={o.id} onPress={() => (on ? onClose() : onPick(o))} accessibilityRole="radio" aria-checked={on}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? t.acc : t.line, alignItems: 'center', justifyContent: 'center' }}>
              {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.acc }} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt style={on ? { color: t.acc } : undefined}>{o.name}{on ? ' · today' : ''}</Txt>
              <Txt k="small" num>{lastOf(o, liftUnit)}</Txt>
            </View>
          </Pressable>
        );
      })}</Rows>
      <Btn kind="primary" title="Browse all exercises" onPress={onBrowse} />
      <Btn title="Edit this list" onPress={onEdit} />
    </Sheet>
  );
}

/** Edit a program slot's swap list: remove picks, add from the library. The slot's own exercise always stays. */
export function SwapListSheet({ open, onClose, peId, name }: { open: boolean; onClose: () => void; peId: string | null; name: string }) {
  const { db, bump, liftUnit } = useApp();
  const [adding, setAdding] = useState(false);
  const data = useData(d => (peId ? swapOptions(d, peId) : Promise.resolve(null)), [peId]);
  const pe = data?.pe;
  const remove = async (id: string) => {
    if (!pe) return;
    await setSwaps(db, pe.id, parseSwaps(pe.swaps).filter(x => x !== id));
    bump();
  };
  return (
    <>
      <Sheet open={open && !adding} onClose={onClose} title={`Swap list · ${name}`}>
        <Txt k="mute">These show first when you tap Swap during this workout.</Txt>
        <Rows>{(data?.list ?? []).map(o => (
          <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt>{o.name}</Txt>
              <Txt k="small" num>{o.id === pe?.exercise_id ? 'In the program' : lastOf(o, liftUnit)}</Txt>
            </View>
            {o.id === pe?.exercise_id ? null : <Btn small kind="ghost" title="Remove" onPress={() => remove(o.id)} />}
          </View>
        ))}</Rows>
        <Btn kind="primary" title="+ Add exercises" onPress={() => setAdding(true)} />
        <Btn title="Done" onPress={onClose} />
      </Sheet>
      <ExercisePicker open={open && adding} onClose={() => setAdding(false)} title="Add to the swap list"
        onPick={async ex => { setAdding(false); if (pe) { await addSwap(db, pe.id, ex.id); bump(); } }} />
    </>
  );
}
