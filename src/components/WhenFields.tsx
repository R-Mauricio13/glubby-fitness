import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/lib/store';
import { fmtDate, startOfDay } from '@/lib/util';
import { Btn, Field, NUM, Row, Seg, Txt } from './ui';

/** Hour, minute, AM/PM. `time` and `onChange` are minutes after midnight; null while what's typed isn't a time. */
export function TimeFields({ time, onChange }: { time: number; onChange: (m: number | null) => void }) {
  const [hour, setHour] = useState(String(Math.floor(time / 60) % 12 || 12));
  const [min, setMin] = useState(String(time % 60).padStart(2, '0'));
  const [half, setHalf] = useState<'am' | 'pm'>(time < 720 ? 'am' : 'pm');
  const tell = (h: string, m: string, x: 'am' | 'pm') =>
    onChange(h !== '' && +h >= 1 && +h <= 12 && +m <= 59 ? (+h % 12) * 60 + +m + (x === 'pm' ? 720 : 0) : null);
  const digits = (s: string) => s.replace(/\D/g, '');
  return (
    <>
      <Row>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="label">Hour</Txt>
          <Field value={hour} onChangeText={s => { setHour(digits(s)); tell(digits(s), min, half); }} keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel="Hour" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="label">Minute</Txt>
          <Field value={min} onChangeText={s => { setMin(digits(s)); tell(hour, digits(s), half); }} keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel="Minute" />
        </View>
      </Row>
      <Seg value={half} onChange={x => { setHalf(x); tell(hour, min, x); }} options={[{ v: 'am', label: 'AM' }, { v: 'pm', label: 'PM' }]} />
    </>
  );
}

/** A month to pick a day from, up to `max`. Days are given as their midnight. */
export function DayPicker({ day, max, onChange }: { day: number; max: number; onChange: (day: number) => void }) {
  const t = useTheme();
  const [month, setMonth] = useState(() => new Date(new Date(day).getFullYear(), new Date(day).getMonth(), 1).getTime());
  const first = new Date(month), y = first.getFullYear(), m = first.getMonth();
  const count = new Date(y, m + 1, 0).getDate();
  const cells = [...Array.from({ length: first.getDay() }, () => 0), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const last = startOfDay(max);
  return (
    <View style={{ gap: 4 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Btn small title="‹" label="Previous month" onPress={() => setMonth(new Date(y, m - 1, 1).getTime())} />
        <Txt k="h3">{fmtDate(month, { month: 'long', year: 'numeric' })}</Txt>
        <Btn small title="›" label="Next month" disabled={new Date(y, m + 1, 1).getTime() > last} onPress={() => setMonth(new Date(y, m + 1, 1).getTime())} />
      </Row>
      <Row gap={4}>{[...'SMTWTFS'].map((d, i) => <Txt key={i} k="small" style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}</Row>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <Row key={w} gap={4}>
          {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1 }} />;
            const at = new Date(y, m, d).getTime(), on = at === day, off = at > last;
            return (
              <Pressable key={i} disabled={off} onPress={() => onChange(at)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
                accessibilityLabel={fmtDate(at, { weekday: 'long', month: 'long', day: 'numeric' })}
                style={{ flex: 1, height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
                  borderColor: at === last && !on ? t.acc : 'transparent', backgroundColor: on ? t.acc : 'transparent' }}>
                <Text maxFontSizeMultiplier={1.3} style={[{ fontSize: 15, fontWeight: on ? '700' : '500', color: on ? t.on : off ? t.dim : t.ink }, NUM]}>{d}</Text>
              </Pressable>
            );
          })}
        </Row>
      ))}
    </View>
  );
}
