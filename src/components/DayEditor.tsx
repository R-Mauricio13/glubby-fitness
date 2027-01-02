import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { addProgramExercise, moveProgramExercise, parseSwaps, removeProgramExercise, updateDay, updateProgramExercise, type Exercise, type FullProgram } from '@/db/repo';
import { isCardio } from '@/lib/cardio';
import { useApp } from '@/lib/store';
import { DEFAULT_SCHEME, schemeSummary, type Scheme } from '@/lib/training';
import { exerciseUnit, type Unit } from '@/lib/units';
import { CardioTargetEditor, cardioPlanText } from './CardioTarget';
import { ExercisePicker } from './ExercisePicker';
import { IconDown, IconUp } from './icons';
import { SchemeEditor } from './SchemeEditor';
import { SwapListSheet } from './SwapSheet';
import { Btn, Card, Chip, Field, Row, Sheet, Txt } from './ui';

export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type DayFull = FullProgram['days'][number];
type Open = {
  pick: (dayId: string) => void;
  scheme: (s: { peId: string; name: string; initial: Scheme; unit: Unit; cardio?: Exercise }) => void;
  swapList: (s: { peId: string; name: string }) => void;
  rename: (s: { dayId: string; name: string }) => void;
};

/**
 * The sheets for editing days (add an exercise, its sets, swap list, rename), once per screen however many days it shows.
 * `sheets` goes at the end of the screen; `open` to each DayCard. `what` names the day in the rename sheet ("day").
 */
export function useDayEditor(what: string): { open: Open; sheets: ReactNode } {
  const { db, bump, liftUnit } = useApp();
  const [pickFor, setPickFor] = useState<string | null>(null); // day id
  // `cardio`: the exercise, when it's cardio: its target editor instead of sets and reps.
  const [scheme, setScheme] = useState<{ peId?: string; dayId?: string; exId?: string; name: string; initial?: Scheme; unit: Unit; cardio?: Exercise } | null>(null);
  const [swapList, setSwapList] = useState<{ peId: string; name: string } | null>(null);
  const [renaming, setRenaming] = useState<{ dayId: string; name: string } | null>(null);
  const save = async (fn: () => Promise<unknown>) => { await fn(); bump(); };
  const sheets = (
    <>
      <ExercisePicker open={!!pickFor} onClose={() => setPickFor(null)} onPick={ex => {
        const dayId = pickFor!; setPickFor(null);
        setScheme({ dayId, exId: ex.id, name: ex.name, initial: DEFAULT_SCHEME, unit: exerciseUnit(ex, liftUnit), cardio: isCardio(ex) ? ex : undefined });
      }} />
      <CardioTargetEditor key={scheme?.cardio ? `c:${scheme.peId ?? `${scheme.dayId}:${scheme.exId}`}` : 'closed'} open={!!scheme?.cardio} onClose={() => setScheme(null)}
        ex={scheme?.cardio ?? null} initial={scheme?.initial}
        onSave={s => {
          const cur = scheme!; setScheme(null);
          void save(() => (cur.peId ? updateProgramExercise(db, cur.peId, s) : addProgramExercise(db, cur.dayId!, cur.exId!, s)));
        }} />
      <SchemeEditor key={scheme ? scheme.peId ?? `${scheme.dayId}:${scheme.exId}` : 'closed'} open={!!scheme && !scheme.cardio} onClose={() => setScheme(null)} initial={scheme?.initial} unit={scheme?.unit ?? liftUnit} title={scheme?.name ?? ''}
        onSave={s => {
          const cur = scheme!; setScheme(null);
          void save(() => (cur.peId ? updateProgramExercise(db, cur.peId, s) : addProgramExercise(db, cur.dayId!, cur.exId!, s)));
        }} />
      <SwapListSheet open={!!swapList} onClose={() => setSwapList(null)} peId={swapList?.peId ?? null} name={swapList?.name ?? ''} />
      <Sheet open={!!renaming} onClose={() => setRenaming(null)} title={`Rename ${what}`}>
        <Field value={renaming?.name ?? ''} onChangeText={v => setRenaming(r => (r ? { ...r, name: v } : r))} autoFocus />
        <Btn kind="primary" title="Save" onPress={() => {
          const r = renaming!; setRenaming(null);
          void save(() => updateDay(db, r.dayId, { name: r.name.trim().slice(0, 80) || (what === 'day' ? 'Day' : 'Workout') }));
        }} />
      </Sheet>
    </>
  );
  return { open: { pick: setPickFor, scheme: setScheme, swapList: setSwapList, rename: setRenaming }, sheets };
}

/**
 * One day's exercises, as in the program builder: rename, weekday (`weekdays`), order, sets, swap list, remove, add.
 * Also a saved workout's. `actions` go beside "+ Add exercise" (Delete day); `link` under the count (Save as a workout).
 */
export function DayCard({ day, items, weekdays, open, actions, link }: DayFull & {
  weekdays: boolean; open: Open; actions?: ReactNode; link?: { title: string; onPress: () => void };
}) {
  const { db, bump, liftUnit, theme: t } = useApp();
  const save = async (fn: () => Promise<unknown>) => { await fn(); bump(); };
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => open.rename({ dayId: day.id, name: day.name })} accessibilityRole="button" style={{ flex: 1 }}>
          <Txt k="h3">{day.name}</Txt>
          <Txt k="small">Tap to rename{weekdays ? ` · ${day.weekday != null ? WD[day.weekday] : 'no weekday'}` : ''}</Txt>
        </Pressable>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Txt k="small">{items.length} {items.length === 1 ? 'exercise' : 'exercises'}</Txt>
          {link ? (
            <Pressable onPress={link.onPress} accessibilityRole="button" hitSlop={6}>
              <Txt k="small" style={{ color: t.acc }}>{link.title}</Txt>
            </Pressable>
          ) : null}
        </View>
      </Row>
      {weekdays ? (
        <Row gap={4} style={{ flexWrap: 'wrap' }}>
          {WD.map((w, i) => <Chip key={w} title={w} on={day.weekday === i} onPress={() => save(() => updateDay(db, day.id, { weekday: day.weekday === i ? null : i }))} />)}
        </Row>
      ) : null}
      {items.map(({ pe, ex, scheme: s }, i) => {
        const picks = parseSwaps(pe.swaps).filter(x => x !== pe.exercise_id).length;
        return (
          <Row key={pe.id} style={{ borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
            <View>
              <Pressable onPress={() => save(() => moveProgramExercise(db, day.id, pe.id, -1))} style={{ padding: 2, opacity: i ? 1 : 0.3 }} accessibilityLabel={`Move ${ex.name} up`}><IconUp color={t.mute} size={18} /></Pressable>
              <Pressable onPress={() => save(() => moveProgramExercise(db, day.id, pe.id, 1))} style={{ padding: 2, opacity: i < items.length - 1 ? 1 : 0.3 }} accessibilityLabel={`Move ${ex.name} down`}><IconDown color={t.mute} size={18} /></Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <Pressable onPress={() => open.scheme({ peId: pe.id, name: ex.name, initial: s, unit: exerciseUnit(ex, liftUnit), cardio: isCardio(ex) ? ex : undefined })} accessibilityRole="button">
                <Txt>{ex.name}</Txt>
                <Txt k="small">{isCardio(ex) ? cardioPlanText(s, ex, liftUnit) : schemeSummary(s)} · tap to change</Txt>
              </Pressable>
              <Pressable onPress={() => open.swapList({ peId: pe.id, name: ex.name })} accessibilityRole="button" hitSlop={6} style={{ paddingTop: 6, alignSelf: 'flex-start' }}>
                <Txt k="small" style={{ color: t.acc }}>{picks ? `Swap list · ${picks}` : '+ Swap list'}</Txt>
              </Pressable>
            </View>
            <Btn small kind="ghost" title="Remove" onPress={() => save(() => removeProgramExercise(db, pe.id))} />
          </Row>
        );
      })}
      <Row>
        <Btn small title="+ Add exercise" onPress={() => open.pick(day.id)} style={{ flex: 1 }} />
        {actions}
      </Row>
    </Card>
  );
}
