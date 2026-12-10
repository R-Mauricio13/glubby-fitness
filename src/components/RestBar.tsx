import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { updateExercise, type Exercise } from '@/db/repo';
import {
  adjustRest, askForAlerts, clampRest, openExactAlarmSettings, REST_DEFAULT, REST_STEP, startRest, stopRest, useRest,
} from '@/lib/restTimer';
import { useApp } from '@/lib/store';
import { fmtClock } from '@/lib/util';
import { Btn, Chip, Field, Row, Sheet, Txt } from './ui';

/**
 * Rest timer above Back / Next. Always there on exercise pages; elsewhere (`ex` null) only while a rest is on.
 * Changing the length, running or not, is remembered for that exercise.
 */
export function RestBar({ ex }: { ex: Exercise | null }) {
  const { db, theme: t } = useApp();
  const rest = useRest();
  const [now, setNow] = useState(() => Date.now());
  // Lengths changed since the workout was loaded, so a tap shows at once without reloading it.
  const [lengths, setLengths] = useState<Record<string, number>>({});
  const [askExact, setAskExact] = useState(false);
  const [setting, setSettingOpen] = useState(false);

  useEffect(() => {
    if (!rest) return;
    const i = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(i);
  }, [rest]);

  const remember = (id: string, secs: number) => {
    setLengths(m => ({ ...m, [id]: secs }));
    updateExercise(db, id, { rest_seconds: secs });
  };
  const start = async () => {
    if (!ex) return;
    startRest(db, ex, length);
    if (await askForAlerts(db)) setAskExact(true);
  };

  if (!ex && !rest) return null;
  const length = ex ? lengths[ex.id] ?? ex.rest_seconds ?? REST_DEFAULT : REST_DEFAULT;
  const left = rest ? Math.min(rest.total, (rest.endsAt - now) / 1000) : 0;
  const over = !!rest && left <= 0;
  const running = !!rest && !over;

  const nudge = (d: number) => {
    if (running) {
      const total = adjustRest(db, d);
      if (total) remember(rest.exerciseId, total);
    } else if (ex) remember(ex.id, clampRest(length + d));
  };

  return (
    <View style={{ marginHorizontal: 18, marginBottom: 8, borderRadius: 12, borderWidth: 1, overflow: 'hidden',
      borderColor: rest ? t.acc : t.line, backgroundColor: t.s1 }}>
      <Row gap={6} style={{ paddingLeft: 12, paddingRight: 6, paddingVertical: 6 }}>
        <Pressable style={{ flex: 1 }} disabled={running || !ex} onPress={() => setSettingOpen(true)} accessibilityRole="button" accessibilityLabel="Set rest time">
          <Txt k="small">{over ? 'Rest over' : running ? 'Rest' : 'Rest · tap to set'}</Txt>
          <Txt k="h3" num style={rest ? { color: t.acc } : undefined}>
            {over ? `+${fmtClock(Math.floor(-left))}` : fmtClock(running ? Math.ceil(left) : length)}
          </Txt>
        </Pressable>
        {over ? <Btn small title="Clear" onPress={() => stopRest(db)} /> : (
          <>
            <Btn small title="−15" onPress={() => nudge(-REST_STEP)} disabled={running ? left <= REST_STEP || rest.total <= REST_STEP : length <= REST_STEP} />
            <Btn small title="+15" onPress={() => nudge(REST_STEP)} />
          </>
        )}
        {running ? <Btn small title="Skip" onPress={() => stopRest(db)} />
          : ex ? <Btn small kind="primary" title="Start" onPress={start} /> : null}
      </Row>
      <View style={{ height: 3, backgroundColor: t.line }}>
        <View style={{ height: 3, backgroundColor: t.acc, width: running ? `${(left / rest.total) * 100}%` : over ? '100%' : 0 }} />
      </View>

      <Sheet open={setting} onClose={() => setSettingOpen(false)} title="Rest time">
        {ex ? <RestInput ex={ex} secs={length} onSave={s => { remember(ex.id, clampRest(s)); setSettingOpen(false); }} /> : null}
      </Sheet>
      <Sheet open={askExact} onClose={() => setAskExact(false)} title="Get rest alerts on time">
        <Txt k="mute">With the screen off, Android can delay the alert when your rest is over. To get it on time, turn on “Alarms &amp; reminders” for Glubby Fitness. The timer works either way.</Txt>
        <Btn kind="primary" title="Open settings" onPress={() => { setAskExact(false); openExactAlarmSettings(db); }} />
        <Btn title="Not now" onPress={() => setAskExact(false)} />
      </Sheet>
    </View>
  );
}

const PRESETS = [60, 90, 120, 180, 300];

/** Type an exact rest time, or pick a common one. */
function RestInput({ ex, secs, onSave }: { ex: Exercise; secs: number; onSave: (s: number) => void }) {
  const [min, setMin] = useState(String(Math.floor(secs / 60)));
  const [sec, setSec] = useState(String(secs % 60).padStart(2, '0'));
  const digits = (s: string) => s.replace(/\D/g, '');
  const total = +min * 60 + +sec;
  return (
    <>
      <Txt k="mute">{ex.name}. Saved for this exercise.</Txt>
      <Row>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="label">Minutes</Txt>
          <Field value={min} onChangeText={s => setMin(digits(s))} keyboardType="number-pad" maxLength={2} selectTextOnFocus accessibilityLabel="Minutes" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="label">Seconds</Txt>
          <Field value={sec} onChangeText={s => setSec(digits(s))} keyboardType="number-pad" maxLength={3} selectTextOnFocus accessibilityLabel="Seconds" />
        </View>
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {PRESETS.map(p => (
          <Chip key={p} title={fmtClock(p)} on={total === p} onPress={() => { setMin(String(Math.floor(p / 60))); setSec(String(p % 60).padStart(2, '0')); }} />
        ))}
      </Row>
      <Btn kind="primary" title={total > 0 ? `Set ${fmtClock(clampRest(total))}` : 'Set'} onPress={() => onSave(total)} disabled={!(total > 0)} />
    </>
  );
}
