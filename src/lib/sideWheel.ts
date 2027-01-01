import { useEffect, type RefObject } from 'react';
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
