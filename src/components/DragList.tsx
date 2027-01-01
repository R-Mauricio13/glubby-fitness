import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/lib/store';
import { IconDrag } from './icons';

const GLIDE = { duration: 200, easing: Easing.out(Easing.cubic) };

/** Where a row starts: the heights and gaps of everything above it. Without `id`, the whole list's height. */
function topOf(order: string[], heights: Record<string, number>, gap: number, id?: string) {
  'worklet';
  let y = 0;
  for (const k of order) { if (k === id) return y; y += (heights[k] ?? 0) + gap; }
  return Math.max(0, y - gap);
}

type Drag = { measure: (id: string, h: number) => void; order: SharedValue<string[]>; heights: SharedValue<Record<string, number>>; held: SharedValue<string>; last: SharedValue<string>; at: SharedValue<number>; moved: SharedValue<boolean> };

/**
 * A short list reordered by dragging each row's handle. `render` places the handle it's given. Rows sit at positions
 * worked out from the order, so nothing jumps when the new order is saved. No auto-scroll: meant for lists that fit a screen.
 */
export function DragList({ ids, onReorder, render, nameOf, gap = 12 }: {
  ids: string[]; onReorder: (ids: string[]) => void; render: (id: string, handle: ReactNode) => ReactNode; nameOf: (id: string) => string; gap?: number;
}) {
  const order = useSharedValue(ids);
  const heights = useSharedValue<Record<string, number>>({});
  const held = useSharedValue(''); // the row under the finger
  const last = useSharedValue(''); // the latest one held, kept on top while it settles
  const at = useSharedValue(0); // where the held row is
  const moved = useSharedValue(false); // nothing animates until the first move, so the list doesn't fly in when it opens
  const key = ids.join();
  useEffect(() => { order.set(key ? key.split(',') : []); }, [key, order]);
  const tall = useAnimatedStyle(() => ({ height: topOf(order.get(), heights.get(), gap) }));
  // Rows measure themselves all at once. On a phone a shared value written from here reaches the UI thread later, so each row
  // reading it would start from the same empty list and only the last row's height would stay (and no row would ever show).
  // Keep every height here and send the whole list each time.
  const sizes = useRef<Record<string, number>>({});
  const measure = (id: string, h: number) => { sizes.current = { ...sizes.current, [id]: h }; heights.set(sizes.current); };
  const drag = { measure, order, heights, held, last, at, moved };
  const fixed = useMemo(() => (key ? key.split(',').sort() : []), [key]); // rows never change places in the tree, only on screen
  return (
    <Animated.View style={tall}>
      {fixed.map(id => <DragRow key={id} id={id} ids={ids} drag={drag} gap={gap} name={nameOf(id)} onReorder={onReorder} render={render} />)}
    </Animated.View>
  );
}

function DragRow({ id, ids, drag, gap, name, onReorder, render }: {
  id: string; ids: string[]; drag: Drag; gap: number; name: string; onReorder: (ids: string[]) => void; render: (id: string, handle: ReactNode) => ReactNode;
}) {
  const t = useTheme();
  const { measure, order, heights, held, last, at, moved } = drag;
  const from = useSharedValue(0);

  const pan = usePanGesture({
    minDistance: 0, // the handle is only for dragging, so take the touch before the page starts to scroll
    onActivate: () => {
      if (held.get()) return; // one row at a time
      from.set(topOf(order.get(), heights.get(), gap, id));
      at.set(from.get()); moved.set(true); last.set(id); held.set(id);
    },
    onUpdate: e => {
      if (held.get() !== id) return;
      const h = heights.get(), now = order.get();
      const y = Math.min(Math.max(0, from.get() + e.translationY), topOf(now, h, gap) - (h[id] ?? 0));
      at.set(y);
      // Move it to the slot whose top is nearest.
      const rest = now.filter(k => k !== id);
      let best = 0, near = Infinity, top = 0;
      for (let i = 0; i <= rest.length; i++) {
        if (Math.abs(top - y) < near) { near = Math.abs(top - y); best = i; }
        if (i < rest.length) top += (h[rest[i]] ?? 0) + gap;
      }
      if (now[best] !== id) order.set([...rest.slice(0, best), id, ...rest.slice(best)]);
    },
    onFinalize: () => {
      if (held.get() !== id) return;
      held.set('');
      scheduleOnRN(onReorder, order.get());
    },
  });

  const place = useAnimatedStyle(() => {
    const h = heights.get(), now = order.get();
    const up = held.get() === id;
    const y = up ? at.get() : topOf(now, h, gap, id);
    return {
      opacity: now.every(k => h[k] > 0) ? 1 : 0, // until every row is measured
      zIndex: last.get() === id ? 1 : 0,
      transform: [{ translateY: up || !moved.get() ? y : withTiming(y, GLIDE) }, { scale: moved.get() ? withTiming(up ? 1.03 : 1, GLIDE) : 1 }],
    };
  });

  // For screen readers: the handle is adjustable, up and down.
  const step = (d: number) => {
    const i = ids.indexOf(id), j = i + d;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    moved.set(true);
    onReorder(next);
  };

  const handle = (
    <GestureDetector gesture={pan}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={`Move ${name}`} accessibilityValue={{ text: `${ids.indexOf(id) + 1} of ${ids.length}` }}
        accessibilityActions={[{ name: 'increment', label: 'Move down' }, { name: 'decrement', label: 'Move up' }]}
        onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={{ width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
        <IconDrag color={t.mute} size={22} />
      </View>
    </GestureDetector>
  );

  return (
    <Animated.View onLayout={e => measure(id, e.nativeEvent.layout.height)}
      style={[{ position: 'absolute', top: 0, left: 0, right: 0 }, place]}>
      {render(id, handle)}
    </Animated.View>
  );
}
