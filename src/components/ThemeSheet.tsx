import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp, useTheme } from '@/lib/store';
import { normHex } from '@/theme/color';
import {
  buildCustom, customFrom, DARK_THEMES, isDarkShade, LIGHT_THEMES, presetId, shadeBg, shadeOf, THEMES, tooClose, type CustomTheme, type Theme,
} from '@/theme/themes';
import { Btn, Field, Row, Sheet, Txt, useDisplay } from './ui';

/** The color theme sheet: dark and light presets, and Make your own. */
export function ThemeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { themeId, setTheme, custom, setCustom } = useApp();
  const [draft, setDraft] = useState<CustomTheme | null>(null);
  const close = () => { setDraft(null); onClose(); };
  const picked = themeId === 'custom' && custom ? 'custom' : presetId(themeId);
  return (
    <Sheet open={open} onClose={close} title={draft ? 'Make your own' : 'Color theme'} fixed={draft ? <Preview th={buildCustom(draft)} /> : null}>
      {draft ? (
        <Maker draft={draft} onChange={setDraft} onCancel={() => setDraft(null)}
          onSave={() => { setCustom(draft); setDraft(null); }} />
      ) : (
        <>
          <Txt k="label">Dark</Txt>
          <Grid ids={DARK_THEMES} picked={picked} onPick={setTheme} />
          <Txt k="label" style={{ marginTop: 4 }}>Light</Txt>
          <Grid ids={LIGHT_THEMES} picked={picked} onPick={setTheme} />
          <Txt k="label" style={{ marginTop: 4 }}>Your own</Txt>
          {custom ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Tile th={buildCustom(custom)} on={picked === 'custom'} onPress={() => setTheme('custom')} />
              <View style={{ flexBasis: '45%', flexGrow: 1, justifyContent: 'center' }}>
                <Btn title="Edit" onPress={() => setDraft(custom)} />
              </View>
            </View>
          ) : (
            <Btn title="Make your own" onPress={() => setDraft(customFrom(picked))} />
          )}
        </>
      )}
    </Sheet>
  );
}

function Grid({ ids, picked, onPick }: { ids: string[]; picked: string; onPick: (id: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {ids.map(id => <Tile key={id} th={THEMES[id]} on={id === picked} onPress={() => onPick(id)} />)}
    </View>
  );
}

function Tile({ th, on, onPress }: { th: Theme; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" aria-checked={on} accessibilityLabel={th.name}
      style={{ flexBasis: '45%', flexGrow: 1, borderRadius: 14, borderWidth: 2, borderColor: on ? th.acc : th.line, backgroundColor: th.bg, padding: 10, gap: 8 }}>
      <View style={{ backgroundColor: th.s1, borderRadius: 8, borderWidth: 1, borderColor: th.line, padding: 8, gap: 5 }}>
        <View style={{ height: 6, width: '60%', borderRadius: 3, backgroundColor: th.ink }} />
        <View style={{ height: 6, width: '38%', borderRadius: 3, backgroundColor: th.mute }} />
        <Row gap={5}>{[th.acc, th.up, th.down].map((c, i) => <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c }} />)}</Row>
      </View>
      <Txt style={{ color: th.ink, fontSize: 14 }}>{th.name}{on ? '  ✓' : ''}</Txt>
    </Pressable>
  );
}

const ACCENTS = ['#7cc4ff', '#4493f8', '#7aa2f7', '#bd93f9', '#cba6f7', '#ff79c6', '#ff9e64', '#f1c40f', '#a6e3a1', '#2aa198', '#0969da', '#8839ef', '#286983', '#d20f39'];
const GOOD = ['#6fdc9a', '#3fb950', '#a6e3a1', '#50fa7b', '#1a7f37', '#56949f', '#7cc4ff'];
const BAD = ['#ff7b7b', '#f85149', '#f38ba8', '#ff9e64', '#d1242f', '#b4637a', '#f1c40f'];

function Maker({ draft, onChange, onSave, onCancel }: {
  draft: CustomTheme; onChange: (c: CustomTheme) => void; onSave: () => void; onCancel: () => void;
}) {
  const t = useTheme();
  const th = buildCustom(draft);
  const shade = draft.shade ?? shadeOf(draft.base);
  return (
    <>
      <Txt k="label">Start from</Txt>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[...DARK_THEMES, ...LIGHT_THEMES].map(id => {
          const p = THEMES[id], on = id === draft.base;
          return (
            <Pressable key={id} onPress={() => onChange({ ...customFrom(id) })} accessibilityRole="radio" aria-checked={on} accessibilityLabel={p.name}
              style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: p.bg, borderWidth: 2, borderColor: on ? t.ink : t.line, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: p.acc }} />
            </Pressable>
          );
        })}
      </View>
      <Txt k="small">{THEMES[draft.base].name}: its colors, then change any of them below.</Txt>

      <Txt k="label" style={{ marginTop: 4 }}>Background</Txt>
      <ShadeSlider value={shade} base={draft.base} onChange={s => onChange({ ...draft, shade: s })} />

      <ColorPick label="Accent" value={draft.acc} swatches={ACCENTS} th={th} onChange={acc => onChange({ ...draft, acc })} />
      <ColorPick label="Good changes" value={draft.down} swatches={GOOD} th={th} onChange={down => onChange({ ...draft, down })} />
      <ColorPick label="Bad changes and delete" value={draft.up} swatches={BAD} th={th} onChange={up => onChange({ ...draft, up })} />
      <Txt k="small">Text on the accent and other text colors are picked for you, so they stay readable.</Txt>

      <Btn kind="primary" title="Use this theme" onPress={onSave} />
      <Btn kind="ghost" title="Back" onPress={onCancel} />
    </>
  );
}

/** A small mock of the app in the draft's colors: it changes as you pick. */
function Preview({ th }: { th: Theme }) {
  const font = useDisplay();
  return (
    <View accessibilityLabel="Preview" style={{ backgroundColor: th.bg, borderRadius: 16, borderWidth: 1, borderColor: th.line, padding: 10, gap: 8 }}>
      <Text style={[{ color: th.ink, fontSize: 20, lineHeight: 24 }, font('700')]}>Push day</Text>
      <View style={{ backgroundColor: th.s1, borderRadius: 12, borderWidth: 1, borderColor: th.line, padding: 10, gap: 4 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={[{ color: th.ink, fontSize: 16 }, font('600')]}>Bench press</Text>
          <Text style={[{ color: th.acc, fontSize: 16 }, font('700')]}>225 lb</Text>
        </Row>
        <Text style={{ color: th.mute, fontSize: 13 }}>3 sets of 5 · last time 220 lb</Text>
        <Svg width="100%" height={34} viewBox="0 0 200 44" preserveAspectRatio="none">
          <Path d="M0 38 L30 32 L60 34 L90 24 L120 26 L150 14 L200 6" stroke={th.acc} strokeWidth={2.5} fill="none" />
        </Svg>
        <Row gap={14}>
          <Text style={[{ color: th.down, fontSize: 14 }, font('600')]}>+5 lb</Text>
          <Text style={[{ color: th.up, fontSize: 14 }, font('600')]}>−2 lb</Text>
          <Text style={{ color: th.dim, fontSize: 13 }}>placeholder</Text>
        </Row>
      </View>
      <View style={{ backgroundColor: th.acc, borderRadius: 12, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[{ color: th.on, fontSize: 16 }, font('600')]}>Start workout</Text>
      </View>
    </View>
  );
}

const STEP = 0.05;
const round = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 100) / 100;

/** Background from darkest to lightest (the mid-greys in between are left out). Drag or tap the bar, or use − and +. */
function ShadeSlider({ value, base, onChange }: { value: number; base: string; onChange: (v: number) => void }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const at = (x: number) => { if (w > 0) onChange(round(x / w)); };
  const step = (d: number) => {
    let v = round(value + d * STEP);
    if (isDarkShade(v) !== isDarkShade(value) && Math.abs(v - 0.5) < 0.05) v = d > 0 ? 0.55 : 0.45; // jump over the gap
    onChange(v);
  };
  const end = (d: number, s: string, label: string) => (
    <Pressable onPress={() => step(d)} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: t.line, backgroundColor: t.s2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: t.ink, fontSize: 20 }}>{s}</Text>
    </Pressable>
  );
  return (
    <Row gap={10}>
      {end(-1, '−', 'Darker')}
      <View
        accessible accessibilityRole="adjustable" accessibilityLabel="Background shade"
        accessibilityValue={{ text: `${isDarkShade(value) ? 'Dark' : 'Light'}, ${Math.round(value * 100)}%` }}
        accessibilityActions={[{ name: 'increment', label: 'Lighter' }, { name: 'decrement', label: 'Darker' }]}
        onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={e => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={e => at(e.nativeEvent.locationX)} onResponderMove={e => at(e.nativeEvent.locationX)}
        style={{ flex: 1, height: 44, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: 14, borderRadius: 7, flexDirection: 'row', overflow: 'hidden', borderWidth: 1, borderColor: t.line }}>
          {[0.02, 0.12, 0.22, 0.32, 0.42, 0.6, 0.7, 0.8, 0.9, 1].map(s => (
            <View key={s} style={{ flex: 1, backgroundColor: shadeBg(base, s) }} />
          ))}
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, value * w - 12), top: 10, width: 24, height: 24, borderRadius: 12,
          backgroundColor: shadeBg(base, value), borderWidth: 3, borderColor: t.ink }} />
      </View>
      {end(1, '+', 'Lighter')}
    </Row>
  );
}

/** Swatches and a box for any hex color. A color too close to the background is refused, with a note why. */
function ColorPick({ label, value, swatches, th, onChange }: {
  label: string; value: string; swatches: string[]; th: Theme; onChange: (hex: string) => void;
}) {
  const t = useTheme();
  const [text, setText] = useState(value);
  const [why, setWhy] = useState<string | null>(null);
  const [shown, setShown] = useState(value);
  if (value !== shown) { setShown(value); setText(value); setWhy(null); } // changed from outside (another preset)
  const pick = (hex: string) => {
    const no = tooClose(hex, th);
    setWhy(no);
    if (!no) onChange(hex);
  };
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Txt k="label">{label}</Txt>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[...new Set([value, ...swatches])].map(c => {
          const on = c.toLowerCase() === value.toLowerCase();
          return (
            <Pressable key={c} onPress={() => pick(c)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${label} ${c}`}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: on ? 3 : 1, borderColor: on ? t.ink : t.line }} />
          );
        })}
      </View>
      <Field value={text} onChangeText={s => {
        setText(s);
        // 6 digits (3 would match while typing the 6): '#' optional.
        const hex = s.replace('#', '').trim().length === 6 ? normHex(s) : null;
        if (hex) pick(hex); else setWhy(null);
      }} onBlur={() => { const h = normHex(text); if (h && h !== value) { setText(h); pick(h); } }} autoCapitalize="none" autoCorrect={false} maxLength={7} placeholder="#7cc4ff" accessibilityLabel={`${label}, hex color`} />
      {why ? <Txt k="small" style={{ color: t.up }}>{why}</Txt> : null}
    </View>
  );
}
