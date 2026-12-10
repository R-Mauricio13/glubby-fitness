import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { alpha } from '@/theme/themes';

export const NUM: TextStyle = { fontVariant: ['tabular-nums'] };

export function Screen({ children, scroll = true, pad = true }: { children: ReactNode; scroll?: boolean; pad?: boolean }) {
  const t = useTheme();
  // Bottom inset keeps the last items clear of the phone's navigation bar on screens outside the tabs.
  const ins = useSafeAreaInsets();
  const body = <View style={{ padding: pad ? 18 : 0, paddingBottom: 32 + ins.bottom, gap: 12 }}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

type TxtKind = 'h1' | 'h2' | 'h3' | 'body' | 'mute' | 'dim' | 'small' | 'big' | 'label';
export function Txt({ k = 'body', style, children, num, numberOfLines }: {
  k?: TxtKind; style?: StyleProp<TextStyle>; children: ReactNode; num?: boolean; numberOfLines?: number;
}) {
  const t = useTheme();
  const base: Record<TxtKind, TextStyle> = {
    h1: { fontSize: 34, fontWeight: '700', color: t.ink, letterSpacing: -0.8 },
    h2: { fontSize: 24, fontWeight: '700', color: t.ink, letterSpacing: -0.4 },
    h3: { fontSize: 17, fontWeight: '600', color: t.ink },
    body: { fontSize: 16, color: t.ink },
    mute: { fontSize: 14, color: t.mute },
    dim: { fontSize: 13, color: t.mute },
    small: { fontSize: 12, color: t.mute },
    big: { fontSize: 36, fontWeight: '700', color: t.ink, letterSpacing: -0.8 },
    label: { fontSize: 13, color: t.mute, fontWeight: '500' },
  };
  return <Text numberOfLines={numberOfLines} style={[base[k], num && NUM, style]}>{children}</Text>;
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const s: ViewStyle = { backgroundColor: t.s1, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 };
  return onPress
    ? <Pressable onPress={onPress} style={({ pressed }) => [s, pressed && { opacity: 0.8 }, style]}>{children}</Pressable>
    : <View style={[s, style]}>{children}</View>;
}

export function Btn({ title, onPress, kind = 'plain', small, style, disabled }: {
  title: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger' | 'ghost'; small?: boolean;
  style?: StyleProp<ViewStyle>; disabled?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.acc : kind === 'ghost' ? 'transparent' : t.s2;
  const fg = kind === 'primary' ? t.on : kind === 'danger' ? t.up : t.ink;
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [{
        minHeight: small ? 40 : 52, paddingHorizontal: small ? 14 : 18, borderRadius: 12, backgroundColor: bg,
        borderWidth: kind === 'primary' ? 0 : 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center',
        opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
      }, style]}>
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 14 : 16 }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, on, onPress }: { title: string; on?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', borderWidth: 1,
        borderColor: on ? t.acc : t.line, backgroundColor: on ? alpha(t.acc, 0.13) : t.s1 }}>
      <Text style={[{ color: on ? t.acc : t.mute, fontSize: 14, fontWeight: '500' }, NUM]}>{title}</Text>
    </Pressable>
  );
}

export function Row({ children, gap = 8, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Field(props: TextInputProps & { big?: boolean }) {
  const t = useTheme();
  const { big, style, ...rest } = props;
  return (
    <TextInput placeholderTextColor={t.dim} {...rest}
      style={[{ minWidth: 0, minHeight: big ? 60 : 48, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well,
        color: big ? t.acc : t.ink, paddingHorizontal: 14, fontSize: big ? 26 : 16, fontWeight: big ? '700' : '400' }, NUM, style]} />
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
      {label ? <Text style={{ color: value ? t.acc : t.mute, fontSize: 13 }}>{label}</Text> : null}
      <View style={{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: value ? alpha(t.acc, 0.25) : t.line,
        borderWidth: value ? 1 : 0, borderColor: t.acc }}>
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: value ? t.acc : t.mute, transform: [{ translateX: value ? 15 : 0 }] }} />
      </View>
    </Pressable>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.well, borderRadius: 12, borderWidth: 1, borderColor: t.line, padding: 3 }}>
      {options.map(o => (
        <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="button" accessibilityState={{ selected: o.v === value }}
          style={{ flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: o.v === value ? t.s2 : 'transparent' }}>
          <Text style={{ color: o.v === value ? t.ink : t.mute, fontWeight: '500' }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Number box with − / + buttons, used for weight and reps. */
export function Stepper({ value, onChange, step, placeholder, unit, accent }: {
  value: string; onChange: (v: string) => void; step: number; placeholder?: string; unit?: string; accent?: boolean;
}) {
  const t = useTheme();
  const bump = (d: number) => {
    const cur = value === '' ? (placeholder && !Number.isNaN(+placeholder) ? +placeholder - d * step : 0) : +value;
    onChange(String(Math.max(0, Math.round((cur + d * step) * 100) / 100)));
  };
  const btn = (d: number, s: string) => (
    <Pressable onPress={() => bump(d)} accessibilityLabel={d > 0 ? 'Increase' : 'Decrease'}
      style={({ pressed }) => ({ width: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.s2 : 'transparent' })}>
      <Text style={{ color: t.mute, fontSize: 22 }}>{s}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', height: 62, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, overflow: 'hidden' }}>
      {btn(-1, '−')}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <TextInput value={value} onChangeText={s => onChange(s.replace(',', '.').replace(/[^\d.]/g, ''))}
          keyboardType="decimal-pad" placeholder={placeholder ?? '0'} placeholderTextColor={t.dim} selectTextOnFocus
          style={[{ color: accent ? t.acc : t.ink, fontSize: 24, fontWeight: '700', textAlign: 'center', width: '100%', minWidth: 0, padding: 0 }, NUM]} />
        {unit ? <Text style={{ color: t.dim, fontSize: 11 }}>{unit}</Text> : null}
      </View>
      {btn(1, '+')}
    </View>
  );
}

/** Bottom sheet built on Modal; content scrolls when long. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: '#000a' }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ maxHeight: '86%', backgroundColor: t.s1, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: t.line,
          paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16 + ins.bottom }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.line, marginBottom: 12 }} />
          {title ? <Txt k="h3" style={{ marginBottom: 10 }}>{title}</Txt> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A two-tap confirm button: first tap arms it, second tap runs. Avoids native alert dialogs. */
export function ConfirmBtn({ title, confirm, onPress, small }: { title: string; confirm: string; onPress: () => void; small?: boolean }) {
  const [armed, setArmed] = useState(false);
  return <Btn small={small} kind="danger" title={armed ? confirm : title} onPress={() => (armed ? onPress() : setArmed(true))} />;
}

export const styles = StyleSheet.create({ grow: { flex: 1 } });
