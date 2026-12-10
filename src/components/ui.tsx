import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  useWindowDimensions, View, type GestureResponderEvent, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { alpha } from '@/theme/themes';

export const NUM: TextStyle = { fontVariant: ['tabular-nums'] };

const NATIVE = Platform.OS !== 'web'; // the browser has no native animation driver

/** An animated number that glides to `to` whenever it changes. */
function useGlide(to: number, useNativeDriver: boolean) {
  const [v] = useState(() => new Animated.Value(to));
  useEffect(() => {
    const a = Animated.timing(v, { toValue: to, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver });
    a.start();
    return () => a.stop();
  }, [v, to, useNativeDriver]);
  return v;
}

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
  const x = useGlide(value ? 16 : 0, NATIVE);
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
      {label ? <Text style={{ color: value ? t.acc : t.mute, fontSize: 13 }}>{label}</Text> : null}
      <View style={{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: value ? alpha(t.acc, 0.25) : t.line,
        borderWidth: 1, borderColor: value ? t.acc : t.line }}>
        <Animated.View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: value ? t.acc : t.mute, transform: [{ translateX: x }] }} />
      </View>
    </Pressable>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  const at = options.findIndex(o => o.v === value);
  const pos = useGlide(Math.max(0, at), false); // moves `left`, which the native driver can't
  return (
    <View style={{ backgroundColor: t.well, borderRadius: 12, borderWidth: 1, borderColor: t.line, padding: 3 }}>
      <View style={{ flexDirection: 'row' }}>
        {at >= 0 ? (
          <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, width: `${100 / options.length}%`, borderRadius: 9, backgroundColor: t.s2,
            left: pos.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${100 / options.length}%`] }) }} />
        ) : null}
        {options.map(o => (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="button" accessibilityState={{ selected: o.v === value }}
            style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: o.v === value ? t.ink : t.mute, fontWeight: '500' }}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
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

/** Keeps showing what it last had while the sheet slides away: callers usually clear the content as they close it. */
const Held = memo(function Held({ children }: { open: boolean; children: ReactNode }) { return <>{children}</>; }, (_, next) => !next.open);

/**
 * Bottom sheet built on Modal; content scrolls when long. Slides up, follows the finger, and closes when swiped down
 * from its header, or from its content when that is scrolled to the top.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const screen = useWindowDimensions().height;
  const [mounted, setMounted] = useState(open); // stays true until the closing slide ends
  const [height, setHeight] = useState(0); // 0 until the sheet has been measured
  const [away] = useState(() => new Animated.Value(1)); // 0 = fully open, 1 = off the bottom
  const touch = useRef({ x: 0, y: 0, from: 0, lastY: 0, lastT: 0, speed: 0 });
  const scrolled = useRef(0);
  if (open && !mounted) setMounted(true);

  const ready = height > 0;
  useEffect(() => {
    if (!ready) return;
    const a = Animated.timing(away, {
      toValue: open ? 0 : 1, duration: open ? 280 : 200, easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: NATIVE,
    });
    a.start(({ finished }) => { if (finished && !open) { scrolled.current = 0; setMounted(false); setHeight(0); } });
    return () => a.stop();
  }, [open, ready, away]);

  const settle = () => Animated.timing(away, { toValue: 0, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  const down = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    touch.current = { x: pageX, y: pageY, from: pageY, lastY: pageY, lastT: Date.now(), speed: 0 };
    return false; // only note where it started; taps still reach the buttons
  };
  const pulling = (e: GestureResponderEvent) => {
    const dy = e.nativeEvent.pageY - touch.current.y, dx = Math.abs(e.nativeEvent.pageX - touch.current.x);
    return open && e.nativeEvent.touches.length < 2 && dy > 5 && dy > dx * 1.5;
  };
  const grab = (e: GestureResponderEvent) => { away.stopAnimation(); touch.current.from = e.nativeEvent.pageY; };
  const drag = (e: GestureResponderEvent) => {
    const y = e.nativeEvent.pageY, now = Date.now(), m = touch.current;
    if (now > m.lastT) { m.speed = (y - m.lastY) / (now - m.lastT); m.lastY = y; m.lastT = now; }
    away.setValue(Math.max(0, (y - m.from) / height));
  };
  const drop = (e: GestureResponderEvent) => {
    const m = touch.current, moved = e.nativeEvent.pageY - m.from;
    const flick = m.speed > 0.5 && Date.now() - m.lastT < 100 && moved > 20;
    if (flick || moved > height * 0.35) onClose(); else settle();
  };
  const pull = {
    onResponderGrant: grab, onResponderMove: drag, onResponderRelease: drop, onResponderTerminate: settle, onResponderTerminationRequest: () => false,
  };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000a', opacity: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View
          onLayout={e => setHeight(e.nativeEvent.layout.height)}
          onStartShouldSetResponderCapture={down}
          onMoveShouldSetResponderCapture={e => scrolled.current <= 0 && pulling(e)}
          {...pull}
          style={{ maxHeight: '86%', backgroundColor: t.s1, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: t.line,
            paddingHorizontal: 16, paddingBottom: 16 + ins.bottom,
            transform: [{ translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, height || screen] }) }] }}>
          <Held open={open}>
            <View onMoveShouldSetResponder={pulling} {...pull} style={{ paddingTop: 10, paddingBottom: title ? 10 : 12 }}>
              <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.line }} />
              {title ? <Txt k="h3" style={{ marginTop: 12 }}>{title}</Txt> : null}
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }} scrollEventThrottle={16}
              onScroll={e => { scrolled.current = e.nativeEvent.contentOffset.y; }}>{children}</ScrollView>
          </Held>
        </Animated.View>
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
