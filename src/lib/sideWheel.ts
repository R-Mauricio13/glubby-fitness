import { useEffect, useRef, type RefObject } from 'react';
import { Platform } from 'react-native';

/** The scrollable box at this point, or the nearest one around it. */
function scrollerAt(x: number, y: number) {
  for (let el = document.elementFromPoint(x, y) as HTMLElement | null; el; el = el.parentElement) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
  }
  return null;
}

/**
 * Web on a wide screen: the app is a column in the middle, and a mouse wheel over the empty sides scrolled nothing.
 * Send it to whatever scrolls in the column at the same height.
 */
export function useSideWheel(column: RefObject<unknown>) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onWheel = (e: WheelEvent) => {
      const col = column.current as unknown as HTMLElement | null;
      if (!col || col.contains(e.target as Node)) return;
      const r = col.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right) return;
      const el = scrollerAt(r.left + r.width / 2, Math.min(Math.max(e.clientY, r.top + 1), r.bottom - 1));
      if (!el) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      el.scrollBy({ top: e.deltaY * unit });
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
  }, [column]);
}

/** A ScrollView's box in the page (react-native-web puts `getScrollableNode` on its ref). */
const domOf = (ref: unknown): HTMLElement | null => {
  const r = ref as { getScrollableNode?: () => unknown } | null;
  const n = r?.getScrollableNode ? r.getScrollableNode() : r;
  return typeof HTMLElement !== 'undefined' && n instanceof HTMLElement ? n : null;
};

/**
 * Pass as `ref` to a sideways ScrollView (a chip row): on web, a mouse wheel scrolls it sideways. When the row can't move
 * further that way, the wheel is left alone so the page around it still scrolls. Does nothing on a phone.
 */
export function wheelSideways(ref: unknown) {
  if (Platform.OS !== 'web') return;
  const el = domOf(ref);
  if (!el) return;
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // zoom, or a sideways swipe the browser already does
    const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1);
    const max = el.scrollWidth - el.clientWidth;
    if (max < 1 || (d < 0 && el.scrollLeft <= 0) || (d > 0 && el.scrollLeft >= max - 1)) return;
    e.preventDefault();
    el.scrollLeft += d;
  };
  el.addEventListener('wheel', onWheel, { passive: false });
  return () => el.removeEventListener('wheel', onWheel);
}

/**
 * Web: a pager (paged sideways ScrollView in `pager`) moves a page at a time with a sideways wheel or trackpad swipe,
 * Shift + wheel, and the Left / Right arrow keys (not while typing). A plain wheel still scrolls the page up and down, except
 * over `bar` (the page dots), where any wheel turns pages. `ready`: both are on screen (they aren't while the screen loads).
 */
export function usePagerKeys(pager: RefObject<unknown>, bar: RefObject<unknown>, ready: boolean, go: (by: 1 | -1) => void) {
  const latest = useRef(go);
  useEffect(() => { latest.current = go; });
  useEffect(() => {
    if (Platform.OS !== 'web' || !ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      latest.current(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    const el = domOf(pager.current), dots = domOf(bar.current);
    // One move per gesture: a wheel sends many events, so the next move waits for a short quiet spell.
    let quietUntil = 0;
    const turn = (e: WheelEvent, by: number) => {
      e.preventDefault();
      const now = Date.now(), quiet = now > quietUntil;
      quietUntil = now + 250;
      if (quiet && Math.abs(by) > 2) latest.current(by > 0 ? 1 : -1);
    };
    const onWheel = (e: WheelEvent) => {
      const side = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (side) turn(e, side);
    };
    const onDots = (e: WheelEvent) => turn(e, Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY);
    el?.addEventListener('wheel', onWheel, { passive: false });
    dots?.addEventListener('wheel', onDots, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKey);
      el?.removeEventListener('wheel', onWheel);
      dots?.removeEventListener('wheel', onDots);
    };
  }, [pager, bar, ready]);
}
