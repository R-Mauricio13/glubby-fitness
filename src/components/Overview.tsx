import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { copyProgram, UnknownExercise, type SharedProgram } from '@/db/repo';
import { cardioConfig, distFor, planText } from '@/lib/cardio';
import { exerciseName, type PublicProfile } from '@/lib/social';
import { useApp, useTheme } from '@/lib/store';
import { cleanScheme, schemeSummary } from '@/lib/training';
import { convert, liftIn, weighinsIn } from '@/lib/units';
import { e1rm, fw } from '@/lib/util';
import { Delta, WeighTrend } from './HomeCards';
import { IconDown, IconUp } from './icons';
import { ReportSheet } from './ReportSheet';
import { Btn, Card, Row, Rows, Txt } from './ui';

/**
 * The public overview someone chose to show: headline and pinned lifts, body weight, program. Your own shows only what
 * is switched on, as others see it. Nothing when it's all off. Someone else's programs can be copied, signed in or not.
 */
export function Overview({ p, me, onReported }: { p: PublicProfile; /** Signed in: they can report a program. */ me?: string; onReported?: () => void }) {
  const { liftUnit, bodyUnit, theme: t } = useApp();
  const on = p.mine ? p.switches : null;
  const highlights = p.mine ? !!on?.highlights : p.headline != null || !!p.pins?.length;
  const pins = (highlights ? p.pins ?? [] : []).filter(x => x.series.length);
  // The server sends their numbers in their lifting unit (`p.unit`); they show in yours.
  const weighins = p.mine && !on?.weighins ? null : p.weighins && weighinsIn(p.weighins, bodyUnit, p.unit);
  const exact = (w: number) => convert(w, p.unit, liftUnit);
  // Before server migration 0010 there's only the current program, with too little in it to copy.
  const programs = p.mine && !on?.program ? [] : p.programs ?? (p.program ? [{ ...p.program, id: '', current: true }] : []);
  if (!(highlights && (p.headline || pins.length)) && !weighins?.length && !programs.length) return null;

  return (
    <>
      {highlights && (p.headline || pins.length) ? (
        <Card>
          {p.headline ? <Txt k="h3" style={{ color: t.acc }}>{p.headline}</Txt> : null}
          {pins.length ? (
            <View style={{ marginBottom: -8 }}><Rows top={!!p.headline}>{pins.map(pin => {
              const best = pin.series.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
              const first = pin.series[0], e = (x: typeof best) => e1rm(exact(x.w), x.r);
              return (
                <View key={pin.id} style={{ gap: 6, paddingVertical: 12 }}>
                  <Txt k="label">★ {exerciseName(pin)}</Txt>
                  <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 22, rowGap: 8 }}>
                    <View><Txt k="h2" num>{fw(liftIn(best.w, p.unit, liftUnit))}<Txt k="mute"> {liftUnit} × {best.r}</Txt></Txt><Txt k="small">Best set</Txt></View>
                    <View><Txt k="h2" num>{Math.round(e(best))}<Txt k="mute"> {liftUnit}</Txt></Txt><Txt k="small">Est. 1RM</Txt></View>
                    {pin.series.length > 1 ? <Delta gain v={Math.round(e(best) - e(first))} unit={liftUnit} label="since first" /> : null}
                  </Row>
                </View>
              );
            })}</Rows></View>
          ) : null}
        </Card>
      ) : null}
      {weighins?.length ? <WeighTrend rows={weighins} unit={bodyUnit} empty="" /> : null}
      {programs.length ? <Programs p={p} programs={programs} me={me} onReported={onReported} /> : null}
    </>
  );
}

/** Enough to show a program; the rest of SharedProgram is there when it can be copied. */
type Shown = Pick<SharedProgram, 'id' | 'name' | 'current'> & { days: { name: string; exercises: { id: string; name: string | null; scheme: string }[] }[] };
const canCopy = (x: Shown): x is SharedProgram => 'schedule' in x;

/** The current program open, the others folded to a line each. */
function Programs({ p, programs, me, onReported }: { p: PublicProfile; programs: Shown[]; me?: string; onReported?: () => void }) {
  const t = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const current = programs.find(x => x.current), others = programs.filter(x => x !== current);
  const one = (x: Shown) => <ProgramDays p={p} program={x} me={me} onReported={onReported} />;
  return (
    <>
      {current ? (
        <Card>
          <Txt k="small">Current program</Txt>
          <Txt k="h3">{current.name}</Txt>
          {one(current)}
        </Card>
      ) : null}
      {others.length ? (
        <Card>
          <Txt k="small">{current ? 'Other programs' : 'Programs'}</Txt>
          <View style={{ marginBottom: -8 }}><Rows>{others.map(x => {
            const on = open === x.id, Icon = on ? IconUp : IconDown;
            return (
              <View key={x.id} style={{ gap: 10, paddingBottom: on ? 12 : 0 }}>
                <Pressable onPress={() => setOpen(on ? null : x.id)} accessibilityRole="button" aria-expanded={on}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
                  <Txt k="h3" style={{ flex: 1 }}>{x.name}</Txt>
                  <Txt k="small">{x.days.length} {x.days.length === 1 ? 'day' : 'days'}</Txt>
                  <Icon color={t.mute} size={18} />
                </Pressable>
                {on ? one(x) : null}
              </View>
            );
          })}</Rows></View>
        </Card>
      ) : null}
    </>
  );
}

function ProgramDays({ p, program, me, onReported }: { p: PublicProfile; program: Shown; me?: string; onReported?: () => void }) {
  const { db, bump, liftUnit, theme: t } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [reporting, setReporting] = useState(false);
  const copy = async (x: SharedProgram) => {
    setBusy(true); setMsg('');
    try {
      const id = await copyProgram(db, x, p.handle);
      bump();
      router.push({ pathname: '/program/[id]', params: { id, copied: '1' } });
    } catch (e) {
      console.log('Copy:', e);
      setMsg(e instanceof UnknownExercise ? 'This program uses an exercise from a newer version of the app. Update the app, then copy it.' : 'Not copied. Try again.');
    }
    setBusy(false);
  };
  return (
    <>
      {program.days.map((d, i) => (
        <View key={i} style={{ gap: 4, borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
          <Txt k="label">{d.name}</Txt>
          {d.exercises.map((x, j) => (
            <Row key={j} gap={12} style={{ justifyContent: 'space-between' }}>
              <Txt style={{ flex: 1 }}>{exerciseName(x)}</Txt>
              <Txt k="small" num style={{ flexShrink: 1, textAlign: 'right' }}>{(sc => (sc.cardio ? planText(sc, cardioConfig({ name: exerciseName(x) }), distFor(liftUnit)) : schemeSummary(sc)))(cleanScheme(x.scheme))}</Txt>
            </Row>
          ))}
        </View>
      ))}
      {!p.mine && canCopy(program) ? (
        <>
          <Btn kind="primary" title={busy ? 'Copying…' : 'Copy program'} disabled={busy} onPress={() => copy(program)} />
          {msg ? <Txt>{msg}</Txt> : null}
          {me ? <Btn small kind="ghost" title="Report program" onPress={() => setReporting(true)} /> : null}
          {me ? <ReportSheet what={{ kind: 'program', person_id: p.id, post_id: program.id }} open={reporting} onClose={() => setReporting(false)} onDone={() => onReported?.()} /> : null}
        </>
      ) : null}
    </>
  );
}
