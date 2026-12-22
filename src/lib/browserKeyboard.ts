import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * The on-screen keyboard in a browser (the iPhone web app). Safari lays it over the page without resizing anything, and
 * react-native-keyboard-controller only works in the Android app. This measures how much of the page's bottom it covers,
 * so `KeyboardScroll` and `Sheet` can end above it, and then brings the box you're typing in into view. Always 0 on Android.
 */
let covered = 0;
const listeners = new Set<() => void>();
const MARGIN = 84; // room for the button under the box, as in the Android app
const isBox = (e: Element | null): e is HTMLElement => !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA');

/** The page's full height, keyboard or not. */
export const pageHeight = () => document.documentElement.clientHeight;

if (Platform.OS === 'web' && typeof window !== 'undefined' && window.visualViewport) {
  const vv = window.visualViewport;
  let box: HTMLElement | null = null; // the last one typed in
  let timer: ReturnType<typeof setTimeout> | undefined;

  const measure = () => {
    const px = isBox(document.activeElement) ? Math.round(pageHeight() - vv.offsetTop - vv.height * vv.scale) : 0;
    const now = px > 80 ? px : 0; // less is a browser bar
    if (now === covered) return;
    covered = now;
    listeners.forEach(l => l());
  };
  const reveal = () => {
    if (!box?.isConnected) return;
    let s = box.parentElement;
    while (s && !(s.scrollHeight > s.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
    if (!s) return;
    const b = box.getBoundingClientRect(), v = s.getBoundingClientRect();
    const below = b.bottom + Math.min(MARGIN, Math.max(0, v.height - b.height - 8)) - v.bottom;
    if (below > 0) s.scrollTop += below;
    else if (b.top < v.top + 8) s.scrollTop -= v.top + 8 - b.top;
  };
  const settle = () => {
    if (isBox(document.activeElement)) { box = document.activeElement; measure(); }
    // Otherwise a button was tapped, which closes the keyboard: moving the page now would slide it from under the finger.
    clearTimeout(timer);
    timer = setTimeout(() => {
      // Safari also slides the whole page up, and can leave it there after the keyboard closes.
      if (vv.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
      measure();
      requestAnimationFrame(() => requestAnimationFrame(reveal)); // once the page is drawn at its new height
    }, 150);
  };
  vv.addEventListener('resize', settle);
  vv.addEventListener('scroll', settle);
  document.addEventListener('focusin', settle);
  document.addEventListener('focusout', settle);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** How many pixels of the page's bottom the browser's keyboard covers. */
export const useBrowserKeyboard = () => useSyncExternalStore(subscribe, () => covered, () => 0);
