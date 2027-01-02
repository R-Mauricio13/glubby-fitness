import { SairaSemiCondensed_500Medium } from '@expo-google-fonts/saira-semi-condensed/500Medium';
import { SairaSemiCondensed_600SemiBold } from '@expo-google-fonts/saira-semi-condensed/600SemiBold';
import { SairaSemiCondensed_700Bold } from '@expo-google-fonts/saira-semi-condensed/700Bold';
import { loadAsync } from 'expo-font';
import { useSyncExternalStore } from 'react';
import type { TextStyle } from 'react-native';

/**
 * Saira Semi Condensed for headings, labels and big numbers (0.7.0); body text stays the phone's own font.
 * Loaded at start from the app's files (in Expo Go too); until it's in, or if it fails, text uses the phone's font.
 * Each weight is its own family: a font of one weight asked to be bolder is drawn fake-bold.
 */
const FAMILY = {
  '500': 'SairaSemiCondensed_500Medium',
  '600': 'SairaSemiCondensed_600SemiBold',
  '700': 'SairaSemiCondensed_700Bold',
} as const;
export type DisplayWeight = keyof typeof FAMILY;

let ready = false;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;

/** Start loading (once). Resolves when it's in or has failed; never rejects. */
export function loadFonts() {
  loading ??= loadAsync({
    [FAMILY['500']]: SairaSemiCondensed_500Medium,
    [FAMILY['600']]: SairaSemiCondensed_600SemiBold,
    [FAMILY['700']]: SairaSemiCondensed_700Bold,
  }).then(() => { ready = true; listeners.forEach(l => l()); }, e => console.log('Font:', e));
  return loading;
}

/** Wait for the font, but no longer than `ms`: it shows up by itself if it comes later. */
export const fontsOrTimeout = (ms: number) => Promise.race([loadFonts(), new Promise<void>(r => setTimeout(r, ms))]);

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const isReady = () => ready;
export const useFontsReady = () => useSyncExternalStore(subscribe, isReady, isReady);

const nearest = (w: TextStyle['fontWeight']): DisplayWeight => {
  const n = w === 'bold' ? 700 : Number(w) || 400;
  return n >= 700 ? '700' : n >= 600 ? '600' : '500';
};

/** The display font at a weight, or the phone's font at that weight while it isn't loaded. */
export const displayFont = (w: TextStyle['fontWeight'], loaded: boolean): TextStyle =>
  loaded ? { fontFamily: FAMILY[nearest(w)], fontWeight: 'normal' } : { fontWeight: w };
