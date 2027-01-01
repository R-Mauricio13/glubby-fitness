import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addMachine, deleteMachine, listMachines, updateMachine, type Exercise, type Machine } from '@/db/repo';
import { useApp, useData, useTheme } from '@/lib/store';
import { alpha } from '@/theme/themes';
import { Btn, ConfirmBtn, Field, NUM, Row, Rows, Sheet, Txt } from './ui';

/**
 * Which machine an exercise is on today. Nothing but a small "+ Machine" until the exercise has machines; then one chip
 * each (and "No machine"), so switching is one tap. "Edit" opens the sheet to add, rename and delete them.
 */
export function MachinePicker({ ex, machineId, onPick }: { ex: Exercise; machineId: string | null; onPick: (id: string | null) => void }) {
  const t = useTheme();
  const [rev, setRev] = useState(0); // the list is read here only: refresh it after a change without reloading the workout
  const machines = useData(d => listMachines(d, ex.id), [ex.id, rev]);
  const [open, setOpen] = useState(false);
  if (!machines) return null;
  const changed = () => setRev(r => r + 1);
  // Renaming or deleting today's machine changes the page too: the workout reloads (deleted, it's on no machine).
  const sheet = <MachineSheet open={open} onClose={() => setOpen(false)} ex={ex} machines={machines}
    onChanged={(id, deleted) => { changed(); if (id === machineId) onPick(deleted ? null : id); }}
    onAdded={id => { setOpen(false); changed(); onPick(id); }} />;

  if (!machines.length)
    return (
      <Row>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Add a machine for ${ex.name}`}
          style={({ pressed }) => ({ minHeight: 32, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: t.line, opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ color: t.mute, fontSize: 13, fontWeight: '500' }}>+ Machine</Text>
        </Pressable>
        {sheet}
      </Row>
    );
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Machine" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      {machines.map(m => <Pick key={m.id} title={m.name} on={m.id === machineId} onPress={() => m.id !== machineId && onPick(m.id)} />)}
      <Pick title="No machine" on={!machines.some(m => m.id === machineId)} onPress={() => machineId && onPick(null)} />
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Edit machines for ${ex.name}`}
        style={({ pressed }) => ({ minHeight: 34, paddingHorizontal: 10, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: t.acc, fontSize: 14, fontWeight: '600' }}>Edit</Text>
      </Pressable>
      {sheet}
    </View>
  );
}

function Pick({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" aria-checked={on}
      style={({ pressed }) => ({ minHeight: 34, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', borderWidth: 1,
        borderColor: on ? t.acc : t.line, backgroundColor: on ? alpha(t.acc, 0.13) : t.s1, opacity: pressed ? 0.7 : 1 })}>
      <Text style={[{ color: on ? t.acc : t.mute, fontSize: 14, fontWeight: on ? '600' : '500' }, NUM]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

/** Add, rename and delete an exercise's machines. A new one is picked for today. */
function MachineSheet({ open, onClose, ex, machines, onChanged, onAdded }: {
  open: boolean; onClose: () => void; ex: Exercise; machines: Machine[]; onChanged: (id: string, deleted: boolean) => void; onAdded: (id: string) => void;
}) {
  const { db } = useApp();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const add = async () => {
    const id = await addMachine(db, ex.id, name);
    if (!id) return;
    setName('');
    onAdded(id);
  };
  const rename = async () => {
    const e = editing!;
    if (e.name.trim()) await updateMachine(db, e.id, { name: e.name.trim().slice(0, 60) });
    setEditing(null);
    onChanged(e.id, false);
  };
  return (
    <Sheet open={open} onClose={() => { setEditing(null); onClose(); }} title={`Machines · ${ex.name}`}>
      <Txt k="mute">{machines.length ? 'Each machine keeps its own note, plates and progress.'
        : 'Add the machines you use for this exercise, like two brands at your gym. Each keeps its own note, plates and progress.'}</Txt>
      {machines.length ? (
        <Rows>{machines.map(m => editing?.id === m.id ? (
          <View key={m.id} style={{ gap: 8, paddingVertical: 10 }}>
            <Field value={editing.name} onChangeText={v => setEditing({ id: m.id, name: v })} autoFocus maxLength={60} accessibilityLabel="Machine name"
              onSubmitEditing={rename} returnKeyType="done" />
            <Row>
              <Btn small title="Cancel" style={{ flex: 1 }} onPress={() => setEditing(null)} />
              <Btn small kind="primary" title="Save" style={{ flex: 1 }} onPress={rename} />
            </Row>
          </View>
        ) : (
          <Row key={m.id} style={{ paddingVertical: 8 }}>
            <Txt style={{ flex: 1 }} numberOfLines={1}>{m.name}</Txt>
            <Btn small kind="ghost" title="Rename" label={`Rename ${m.name}`} onPress={() => setEditing({ id: m.id, name: m.name })} />
            <ConfirmBtn small title="Delete" confirm="Delete?" onPress={async () => { await deleteMachine(db, m.id); onChanged(m.id, true); }} />
          </Row>
        ))}</Rows>
      ) : null}
      <Row>
        <Field value={name} onChangeText={setName} placeholder="New machine, e.g. Cybex" maxLength={60} style={{ flex: 1 }}
          accessibilityLabel="New machine" onSubmitEditing={add} returnKeyType="done" />
        <Btn title="Add" kind="primary" disabled={!name.trim()} onPress={add} />
      </Row>
      {machines.length ? <Txt k="small">Deleting a machine keeps its past workouts in Progress.</Txt> : null}
    </Sheet>
  );
}
