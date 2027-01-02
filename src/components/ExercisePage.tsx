import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { deleteSet, lastTimeFor, plateSetupOf, setSessionNote, setupOf, updateExercise, updateMachine, upsertSet, type Exercise, type Machine, type SetRow } from '@/db/repo';
import { useApp, useData, useTheme } from '@/lib/store';
import { PLATES, platesFor, rememberLoad, slotsFor, warmupsOf, warmupSets, withoutSet, type PlateSetup, type Scheme, type SetSlot, type Warmup } from '@/lib/training';
import { exerciseUnit, liftIn, unitOr, type Unit } from '@/lib/units';
import { fw, parseNum, roundTo, stepOf } from '@/lib/util';
import { IconClose, IconNote, IconSwap } from './icons';
import { MachinePicker } from './MachinePicker';
import { PlateCalc } from './PlateCalc';
import { PlateLine } from './Plates';
import { Btn, Card, Field, NUM, Row, Seg, Sheet, Stepper, Toggle, Txt } from './ui';

const countLogged = (v: Vals) => Object.values(v).filter(x => +x.r > 0).length;

/**
 * What's in each set's boxes, in the exercise's unit. `raw`: the weight as stored, while `w` still shows it converted from the
 * other unit, so saving the reps doesn't round the weight; typing a weight drops it and saves what you typed, in this unit.
 */
type Val = { w: string; r: string; raw?: { w: number; u: Unit } };
type Vals = Record<number, Val>;
/** A stored weight (typed in `u`) in the boxes of a page in `unit`. */
const valIn = (unit: Unit, w: number, u: string | null | undefined, r: string): Val => {
  const from = unitOr(u, unit), s = fw(liftIn(w, from, unit));
  return from === unit ? { w: s, r } : { w: s, r, raw: { w, u: from } };
};

/**
 * One exercise in a workout: machine, lasting note, warm-ups, each working set as weight × reps, then the note for today.
 * Last time, the lasting note and the plate setup are the machine's (the exercise's own without one). The page is
 * mounted again when the machine changes.
 */
export function ExercisePage({ seId, sessionId, ex, machine, cue, scheme: saved, sets, note: todayNote, slot = null, onSwap, onRemove, onScheme, onLogged, onMachine, onKeepWarmup }: {
  seId: string; sessionId: string; ex: Exercise; machine: Machine | null; cue: string | null; scheme: Scheme; sets: SetRow[];
  /** In a saved workout: its slot, so last time (and the weights it prefills) come from that saved workout first. */
  slot?: string | null;
  /** The note for this exercise in this workout, as saved. */
  note: string | null;
  onSwap: () => void; onRemove: () => void;
  /** Save today's layout (a set added or removed). */
  onScheme: (s: Scheme) => void;
  /** How many sets have reps, so the workout's progress bar can update without reloading everything. */
  onLogged: (seId: string, n: number) => void;
  onMachine: (id: string | null) => void;
  /** In a program workout: also add a warm-up added here to the program. Missing in a quick workout (today only). */
  onKeepWarmup?: (w: Warmup) => void;
}) {
  const { db, liftUnit, theme: t, bump } = useApp();
  // Everything on this page is in the exercise's unit. When it changes, the boxes convert in place (no remount, no flash).
  const unit = exerciseUnit(ex, liftUnit);

  const [scheme, setScheme] = useState(saved); // changed here first, so quick taps on add and remove all count
  const slots = slotsFor(scheme);
  const machineId = machine?.id ?? null;
  const lastTime = useData(d => lastTimeFor(d, ex.id, machineId, sessionId, slot), [ex.id, machineId, sessionId, slot]);
  const own = setupOf(ex, machine); // the lasting note and plate setup in use
  const last = lastTime?.sets;
  const [vals, setVals] = useState<Vals>(() => Object.fromEntries(sets.map(s => {
    const r = s.reps == null ? '' : String(s.reps);
    return [s.set_index, s.weight == null ? { w: '', r } : valIn(unit, s.weight, s.unit, r)];
  })));
  const backEdited = useRef(sets.some(s => s.kind === 'back' && s.weight != null));
  const prefilled = useRef(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState(own.note ?? '');
  const [today, setToday] = useState(todayNote ?? '');
  // Kept here so plates redraw as you load the bar, without reloading the workout.
  const [setup, setSetup] = useState<PlateSetup>(() => plateSetupOf(own, unit));
  const [calc, setCalc] = useState<{ open: boolean; slot: SetSlot }>(() => ({ open: false, slot: slots[0] }));
  const step = stepOf(unit);
  // A new unit (the lb/kg button, or the lifting setting): convert what's in the boxes. Stored sets keep the unit they were typed in.
  const [shownIn, setShownIn] = useState(unit);
  if (shownIn !== unit) {
    setShownIn(unit);
    setVals(v => Object.fromEntries(Object.entries(v).map(([i, x]) => [i,
      x.raw ? valIn(unit, x.raw.w, x.raw.u, x.r) : x.w === '' ? x : valIn(unit, +x.w, shownIn, x.r)])));
    setSetup(plateSetupOf(own, unit));
  }

  // Start each weight from last time once history has loaded (once per page).
  useEffect(() => {
    if (!last || prefilled.current) return;
    prefilled.current = true;
    const all = slotsFor(scheme);
    setVals(v => {
      const next = { ...v };
      for (const s of all) {
        if (next[s.index]?.w) continue;
        const prev = last.find(x => x.set_index === s.index) ?? last.find(x => x.kind === s.kind);
        if (prev?.weight != null) next[s.index] = valIn(unit, prev.weight, prev.unit, next[s.index]?.r ?? '');
      }
      if (scheme.type === 'topback' && next[0]?.w && !backEdited.current)
        next[1] = { w: fw(roundTo(+next[0].w * scheme.backPct / 100, step)), r: next[1]?.r ?? '' };
      return next;
    });
  }, [last, scheme, step, unit]);

  const write = (index: number, kind: string, v: Val) =>
    upsertSet(db, seId, index, kind, v.raw ? v.raw.w : v.w === '' ? null : +v.w, v.r === '' ? null : Math.round(+v.r), v.raw ? v.raw.u : unit);

  const change = (index: number, field: 'w' | 'r', value: string) => {
    const v = vals;
    const was = v[index] ?? { w: '', r: '' };
    const cur: Val = field === 'w' ? { w: value, r: was.r } : { ...was, r: value };
    const next: Vals = { ...v, [index]: cur };
    write(index, slots[index].kind, cur);
    if (scheme.type === 'topback' && index === 0 && field === 'w' && !backEdited.current) {
      const bw = value === '' ? '' : fw(roundTo(+value * scheme.backPct / 100, step));
      next[1] = { w: bw, r: v[1]?.r ?? '' };
      if (v[1]?.r) write(1, 'back', next[1]);
    }
    if (scheme.type === 'topback' && index === 1 && field === 'w') backEdited.current = true;
    setVals(next);
    if (field === 'r' && (+value > 0) !== (+(v[index]?.r ?? 0) > 0)) onLogged(seId, countLogged(next));
  };

  const layout = (s: Scheme) => { setScheme(s); onScheme(s); };
  const [addingWarm, setAddingWarm] = useState(false);
  const addWarmup = (w: Warmup, keep: boolean) => {
    setAddingWarm(false);
    layout({ ...scheme, warmups: [...warmupsOf(scheme), w] });
    if (keep) onKeepWarmup?.(w);
  };
  /** One more set, starting at the weight of the one before it. */
  const addSet = () => {
    const before = vals[slots.length - 1];
    if (before?.w) setVals({ ...vals, [slots.length]: { ...before, r: '' } });
    layout({ ...scheme, extra: (scheme.extra ?? 0) + 1 });
  };
  const removeSet = async (index: number) => {
    const less = withoutSet(scheme, index);
    if (!less) return;
    // The sets after it move up one.
    const next: Vals = {}, end = slots.length - 1;
    for (let i = 0; i < end; i++) { const v = vals[i < index ? i : i + 1]; if (v) next[i] = v; }
    setVals(next);
    layout(less);
    onLogged(seId, countLogged(next));
    for (let i = index; i < end; i++) await (next[i] ? write(i, slots[i].kind, next[i]) : deleteSet(db, seId, i));
    await deleteSet(db, seId, end);
  };

  const openCalc = (slot: SetSlot) => {
    // Start from the set's weight when plates can make it, otherwise from the plates last loaded.
    const w = +(vals[slot.index]?.w || 0);
    const r = platesFor(w, setup, unit);
    const fits = w > 0 && !r.under && r.left < 0.01;
    setSetup(s => ({ ...s, stack: fits ? r.stack : (s.stack ?? []).filter(p => PLATES[unit].includes(p)) }));
    setCalc({ open: true, slot });
  };
  const saveSetup = (s: PlateSetup) => {
    setSetup(s);
    if (machine) updateMachine(db, machine.id, { plate_setup: JSON.stringify(s) });
    else updateExercise(db, ex.id, { plate_setup: JSON.stringify(s) });
  };
  const closeCalc = () => setCalc(c => ({ ...c, open: false }));
  const applyPlates = (total: number) => {
    change(calc.slot.index, 'w', fw(total));
    saveSetup(rememberLoad(setup));
    closeCalc();
  };
  // "All sets" leaves finished sets (with reps) alone. Not for top + backdown, where the backdown follows the top set.
  const toFill = scheme.type === 'topback' ? [] : slots.filter(s => !(+(vals[s.index]?.r || 0) > 0));
  const applyPlatesToAll = (total: number) => {
    const w = fw(total);
    const next = { ...vals };
    for (const s of toFill) {
      next[s.index] = { w, r: vals[s.index]?.r ?? '' };
      write(s.index, s.kind, next[s.index]);
    }
    setVals(next);
    saveSetup(rememberLoad(setup));
    closeCalc();
  };

  const first = +(vals[0]?.w || 0);
  const plates = !!ex.uses_plates;
  const warm = warmupSets(scheme, first, unit);
  const fromTop = warm.some(w => !w.typed), waiting = warm.some(w => w.weight == null);
  const topName = scheme.type === 'topback' ? 'top set' : 'first set';
  const platesToggle = (
    <Row gap={4}>
      {/* Its own unit; the same as the lifting setting means it follows that again. */}
      <Btn small kind="ghost" title={unit} label={`Weights in ${unit} for this exercise. Switch to ${unit === 'lb' ? 'kg' : 'lb'}`} style={{ minWidth: 44 }}
        onPress={async () => { const to = unit === 'lb' ? 'kg' : 'lb'; await updateExercise(db, ex.id, { unit: to === liftUnit ? '' : to }); bump(); }} />
      <Toggle label="Plates" value={plates} onChange={async v => { await updateExercise(db, ex.id, { uses_plates: v ? 1 : 0 }); bump(); }} />
    </Row>
  );

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Txt k="small">{ex.muscle} · {ex.equipment}</Txt>
        <Txt k="h2">{ex.name}</Txt>
        {cue ? <Txt style={{ color: t.acc }}>• {cue}</Txt> : null}
        {lastTime?.note?.trim() ? <Txt k="small">Last time: {lastTime.note.trim()}</Txt> : null}
      </View>
      <MachinePicker ex={ex} machineId={machineId} onPick={onMachine} />

      {noteOpen ? (
        <View style={{ gap: 8 }}>
          <TextInput value={note} onChangeText={setNote} multiline autoFocus placeholder={machine ? 'Seat, settings…' : 'Machine, seat, settings…'} placeholderTextColor={t.dim}
            accessibilityLabel={machine ? `Note for ${machine.name}` : `Note for ${ex.name}`}
            style={{ minHeight: 64, borderRadius: 12, borderWidth: 1, borderColor: t.acc, backgroundColor: t.well, color: t.ink, padding: 12, fontSize: 16 }} />
          <Row>
            <Btn small title="Cancel" onPress={() => { setNote(own.note ?? ''); setNoteOpen(false); }} style={{ flex: 1 }} />
            <Btn small kind="primary" title="Save note" style={{ flex: 1 }} onPress={async () => {
              if (machine) await updateMachine(db, machine.id, { note: note.trim() || null });
              else await updateExercise(db, ex.id, { note: note.trim() || null });
              setNoteOpen(false); bump();
            }} />
          </Row>
        </View>
      ) : (
        <Pressable onPress={() => setNoteOpen(true)} accessibilityRole="button"
          style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 12, borderWidth: 1,
            borderStyle: own.note ? 'solid' : 'dashed', borderColor: t.line, backgroundColor: own.note ? t.s1 : 'transparent' }}>
          <IconNote color={own.note ? t.acc : t.mute} size={18} />
          <Txt k={own.note ? 'body' : 'mute'} style={{ flex: 1 }}>{own.note || (machine ? `Add a note for ${machine.name}: seat, setting…` : 'Add a note: machine, seat, setting…')}</Txt>
        </Pressable>
      )}

      <Row style={{ flexWrap: 'wrap' }}>
        <Pressable onPress={onSwap} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.s2 }}>
          <IconSwap color={t.ink} size={18} /><Txt style={{ fontSize: 14, fontWeight: '600' }}>Swap</Txt>
        </Pressable>
        <Btn small kind="ghost" title="Remove from today" onPress={onRemove} />
      </Row>

      {warm.length ? (
        <Card style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between', marginVertical: -8 }}>
            <Txt k="label">{fromTop ? `Warm-up · from your ${topName}` : 'Warm-up'}</Txt>
            {platesToggle}
          </Row>
          {warm.map((w, i) => (
            <View key={i} style={{ gap: 2, borderTopWidth: i ? 1 : 0, borderColor: t.line, paddingTop: i ? 8 : 0 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt k="dim" num>W{i + 1}{w.typed ? '' : ` · ${w.pct}%`}</Txt>
                <Txt k={w.weight == null ? 'dim' : 'h3'} num>{w.weight == null ? '—' : `${fw(w.weight)} ${unit}`}</Txt>
                <Txt k="mute" num>× {w.reps}</Txt>
              </Row>
              {plates && w.weight != null ? <PlateLine total={w.weight} setup={setup} unit={unit} /> : null}
            </View>
          ))}
          {waiting ? <Txt k="dim">Enter your {topName} weight below and the % warm-ups fill in.</Txt> : null}
          <Btn small kind="ghost" title="+ Add a warm-up" onPress={() => setAddingWarm(true)} style={{ alignSelf: 'flex-start', marginLeft: -14, marginBottom: -8, borderWidth: 0 }} />
        </Card>
      ) : (
        <Row style={{ justifyContent: 'space-between' }}>
          <Btn small kind="ghost" title="+ Add a warm-up" onPress={() => setAddingWarm(true)} style={{ marginLeft: -14, borderWidth: 0 }} />
          {platesToggle}
        </Row>
      )}
      <AddWarmup open={addingWarm} onClose={() => setAddingWarm(false)} unit={unit} top={first} topName={topName}
        inProgram={!!onKeepWarmup} keepIn={slot ? 'the saved workout' : 'the program'} onAdd={addWarmup} />

      {slots.map(s => {
        const prev = last?.find(x => x.set_index === s.index) ?? last?.find(x => x.kind === s.kind);
        const v = vals[s.index] ?? { w: '', r: '' };
        const lastW = prev?.weight == null ? '—' : valIn(unit, prev.weight, prev.unit, '').w;
        return (
          <Card key={s.index} style={{ gap: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt k="label">{s.label}{s.target && scheme.type !== 'topback' ? ` · ${s.target}` : ''}</Txt>
              <Row gap={4}>
                <Txt k="small" num>{prev ? `Last ${lastW} × ${prev.reps}` : 'No history yet'}</Txt>
                {withoutSet(scheme, s.index) ? <RemoveSet label={s.label} logged={+v.r > 0} onRemove={() => removeSet(s.index)} /> : null}
              </Row>
            </Row>
            <Row>
              <Stepper value={v.w} onChange={x => change(s.index, 'w', x)} step={step} unit={unit} accent label={`Weight, ${s.label.toLowerCase()}`} />
              <Txt k="mute">×</Txt>
              <Stepper value={v.r} onChange={x => change(s.index, 'r', x)} step={1} unit="reps" label={`Reps, ${s.label.toLowerCase()}`} placeholder={prev?.reps ? String(prev.reps) : '0'} />
            </Row>
            {plates ? (
              <Row style={{ justifyContent: 'space-between' }}>
                <Pressable onPress={() => openCalc(s)} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`Plates for ${s.label}`}>
                  {+v.w > 0 ? <PlateLine total={+v.w} setup={setup} unit={unit} /> : <Txt k="small">No plates loaded</Txt>}
                </Pressable>
                <Btn small title="Plates" onPress={() => openCalc(s)} />
              </Row>
            ) : null}
            {prev ? <Txt k="small" num>Beat {lastW} × {prev.reps}: one more rep or a bit more weight</Txt> : null}
          </Card>
        );
      })}
      <PlateCalc open={calc.open} onClose={closeCalc} exName={machine ? `${ex.name} · ${machine.name}` : ex.name} setup={setup} unit={unit} onChange={saveSetup}
        target={calc.slot.kind === 'top' ? 'as top set' : calc.slot.kind === 'back' ? 'as backdown' : `for ${calc.slot.label.toLowerCase()}`}
        onUse={applyPlates}
        all={toFill.length > 1 ? { label: toFill.length === slots.length ? `Use for all ${slots.length} sets` : `Use for the ${toFill.length} sets left`, onUse: applyPlatesToAll } : undefined} />
      <Btn title="+ Add a set" onPress={addSet} />
      <Txt k="small" style={[NUM]}>Adding or removing sets changes today only. Sets without reps count as skipped.</Txt>

      <View style={{ gap: 6, marginTop: 4 }}>
        <Txt k="label">Note for today</Txt>
        <TextInput value={today} onChangeText={v => { setToday(v); setSessionNote(db, seId, v); }} multiline
          placeholder="Last rep to failure, felt heavy…" placeholderTextColor={t.dim} accessibilityLabel={`Note for today on ${ex.name}`}
          style={{ minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, color: t.ink, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'top', fontSize: 16 }} />
        <Txt k="small">Only for this workout. Shows next time, and stays private.</Txt>
      </View>
    </View>
  );
}

/** The × on a set. One that's already logged asks for a second tap. */
function RemoveSet({ label, logged, onRemove }: { label: string; logged: boolean; onRemove: () => void }) {
  const t = useTheme();
  const [asking, setAsking] = useState(false);
  if (asking && logged) return <Btn small kind="danger" title="Remove?" label={`Tap again to remove ${label.toLowerCase()}`} onPress={() => { setAsking(false); onRemove(); }} />;
  return (
    <Pressable onPress={() => (logged ? setAsking(true) : onRemove())} accessibilityRole="button" accessibilityLabel={`Remove ${label.toLowerCase()}`} hitSlop={4}
      style={({ pressed }) => ({ width: 40, height: 40, marginVertical: -8, marginRight: -10, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <IconClose color={t.mute} size={18} />
    </Pressable>
  );
}

/**
 * "+ Add a warm-up" in a workout: a % of the top (first) set or a typed weight, plus reps. In a program workout it then
 * asks whether it's for today only or stays in the program; a quick workout has only today.
 */
function AddWarmup({ open, onClose, unit, top, topName, inProgram, keepIn, onAdd }: {
  open: boolean; onClose: () => void; unit: Unit; /** The top set's weight so far, for the preview. */ top: number; topName: string;
  inProgram: boolean; keepIn: string; onAdd: (w: Warmup, keep: boolean) => void;
}) {
  const [kind, setKind] = useState<'pct' | 'typed'>('pct');
  const [pct, setPct] = useState('60');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('5');
  const p = Math.round(parseNum(pct) ?? 0), w = parseNum(weight) ?? 0;
  const ok = (kind === 'pct' ? p >= 1 && p <= 100 : w > 0 && w <= 2000) && !!reps.trim();
  const warmup = (): Warmup => (kind === 'pct' ? { pct: p, reps: reps.trim().slice(0, 40) } : { pct: 0, reps: reps.trim().slice(0, 40), weight: w, unit });
  const preview = kind === 'pct' && ok
    ? top > 0 ? `${p}% of your ${topName}: ${fw(roundTo(top * p / 100, stepOf(unit)))} ${unit} × ${reps.trim()}` : `Works out once your ${topName} has a weight.`
    : null;
  const add = (keep: boolean) => { if (!ok) return; onAdd(warmup(), keep); setWeight(''); };
  return (
    <Sheet open={open} onClose={onClose} title="Add a warm-up">
      <Seg value={kind} onChange={setKind} options={[{ v: 'pct', label: `% of ${topName}` }, { v: 'typed', label: `Weight in ${unit}` }]} />
      <Row>
        {kind === 'pct'
          ? <Field value={pct} onChangeText={setPct} keyboardType="number-pad" placeholder="%" style={{ flex: 1 }} accessibilityLabel="Warm-up percent" />
          : <Field value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder={unit} style={{ flex: 1 }} accessibilityLabel={`Warm-up weight in ${unit}`} />}
        <Txt k="mute">×</Txt>
        <Field value={reps} onChangeText={setReps} placeholder="reps" style={{ flex: 1 }} accessibilityLabel="Warm-up reps" />
      </Row>
      {preview ? <Txt k="small" num>{preview}</Txt> : null}
      {inProgram ? (
        <>
          <Btn kind="primary" title="Today only" disabled={!ok} onPress={() => add(false)} />
          <Btn title={`Keep it in ${keepIn}`} disabled={!ok} onPress={() => add(true)} />
          <Txt k="small">Keeping it adds it to this exercise’s warm-ups in the program, for every workout of this day from now on.</Txt>
        </>
      ) : <Btn kind="primary" title="Add for today" disabled={!ok} onPress={() => add(false)} />}
    </Sheet>
  );
}
