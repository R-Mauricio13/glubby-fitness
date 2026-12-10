import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { ALIASES, EQUIPMENT, MUSCLES } from '@/data/exercises';
import { createCustomExercise, findExerciseByName, listExercises, type Exercise } from '@/db/repo';
import { PLATE_EQUIPMENT } from '@/db/schema';
import { useApp, useData } from '@/lib/store';
import { Btn, Chip, Field, Row, Sheet, Txt } from './ui';

const SHOWN = 80; // rows drawn at once, to keep the sheet quick

/** Exercises matching every word typed, in the name, muscle, equipment or other names. Matches on the name itself come first. */
function search(all: Exercise[], text: string, muscle: string | null) {
  const typed = text.trim().toLowerCase(), words = typed.split(/\s+/);
  const rank = (e: Exercise) => (e.name.toLowerCase().startsWith(typed) ? 0 : e.name.toLowerCase().includes(typed) ? 1 : 2);
  return all
    .filter(e => {
      if (muscle && e.muscle !== muscle) return false;
      const where = `${e.name} ${e.muscle} ${e.equipment} ${ALIASES[e.name] ?? ''}`.toLowerCase();
      return words.every(w => where.includes(w));
    })
    .sort((a, b) => rank(a) - rank(b));
}

/** Searchable library + custom exercises. Calls onPick with the chosen exercise. */
export function ExercisePicker({ open, onClose, onPick, title = 'Choose an exercise' }: {
  open: boolean; onClose: () => void; onPick: (ex: Exercise) => void; title?: string;
}) {
  const { db, bump, theme: t } = useApp();
  const all = useData(listExercises);
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [m2, setM2] = useState<string>('chest');
  const [eq, setEq] = useState<string>('machine');
  const list = useMemo(() => search(all ?? [], q, muscle), [all, q, muscle]);

  const addCustom = async () => {
    const name = q.trim();
    if (!name) return;
    const existing = await findExerciseByName(db, name);
    if (existing) { onPick(existing); return; }
    const id = await createCustomExercise(db, name, m2, eq, PLATE_EQUIPMENT.has(eq));
    bump();
    const ex = (await listExercises(db)).find(e => e.id === id);
    if (ex) onPick(ex);
    setAdding(false); setQ('');
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Field value={q} onChangeText={setQ} placeholder="Search or name a new exercise" autoCorrect={false} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip title="All" on={!muscle} onPress={() => setMuscle(null)} />
        {MUSCLES.map(m => <Chip key={m} title={m} on={muscle === m} onPress={() => setMuscle(m === muscle ? null : m)} />)}
      </ScrollView>
      {q.trim() && !(all ?? []).some(e => e.name.toLowerCase() === q.trim().toLowerCase()) ? (
        adding ? (
          <View style={{ gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: t.acc }}>
            <Txt k="label">New custom exercise: {q.trim()}</Txt>
            <Txt k="small">Muscle</Txt>
            <Row style={{ flexWrap: 'wrap' }}>{MUSCLES.map(m => <Chip key={m} title={m} on={m2 === m} onPress={() => setM2(m)} />)}</Row>
            <Txt k="small">Equipment</Txt>
            <Row style={{ flexWrap: 'wrap' }}>{EQUIPMENT.map(x => <Chip key={x} title={x} on={eq === x} onPress={() => setEq(x)} />)}</Row>
            <Btn kind="primary" title="Add and use it" onPress={addCustom} />
          </View>
        ) : <Btn title={`+ Add “${q.trim()}” as a custom exercise`} onPress={() => setAdding(true)} />
      ) : null}
      {list.slice(0, SHOWN).map(item => (
        <Pressable key={item.id} onPress={() => onPick(item)} accessibilityRole="button"
          style={({ pressed }) => ({ paddingVertical: 12, borderBottomWidth: 1, borderColor: t.line, opacity: pressed ? 0.6 : 1 })}>
          <Txt>{item.name}</Txt>
          <Txt k="small">{item.muscle} · {item.equipment}{item.is_custom ? ' · custom' : ''}</Txt>
        </Pressable>
      ))}
      {list.length > SHOWN ? <Txt k="mute">Showing {SHOWN} of {list.length}. Search or pick a muscle to see the rest.</Txt> : null}
      {!list.length ? <Txt k="mute">No matches.</Txt> : null}
    </Sheet>
  );
}
