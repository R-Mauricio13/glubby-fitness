import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { HeaderShownContext } from 'expo-router/react-navigation';
import { Children, memo, use, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, useNativeGesture, usePanGesture, type NativeGesture, type PanGesture } from 'react-native-gesture-handler';
import { KeyboardAvoidingView, KeyboardAwareScrollView, type KeyboardAwareScrollViewProps } from 'react-native-keyboard-controller';
import Animated, {
  cancelAnimation, Easing, interpolate, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { pageHeight, useBrowserKeyboard } from '@/lib/browserKeyboard';
import { useTheme } from '@/lib/store';
import { displayFont, useFontsReady } from '@/theme/fonts';
import { alpha } from '@/theme/themes';

export const NUM: TextStyle = { fontVariant: ['tabular-nums'] };

/**
 * Saira Semi Condensed at a weight, for headings, labels and big numbers (theme/fonts.ts); the phone's font until it has
 * loaded. Its digits are proportional (it has no tabular figures): keep it off numbers that tick, like a countdown.
 */
export function useDisplay() {
  const loaded = useFontsReady();
  return (w: TextStyle['fontWeight']) => displayFont(w, loaded);
}

/** In a browser the app is a phone-width column, centred, so it doesn't stretch across a computer or iPad screen. */
export const APP_MAX_WIDTH = Platform.OS === 'web' ? 480 : undefined;

/** The app's width: the window's, or the column's in a wide browser window. */
export function useAppWidth() {
  const { width } = useWindowDimensions();
  return APP_MAX_WIDTH ? Math.min(width, APP_MAX_WIDTH) : width;
}

/** A number that glides to `to` whenever it changes. */
function useGlide(to: number) {
  const v = useSharedValue(to);
  useEffect(() => { v.set(withTiming(to, { duration: 180, easing: Easing.out(Easing.cubic) })); }, [v, to]);
  return v;
}

/**
 * ScrollView that keeps the box you're typing in above the keyboard, with room for the button under it. Android draws the
 * app behind the keyboard, so every screen with a text box needs this or `Sheet`. `below`: height of what sits under it
 * on the screen (tab bar, buttons), which the keyboard covers anyway. The page stays where it is when the keyboard closes
 * (the library would scroll back to where you were before typing, away from what you typed).
 */
export function KeyboardScroll({ below = 0, style, ...props }: Omit<KeyboardAwareScrollViewProps, 'extraKeyboardSpace'> & { below?: number }) {
  const kb = useBrowserKeyboard();
  return <KeyboardAwareScrollView bottomOffset={84} extraKeyboardSpace={-below} disableScrollOnKeyboardHide keyboardShouldPersistTaps="handled"
    style={kb ? [style, { marginBottom: Math.max(0, kb - below) }] : style} {...props} />;
}

export function Screen({ children, scroll = true, pad = true, onRefresh }: {
  children: ReactNode; scroll?: boolean; pad?: boolean; /** Pull down to refresh. */ onRefresh?: () => Promise<void>;
}) {
  const t = useTheme();
  const [pulling, setPulling] = useState(false);
  const pull = onRefresh ? (
    <RefreshControl refreshing={pulling} tintColor={t.acc} colors={[t.acc]} progressBackgroundColor={t.s2}
      onRefresh={async () => { setPulling(true); await onRefresh(); setPulling(false); }} />
  ) : undefined;
  // A header already clears the status bar, and the tab bar the phone's navigation bar: leaving room again would show as a gap.
  const header = use(HeaderShownContext), tabBar = use(BottomTabBarHeightContext), tabs = tabBar != null;
  const ins = useSafeAreaInsets();
  const body = <View style={{ padding: pad ? 18 : 0, paddingTop: pad ? (header ? 6 : 18) : 0, paddingBottom: tabs ? 24 : 24 + ins.bottom, gap: 12 }}>{children}</View>;
  return (
    <SafeAreaView edges={header ? [] : ['top']} style={{ flex: 1, backgroundColor: t.bg }}>
      {scroll ? <KeyboardScroll below={tabBar ?? 0} refreshControl={pull}>{body}</KeyboardScroll> : body}
    </SafeAreaView>
  );
}

type TxtKind = 'h1' | 'h2' | 'h3' | 'body' | 'mute' | 'dim' | 'small' | 'big' | 'label';
/** In the display font (the rest in the phone's font). */
const DISPLAY: Partial<Record<TxtKind, TextStyle['fontWeight']>> = { h1: '700', h2: '700', h3: '600', big: '700', label: '500' };
export function Txt({ k = 'body', style, children, num, numberOfLines }: {
  k?: TxtKind; style?: StyleProp<TextStyle>; children: ReactNode; num?: boolean; numberOfLines?: number;
}) {
  const t = useTheme();
  const font = useDisplay();
  const base: Record<TxtKind, TextStyle> = {
    h1: { fontSize: 34, color: t.ink, letterSpacing: -0.4 },
    h2: { fontSize: 24, color: t.ink, letterSpacing: -0.2 },
    h3: { fontSize: 17, color: t.ink },
    body: { fontSize: 16, color: t.ink },
    mute: { fontSize: 14, color: t.mute },
    dim: { fontSize: 13, color: t.mute },
    small: { fontSize: 12, color: t.mute },
    big: { fontSize: 36, color: t.ink, letterSpacing: -0.4 },
    label: { fontSize: 13, color: t.mute },
  };
  const w = DISPLAY[k];
  // A weight given by the screen picks that weight of the display font (asking the font itself to be bolder fakes it).
  const own = w ? StyleSheet.flatten(style)?.fontWeight : undefined;
  return <Text numberOfLines={numberOfLines} style={[base[k], w && font(w), num && NUM, style, own && font(own)]}>{children}</Text>;
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const s: ViewStyle = { backgroundColor: t.s1, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 };
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s, pressed && { opacity: 0.8 }, style]}>{children}</Pressable>
    : <View style={[s, style]}>{children}</View>;
}

export function Btn({ title, label, onPress, kind = 'plain', small, style, disabled }: {
  title: string; /** Read aloud instead of the title. */ label?: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger' | 'ghost'; small?: boolean;
  style?: StyleProp<ViewStyle>; disabled?: boolean;
}) {
  const t = useTheme();
  const font = useDisplay();
  const bg = kind === 'primary' ? t.acc : kind === 'ghost' ? 'transparent' : t.s2;
  const fg = kind === 'primary' ? t.on : kind === 'danger' ? t.up : t.ink;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [{
        minHeight: small ? 40 : 52, paddingHorizontal: small ? 14 : 18, borderRadius: 12, backgroundColor: bg,
        borderWidth: kind === 'primary' ? 0 : 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center',
        opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
      }, style]}>
      <Text style={[{ color: fg, fontSize: small ? 15 : 17 }, font('600')]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, on, onPress }: { title: string; on?: boolean; onPress: () => void }) {
  const t = useTheme();
  const font = useDisplay();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" aria-selected={!!on}
      style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', borderWidth: 1,
        borderColor: on ? t.acc : t.line, backgroundColor: on ? alpha(t.acc, 0.13) : t.s1 }}>
      <Text style={[{ color: on ? t.acc : t.mute, fontSize: 15 }, font('500'), NUM]}>{title}</Text>
    </Pressable>
  );
}

export function Row({ children, gap = 8, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

/** Rows with a line between them. Each row brings its own vertical padding, so the space around a line is even. `top`: also a line above. */
export function Rows({ children, top }: { children: ReactNode; top?: boolean }) {
  const t = useTheme();
  return <View>{Children.toArray(children).map((c, i) => <View key={i} style={{ borderTopWidth: i || top ? 1 : 0, borderColor: t.line }}>{c}</View>)}</View>;
}

export function Field(props: TextInputProps & { big?: boolean }) {
  const t = useTheme();
  const font = useDisplay();
  const { big, style, ...rest } = props;
  return (
    <TextInput placeholderTextColor={t.dim} {...rest}
      style={[{ minWidth: 0, minHeight: big ? 60 : 48, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well,
        color: big ? t.acc : t.ink, paddingHorizontal: 14, fontSize: big ? 28 : 16 }, big && font('700'), NUM, style]} />
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  const t = useTheme();
  const x = useGlide(value ? 16 : 0);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" aria-checked={value}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
      {label ? <Text style={{ color: value ? t.acc : t.mute, fontSize: 13 }}>{label}</Text> : null}
      <View style={{ width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: value ? alpha(t.acc, 0.25) : t.line,
        borderWidth: 1, borderColor: value ? t.acc : t.line }}>
        <Animated.View style={[{ width: 16, height: 16, borderRadius: 8, backgroundColor: value ? t.acc : t.mute }, thumb]} />
      </View>
    </Pressable>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useTheme();
  const font = useDisplay();
  const at = options.findIndex(o => o.v === value);
  const pos = useGlide(Math.max(0, at));
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: `${pos.get() * 100}%` }] })); // % of its own width
  return (
    <View style={{ backgroundColor: t.well, borderRadius: 12, borderWidth: 1, borderColor: t.line, padding: 3 }}>
      <View style={{ flexDirection: 'row' }}>
        {at >= 0 ? (
          <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${100 / options.length}%`, borderRadius: 9,
            // Light themes: a card-white pill with a border, since their button grey is close to the box.
            backgroundColor: t.dark ? t.s2 : t.s1, borderWidth: t.dark ? 0 : 1, borderColor: t.line }, pill]} />
        ) : null}
        {options.map(o => (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="button" aria-selected={o.v === value}
            style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[{ color: o.v === value ? t.ink : t.mute, fontSize: 15 }, font('500')]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Number box with − / + buttons, used for weight and reps. */
export function Stepper({ value, onChange, step, min = 0, label, placeholder, unit, accent }: {
  value: string; onChange: (v: string) => void; step: number; /** Where − stops. */ min?: number; /** Read aloud. */ label?: string; placeholder?: string; unit?: string; accent?: boolean;
}) {
  const t = useTheme();
  const font = useDisplay();
  const bump = (d: number) => {
    const cur = value === '' ? (placeholder && !Number.isNaN(+placeholder) ? +placeholder - d * step : 0) : +value;
    onChange(String(Math.max(min, Math.round((cur + d * step) * 100) / 100)));
  };
  const btn = (d: number, s: string) => (
    <Pressable onPress={() => bump(d)} accessibilityRole="button" accessibilityLabel={`${d > 0 ? 'Increase' : 'Decrease'}${label ? ` ${label}` : ''}`}
      style={({ pressed }) => ({ width: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.s2 : 'transparent' })}>
      <Text style={{ color: t.mute, fontSize: 22 }}>{s}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', height: 62, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.well, overflow: 'hidden' }}>
      {btn(-1, '−')}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <TextInput value={value} onChangeText={s => onChange(s.replace(',', '.').replace(/[^\d.]/g, ''))}
          keyboardType="decimal-pad" accessibilityLabel={label} placeholder={placeholder ?? '0'} placeholderTextColor={t.dim} selectTextOnFocus
          style={[{ color: accent ? t.acc : t.ink, fontSize: 26, textAlign: 'center', width: '100%', minWidth: 0, padding: 0 }, font('700'), NUM]} />
        {unit ? <Text style={{ color: t.dim, fontSize: 11 }}>{unit}</Text> : null}
      </View>
      {btn(1, '+')}
    </View>
  );
}

/** The sheet's drag, or its content's scrolling, around `children`; just them without either. */
function Gesture({ pan, scroll, children }: { pan?: PanGesture | false; scroll?: NativeGesture | false; children: ReactNode }) {
  if (pan) return <GestureDetector gesture={pan}>{children}</GestureDetector>;
  return scroll ? <GestureDetector gesture={scroll}>{children}</GestureDetector> : children;
}

/** Keeps showing what it last had while the sheet slides away: callers usually clear the content as they close it. */
const Held = memo(function Held({ children }: { open: boolean; children: ReactNode }) { return <>{children}</>; }, (_, next) => !next.open);

const WEB = Platform.OS === 'web';
const HIDDEN = 9999; // far enough down to be off any screen until the sheet has been measured

/**
 * Bottom sheet built on Modal; content scrolls when long. Slides up, follows the finger, and can be dragged or flicked
 * off the screen from anywhere on it: a drag that starts in scrolled content first scrolls to the top, then moves the
 * sheet. The drag and the slide run on the UI thread, so a busy app can't make them stutter.
 * In a browser only the top bar drags it: on iPhones a gesture around the content kept it from scrolling.
 * `tall`: always full height, for a list that changes as you type (else the box you type in moves with it).
 * `fixed`: under the title, staying in view while the rest scrolls (a preview of what the content changes).
 */
export function Sheet({ open, onClose, title, tall, fixed, children }: {
  open: boolean; onClose: () => void; title?: string; tall?: boolean; fixed?: ReactNode; children: ReactNode;
}) {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  useWindowDimensions(); // measure again when the window changes
  const room = Math.max(0, useBrowserKeyboard() - ins.bottom); // the browser's keyboard, less the room for the home bar
  const max = WEB ? Math.round((pageHeight() - room) * 0.86) : '86%';
  const [mounted, setMounted] = useState(open); // stays true until the closing slide ends
  const [ready, setReady] = useState(false); // measured, so it can slide in
  const y = useSharedValue(HIDDEN); // how far down the sheet is; 0 = fully open
  const height = useSharedValue(1);
  const header = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const inHeader = useSharedValue(false);
  const from = useSharedValue(-1); // finger position that means y = 0; below 0 while the sheet isn't being dragged
  const list = useAnimatedRef<Animated.ScrollView>();
  if (open && !mounted) setMounted(true);
  // A browser's Modal focuses the button that opened it again when it closes, which scrolls that button back into view:
  // the workout's pager jumped back to "Add an exercise" after adding one. Before the Modal notes it, let go of the button.
  useLayoutEffect(() => {
    if (!WEB || !open) return;
    const el = document.activeElement;
    if (el instanceof HTMLElement && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') el.blur();
  }, [open]);

  useEffect(() => {
    if (!ready) return;
    if (open) { y.set(withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) })); return; }
    const gone = () => { y.set(HIDDEN); scrolled.set(0); setReady(false); setMounted(false); };
    const left = height.get() - y.get(); // nothing left to slide after a swipe
    y.set(withTiming(height.get(), { duration: left < 1 ? 0 : 200, easing: Easing.out(Easing.quad) }, done => { if (done) scheduleOnRN(gone); }));
  }, [open, ready, y, height, scrolled]);

  const onScroll = useAnimatedScrollHandler(e => { scrolled.set(e.contentOffset.y); });
  const scrolling = useNativeGesture();
  const pan = usePanGesture({
    activeOffsetY: [-8, 8], failOffsetX: [-16, 16], simultaneousWith: WEB ? undefined : scrolling,
    onBegin: e => { inHeader.set(e.y < header.get()); from.set(-1); },
    onUpdate: e => {
      if (from.get() < 0) {
        if (e.velocityY <= 0 || !(inHeader.get() || scrolled.get() <= 0)) return; // the content is scrolling
        cancelAnimation(y);
        from.set(Math.max(0, e.absoluteY - y.get()));
      }
      const to = e.absoluteY - from.get();
      y.set(Math.max(0, to));
      if (inHeader.get()) return;
      if (to < 0) from.set(-1); // back at the top: hand the finger back to the content
      else scrollTo(list, 0, 0, false);
    },
    onDeactivate: e => {
      if (from.get() < 0) return;
      from.set(-1);
      const v = e.velocityY, left = height.get() - y.get();
      const away = v > 500 || (v > -300 && y.get() > Math.min(140, height.get() * 0.3));
      // Carry on at the finger's speed: an ease-out of this length starts at exactly v.
      if (away) y.set(withTiming(height.get(), { duration: Math.min(260, Math.max(90, (2000 * left) / Math.max(v, 1))), easing: Easing.out(Easing.quad) }, done => { if (done) scheduleOnRN(onClose); }));
      else y.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }));
    },
  });

  const dim = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [0, height.get()], [1, 0], 'clamp') }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1, paddingBottom: room }}>
        {/* Lifts the sheet onto the keyboard; its content shrinks and scrolls to the focused box. The room for the navigation bar goes behind the keyboard. */}
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={-ins.bottom} style={{ flex: 1 }}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.dark ? '#000000aa' : '#00000066' }, dim]} />
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          <Gesture pan={!WEB && pan}>
            <Animated.View
              onLayout={e => {
                const h = e.nativeEvent.layout.height;
                height.set(h);
                if (!ready) { y.set(h); setReady(true); }
              }}
              style={[{ maxHeight: max, height: tall ? max : undefined, width: '100%', maxWidth: APP_MAX_WIDTH, alignSelf: 'center', backgroundColor: t.s1, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: t.line,
                paddingHorizontal: 16, paddingBottom: 16 + ins.bottom }, slide]}>
              <Held open={open}>
                <Gesture pan={WEB && pan}>
                  <View onLayout={e => header.set(e.nativeEvent.layout.height)} style={{ paddingTop: 10, paddingBottom: title ? 10 : 12 }}>
                    <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.line }} />
                    {title ? <Txt k="h3" style={{ marginTop: 12 }}>{title}</Txt> : null}
                  </View>
                </Gesture>
                {fixed ? <View style={{ paddingBottom: 10 }}>{fixed}</View> : null}
                <Gesture scroll={!WEB && scrolling}>
                  <Animated.ScrollView ref={list} onScroll={onScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never"
                    keyboardShouldPersistTaps="handled" keyboardDismissMode={tall && !WEB ? 'on-drag' : 'none'} contentContainerStyle={{ gap: 10 }}>{children}</Animated.ScrollView>
                </Gesture>
              </Held>
            </Animated.View>
          </Gesture>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** A two-tap confirm button: first tap arms it, second tap runs. Avoids native alert dialogs. */
export function ConfirmBtn({ title, confirm, onPress, small, kind = 'danger' }: {
  title: string; confirm: string; onPress: () => void; small?: boolean; /** Before the first tap. */ kind?: 'danger' | 'plain';
}) {
  const [armed, setArmed] = useState(false);
  return <Btn small={small} kind={armed ? 'danger' : kind} title={armed ? confirm : title} onPress={() => (armed ? onPress() : setArmed(true))} />;
}

export const styles = StyleSheet.create({ grow: { flex: 1 } });
