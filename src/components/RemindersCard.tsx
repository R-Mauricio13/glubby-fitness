import { useState } from 'react';
import { Linking, View } from 'react-native';
import { setSetting } from '@/db/repo';
import { DEFAULT_REMINDERS, type Reminders } from '@/lib/reminderPlan';
import { allowNotifications, getReminders, programWeekdays } from '@/lib/reminders';
import { useApp, useData } from '@/lib/store';
import { fmtTime } from '@/lib/util';
import { Btn, Card, Chip, Field, Row, Seg, Sheet, Toggle, Txt } from './ui';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const timeText = (m: number) => fmtTime(new Date(2026, 0, 1, Math.floor(m / 60), m % 60).getTime());

/** Profile: workout-day and weigh-in reminders. Off until switched on, which is when Android asks for permission. */
export function RemindersCard() {
  const { db, bump, theme: t } = useApp();
  const data = useData(async d => ({ saved: await getReminders(d), ...await programWeekdays(d) }));
  const [blocked, setBlocked] = useState(false);
  const [editing, setEditing] = useState<'workout' | 'weigh' | null>(null);
  const r = data?.saved ?? DEFAULT_REMINDERS;

  const save = async (next: Reminders) => { await setSetting(db, 'reminders', next); bump(); };
  const toggle = async (k: 'workout' | 'weigh', on: boolean) => {
    if (on && !(await allowNotifications())) { setBlocked(true); return; }
    setBlocked(false);
    await save({ ...r, [k]: { ...r[k], on } });
  };
  const flipDay = (d: number) => {
    const has = r.workout.days.includes(d);
    if (has && r.workout.days.length === 1) return; // no days would mean no reminders; that's what the switch is for
    save({ ...r, workout: { ...r.workout, days: has ? r.workout.days.filter(x => x !== d) : [...r.workout.days, d].sort() } });
  };

  return (
    <Card style={{ gap: 14 }}>
      <Txt k="h3">Reminders</Txt>
      <View style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Txt>Workout days</Txt>
            <Txt k="small">Skipped if you’ve already trained that day.</Txt>
          </View>
          {r.workout.on ? <Btn small title={timeText(r.workout.time)} onPress={() => setEditing('workout')} /> : null}
          <Toggle value={r.workout.on} onChange={v => toggle('workout', v)} />
        </Row>
        {r.workout.on ? data?.weekdays
          ? <Txt k="mute">On your program’s days: {[...new Set(data.weekdays.map(d => d.weekday))].sort().map(d => DAYS[d]).join(', ')}</Txt>
          : <Row gap={6} style={{ flexWrap: 'wrap' }}>{DAYS.map((d, i) => <Chip key={d} title={d} on={r.workout.days.includes(i)} onPress={() => flipDay(i)} />)}</Row>
          : null}
      </View>
      <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderColor: t.line, paddingTop: 14 }}>
        <View style={{ flex: 1 }}>
          <Txt>Daily weigh-in</Txt>
          <Txt k="small">Skipped if you’ve already weighed in.</Txt>
        </View>
        {r.weigh.on ? <Btn small title={timeText(r.weigh.time)} onPress={() => setEditing('weigh')} /> : null}
        <Toggle value={r.weigh.on} onChange={v => toggle('weigh', v)} />
      </Row>
      {blocked ? (
        <View style={{ gap: 8 }}>
          <Txt k="mute">Notifications are blocked for this app. Allow them in your phone’s settings, then switch the reminder on again.</Txt>
          <Btn small title="Open settings" onPress={() => Linking.openSettings()} />
        </View>
      ) : null}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Remind me at">
        {editing ? <TimeInput time={r[editing].time} onSave={time => { save({ ...r, [editing]: { ...r[editing], time } }); setEditing(null); }} /> : null}
      </Sheet>
    </Card>
  );
}

function TimeInput({ time, onSave }: { time: number; onSave: (m: number) => void }) {
  const [hour, setHour] = useState(String(Math.floor(time / 60) % 12 || 12));
  const [min, setMin] = useState(String(time % 60).padStart(2, '0'));
  const [half, setHalf] = useState<'am' | 'pm'>(time < 720 ? 'am' : 'pm');
  const digits = (s: string) => s.replace(/\D/g, '');
  const h = +hour, m = +min;
  const ok = hour !== '' && h >= 1 && h <= 12 && m <= 59;
  const total = (h % 12) * 60 + m + (half === 'pm' ? 720 : 0);
  return (
    <>
      <Row>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="label">Hour</Txt>
          <Field value={hour} onChangeText={s => setHour(digits(s))} keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel="Hour" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="label">Minute</Txt>
          <Field value={min} onChangeText={s => setMin(digits(s))} keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel="Minute" />
        </View>
      </Row>
      <Seg value={half} onChange={setHalf} options={[{ v: 'am', label: 'AM' }, { v: 'pm', label: 'PM' }]} />
      <Btn kind="primary" title={ok ? `Set ${timeText(total)}` : 'Hour 1–12, minute 0–59'} onPress={() => onSave(total)} disabled={!ok} />
    </>
  );
}
