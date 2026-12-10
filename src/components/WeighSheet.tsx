import { useState } from 'react';
import { addWeighin, updateWeighin, type Weighin } from '@/db/repo';
import { useApp } from '@/lib/store';
import { fmtDate, fmtTime, fw, parseNum, startOfDay } from '@/lib/util';
import { Btn, Field, Sheet } from './ui';
import { DayPicker, TimeFields } from './WhenFields';

/** Log a weigh-in for any past day and time, or correct one (`entry`). `weight` is what was already typed. */
export function WeighSheet({ open, entry, weight, onClose, onSaved }: {
  open: boolean; entry?: Weighin | null; weight?: string; onClose: () => void; onSaved?: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={entry ? 'Edit weigh-in' : 'Log a weigh-in'}>
      <Form key={entry?.id} entry={entry} weight={weight} onDone={() => { onClose(); onSaved?.(); }} />
    </Sheet>
  );
}

function Form({ entry, weight = '', onDone }: { entry?: Weighin | null; weight?: string; onDone: () => void }) {
  const { db, bump, unit } = useApp();
  const [now] = useState(() => Date.now());
  const from = entry?.ts ?? now;
  const [v, setV] = useState(entry ? fw(entry.weight) : weight);
  const [day, setDay] = useState(() => startOfDay(from));
  const [time, setTime] = useState<number | null>(() => new Date(from).getHours() * 60 + new Date(from).getMinutes());

  const w = parseNum(v), d = new Date(day);
  const at = time == null ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(time / 60), time % 60).getTime();
  const problem = !w || w <= 0 ? 'Enter a weight' : at == null ? 'Hour 1–12, minute 0–59' : at > now ? 'That time hasn’t happened yet' : null;
  const save = async () => {
    if (entry) await updateWeighin(db, entry.id, at!, w!); else await addWeighin(db, at!, w!);
    bump(); onDone();
  };
  return (
    <>
      <Field big value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder="0" selectTextOnFocus accessibilityLabel={`Weight in ${unit}`} />
      <DayPicker day={day} max={now} onChange={setDay} />
      <TimeFields time={time ?? 0} onChange={setTime} />
      <Btn kind="primary" disabled={!!problem} onPress={save}
        title={problem ?? `Save for ${fmtDate(at!, { weekday: 'short', month: 'short', day: 'numeric' })}, ${fmtTime(at!)}`} />
    </>
  );
}
