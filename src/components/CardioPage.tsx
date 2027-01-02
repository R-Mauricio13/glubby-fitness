import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { deleteSet, lastTimeFor, setSessionNote, updateExercise, upsertSegment, type Exercise, type Machine, type SetRow } from '@/db/repo';
import {
  cardioConfig, cardioTotals, configJson, distFor, distOf, fieldsOf, fmtField, MAX_CUSTOM, MAX_SEGMENTS, minSec, boxNum, boxValue,
  nextCustomKey, orderedTotals, parseSegment, secondsOf, segmentCount, segmentData, segmentIn, shownFields, summarize, targetText, unitText,
  type CardioConfig, type Dist, type FieldDef, type Segment,
} from '@/lib/cardio';
import { useApp, useData, useTheme } from '@/lib/store';
import type { Scheme } from '@/lib/training';
import { IconClose, IconSwap } from './icons';
import { MachinePicker } from './MachinePicker';
import { Btn, Card, ConfirmBtn, Field, NUM, Row, Rows, Seg, Sheet, Toggle, Txt } from './ui';

/** What's in one segment's boxes, by field key; time fields have two boxes, `key.m` and `key.s`. */
type Draft = Record<string, string>;
const isClock = (d: FieldDef) => d.kind === 'time' || d.kind === 'pace';

/** A stored segment's numbers, shown in `du`, as box text. */
function draftOf(s: Segment | null, du: Dist, defs: Map<string, FieldDef>): Draft {
  if (!s) return {};
  const out: Draft = {};
  for (const [k, x] of Object.entries(segmentIn(s, du))) {
    const d = defs.get(k);
    if (d && isClock(d)) { const t = minSec(x); out[`${k}.m`] = t.m; out[`${k}.s`] = t.s; }
    else out[k] = d ? boxValue(d, x) : String(Math.round(x * 100) / 100);
  }
  return out;
}
/** Box text back to numbers, by field key. */
function valuesOf(d: Draft, defs: Map<string, FieldDef>) {
  const out: Record<string, number | null> = {};
  for (const key of new Set(Object.keys(d).map(k => k.replace(/\.[ms]$/, '')))) {
    const def = defs.get(key);
    out[key] = def && isClock(def) ? secondsOf(d[`${key}.m`], d[`${key}.s`]) : boxNum(d[key]);
  }
  return out;
}
const countDone = (drafts: Record<number, Draft>, defs: Map<string, FieldDef>) =>
  Object.values(drafts).filter(d => Object.values(valuesOf(d, defs)).some(x => (x ?? 0) > 0)).length;

type Props = {
  seId: string; sessionId: string; ex: Exercise; machine: Machine | null; cue: string | null; scheme: Scheme; sets: SetRow[]; note: string | null;
  onSwap: () => void; onRemove: () => void; onScheme: (s: Scheme) => void; onLogged: (seId: string, n: number) => void; onMachine: (id: string | null) => void;
};

/**
 * A cardio exercise in a workout: segments instead of sets, each with the exercise's fields (time, speed, incline…), and
 * the totals under them. Shown in the exercise's distance unit; switching it shows the page again, converted.
 */
export function CardioPage(props: Props) {
  const { liftUnit } = useApp();
  const cfg = cardioConfig(props.ex);
  const du = distOf(cfg, liftUnit);
  return <CardioBody key={du} {...props} cfg={cfg} du={du} />;
}

function CardioBody({ seId, sessionId, ex, machine, cue, scheme: saved, sets, note: todayNote, onSwap, onRemove, onScheme, onLogged, onMachine, cfg, du }: Props & { cfg: CardioConfig; du: Dist }) {
  const { db, bump, liftUnit, theme: t } = useApp();
  const defs = new Map(fieldsOf(cfg).map(d => [d.key, d]));
  const shown = shownFields(cfg);
  const [scheme, setScheme] = useState(saved);
  const count = segmentCount(scheme);
  const machineId = machine?.id ?? null;
  const lastTime = useData(d => lastTimeFor(d, ex.id, machineId, sessionId), [ex.id, machineId, sessionId]);
  const lastSegs = (lastTime?.sets ?? []).map(s => ({ i: s.set_index, seg: parseSegment(s.data) }));
  const last = lastTime ? summarize(lastTime.sets, cfg, du) : null;
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() =>
    Object.fromEntries(sets.map(s => [s.set_index, draftOf(parseSegment(s.data), du, defs)])));
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [today, setToday] = useState(todayNote ?? '');

  const write = (i: number, d: Draft) => upsertSegment(db, seId, i, segmentData(du, valuesOf(d, defs)), du === 'km' ? 'kg' : 'lb');
  const change = (i: number, key: string, value: string) => {
    const d = { ...drafts[i], [key]: value.replace(',', '.').replace(/[^\d.]/g, '') };
    const next = { ...drafts, [i]: d };
    setDrafts(next);
    void write(i, d);
    onLogged(seId, countDone(next, defs));
  };
  const layout = (s: Scheme) => { setScheme(s); onScheme(s); };
  const addSegment = () => layout({ ...scheme, extra: (scheme.extra ?? 0) + 1 });
  const canRemove = count > 1;
  const removeSegment = async (index: number) => {
    const extra = scheme.extra ?? 0;
    const less: Scheme | null = extra > 0 ? { ...scheme, extra: extra - 1 }
      : scheme.cardio && scheme.type === 'straight' && scheme.sets > 1 ? { ...scheme, sets: scheme.sets - 1 } : null;
    if (!less) return;
    const next: Record<number, Draft> = {}, end = count - 1;
    for (let i = 0; i < end; i++) { const d = drafts[i < index ? i : i + 1]; if (d) next[i] = d; }
    setDrafts(next);
    layout(less);
    onLogged(seId, countDone(next, defs));
    for (let i = index; i < end; i++) await (next[i] ? write(i, next[i]) : deleteSet(db, seId, i));
    await deleteSet(db, seId, end);
  };
  const saveConfig = async (c: CardioConfig) => { await updateExercise(db, ex.id, { cardio: configJson(c) }); bump(); };
  const otherDist: Dist = du === 'mi' ? 'km' : 'mi';

  // Totals as you type.
  const now = Object.values(drafts).map(d => segmentData(du, valuesOf(d, defs))).map(x => parseSegment(x)).filter((x): x is Segment => !!x);
  const totals = now.length ? orderedTotals(cardioTotals(now, du, fieldsOf(cfg)), cfg) : [];
  const target = targetText(scheme.cardio, cfg, du);

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Txt k="small">cardio</Txt>
        <Txt k="h2">{ex.name}</Txt>
        {cue ? <Txt style={{ color: t.acc }}>• {cue}</Txt> : null}
        {lastTime?.note?.trim() ? <Txt k="small">Last time: {lastTime.note.trim()}</Txt> : null}
      </View>
      <MachinePicker ex={ex} machineId={machineId} onPick={onMachine} />
      <Row style={{ flexWrap: 'wrap' }}>
        <Pressable onPress={onSwap} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.s2 }}>
          <IconSwap color={t.ink} size={18} /><Txt style={{ fontSize: 14, fontWeight: '600' }}>Swap</Txt>
        </Pressable>
        <Btn small kind="ghost" title="Remove from today" onPress={onRemove} />
      </Row>

      {target || last ? (
        <Card style={{ gap: 6 }}>
          {target ? <Txt num><Txt k="label">Target  </Txt>{target}</Txt> : null}
          {last ? <Txt k="mute" num>Last time: {last.line || '—'}</Txt> : null}
        </Card>
      ) : null}

      <Row style={{ justifyContent: 'space-between' }}>
        <Btn small title="Fields" label={`Choose the fields for ${ex.name}`} onPress={() => setFieldsOpen(true)} />
        <Btn small kind="ghost" title={du} label={`Distance in ${du} for this exercise. Switch to ${otherDist}`} style={{ minWidth: 44 }}
          onPress={() => { const { du: _, ...rest } = cfg; void saveConfig(otherDist === distFor(liftUnit) ? rest : { ...rest, du: otherDist }); }} />
      </Row>

      {Array.from({ length: count }, (_, i) => {
        const d = drafts[i] ?? {};
        const prev = lastSegs.find(x => x.i === i)?.seg ?? null;
        const ph = draftOf(prev, du, defs);
        const has = Object.values(valuesOf(d, defs)).some(x => (x ?? 0) > 0);
        return (
          <Card key={i} style={{ gap: 10 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt k="label">{count > 1 ? `Segment ${i + 1}` : 'Your numbers'}</Txt>
              {canRemove ? <RemoveSegment n={i + 1} logged={has} onRemove={() => removeSegment(i)} /> : null}
            </Row>
            {shown.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {shown.map(f => <FieldBox key={f.key} def={f} du={du} draft={d} placeholder={ph} seg={i + 1} onChange={(k, v) => change(i, k, v)} />)}
              </View>
            ) : <Txt k="mute">No fields switched on. Tap Fields to pick some.</Txt>}
          </Card>
        );
      })}
      <Btn title="+ Add a segment" onPress={addSegment} disabled={count >= MAX_SEGMENTS} />
      <Txt k="small">One segment for a steady session, more for intervals. Adding or removing them changes today only.</Txt>

      {totals.length ? (
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          <Txt k="label" style={{ paddingVertical: 6 }}>{now.length > 1 ? `Totals · ${now.length} segments` : 'Totals'}</Txt>
          <Rows top>{totals.map(({ def, value }) => (
            <Row key={def.key} style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
              <Txt k="mute">{def.sum ? def.label : `Avg ${def.label.toLowerCase()}`}</Txt>
              <Txt num style={{ fontWeight: '600' }}>{fmtField(def, value, du)}</Txt>
            </Row>
          ))}</Rows>
        </Card>
      ) : null}

      <View style={{ gap: 6, marginTop: 4 }}>
        <Txt k="label">Note for today</Txt>
        <TextInput value={today} onChangeText={v => { setToday(v); setSessionNote(db, seId, v); }} multiline
          placeholder="Felt easy, windy outside…" placeholderTextColor={t.dim} accessibilityLabel={`Note for today on ${ex.name}`}
          style={{ minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, color: t.ink, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'top', fontSize: 16 }} />
        <Txt k="small">Only for this workout. Shows next time, and stays private.</Txt>
      </View>
      <FieldsSheet open={fieldsOpen} onClose={() => setFieldsOpen(false)} name={ex.name} cfg={cfg} du={du} onSave={saveConfig} />
    </View>
  );
}

/** One field's box (two for a time: minutes and seconds), with its name above and unit under. */
function FieldBox({ def, du, draft, placeholder, seg, onChange }: {
  def: FieldDef; du: Dist; draft: Draft; placeholder: Draft; seg: number; onChange: (key: string, v: string) => void;
}) {
  const t = useTheme();
  const box = { minWidth: 0, height: 52, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, color: t.ink,
    fontSize: 20, fontWeight: '700' as const, textAlign: 'center' as const, paddingHorizontal: 6 };
  const unit = unitText(def, du);
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, gap: 4 }}>
      <Txt k="small" numberOfLines={1}>{def.label}{unit ? ` · ${unit}` : ''}</Txt>
      {isClock(def) ? (
        <Row gap={4}>
          <TextInput value={draft[`${def.key}.m`] ?? ''} onChangeText={v => onChange(`${def.key}.m`, v)} keyboardType="number-pad" selectTextOnFocus
            placeholder={placeholder[`${def.key}.m`] ?? 'min'} placeholderTextColor={t.dim} accessibilityLabel={`${def.label} minutes, segment ${seg}`} style={[box, { flex: 1 }, NUM]} />
          <Txt k="mute">:</Txt>
          <TextInput value={draft[`${def.key}.s`] ?? ''} onChangeText={v => onChange(`${def.key}.s`, v)} keyboardType="number-pad" selectTextOnFocus
            placeholder={placeholder[`${def.key}.s`] ?? 'sec'} placeholderTextColor={t.dim} accessibilityLabel={`${def.label} seconds, segment ${seg}`} style={[box, { flex: 1 }, NUM]} />
        </Row>
      ) : (
        <TextInput value={draft[def.key] ?? ''} onChangeText={v => onChange(def.key, v)} keyboardType="decimal-pad" selectTextOnFocus
          placeholder={placeholder[def.key] ?? '0'} placeholderTextColor={t.dim} accessibilityLabel={`${def.label}, segment ${seg}`} style={[box, NUM]} />
      )}
    </View>
  );
}

function RemoveSegment({ n, logged, onRemove }: { n: number; logged: boolean; onRemove: () => void }) {
  const t = useTheme();
  const [asking, setAsking] = useState(false);
  if (asking && logged) return <Btn small kind="danger" title="Remove?" label={`Tap again to remove segment ${n}`} onPress={() => { setAsking(false); onRemove(); }} />;
  return (
    <Pressable onPress={() => (logged ? setAsking(true) : onRemove())} accessibilityRole="button" accessibilityLabel={`Remove segment ${n}`} hitSlop={4}
      style={({ pressed }) => ({ width: 40, height: 40, marginVertical: -8, marginRight: -10, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <IconClose color={t.mute} size={18} />
    </Pressable>
  );
}

/**
 * Switch an exercise's fields on and off, and add your own with a name and unit. Saved at once, for every workout with
 * this exercise. Switching one off keeps the numbers already logged in it.
 */
export function FieldsSheet({ open, onClose, name, cfg, du, onSave }: {
  open: boolean; onClose: () => void; name: string; cfg: CardioConfig; du: Dist; onSave: (c: CardioConfig) => void;
}) {
  const [label, setLabel] = useState('');
  const [unit, setUnit] = useState('');
  const [sum, setSum] = useState<'avg' | 'sum'>('avg');
  const on = new Set(cfg.on);
  const flip = (k: string, v: boolean) => onSave({ ...cfg, on: v ? [...cfg.on, k] : cfg.on.filter(x => x !== k) });
  const add = () => {
    const clean = label.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!clean || cfg.custom.length >= MAX_CUSTOM) return;
    const k = nextCustomKey(cfg);
    onSave({ ...cfg, on: [...cfg.on, k], custom: [...cfg.custom, { k, name: clean, unit: unit.trim().slice(0, 10), sum: sum === 'sum' }] });
    setLabel(''); setUnit('');
  };
  const all = fieldsOf(cfg);
  return (
    <Sheet open={open} onClose={onClose} title={`Fields for ${name}`}>
      <Txt k="mute">Switch on what you want to log. Numbers you already logged stay, also in a field you switch off.</Txt>
      <Rows>{all.map(f => (
        <Row key={f.key} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
          <View style={{ flex: 1 }}>
            <Txt>{f.label}</Txt>
            <Txt k="small">{[unitText(f, du), f.custom ? (f.sum ? 'adds up' : 'averaged') : ''].filter(Boolean).join(' · ') || ' '}</Txt>
          </View>
          {f.custom ? <ConfirmBtn small kind="plain" title="Delete" confirm="Delete?"
            onPress={() => onSave({ ...cfg, on: cfg.on.filter(x => x !== f.key), custom: cfg.custom.filter(x => x.k !== f.key) })} /> : null}
          <Toggle value={on.has(f.key)} onChange={v => flip(f.key, v)} label={on.has(f.key) ? 'On' : 'Off'} />
        </Row>
      ))}</Rows>
      <Txt k="label">Add your own</Txt>
      <Row>
        <Field value={label} onChangeText={setLabel} placeholder="Name, e.g. Max HR" style={{ flex: 2 }} accessibilityLabel="New field name" maxLength={24} />
        <Field value={unit} onChangeText={setUnit} placeholder="Unit" style={{ flex: 1 }} accessibilityLabel="New field unit" maxLength={10} />
      </Row>
      <Seg value={sum} onChange={setSum} options={[{ v: 'avg', label: 'Totals average it' }, { v: 'sum', label: 'Totals add it up' }]} />
      <Btn kind="primary" title="Add field" onPress={add} disabled={!label.trim() || cfg.custom.length >= MAX_CUSTOM} />
    </Sheet>
  );
}

