import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/lib/store';
import { fmtDate, fw } from '@/lib/util';

// A browser draws chart text in its own default (a serif) unless told otherwise: the same font as the app's text (react-native-web's "System").
// Phones already use their own sans font.
const AXIS = Platform.OS === 'web' ? { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' } : {};

export type Pt = { t: number; v: number; v2?: number; label?: string };

/**
 * Time-scaled line chart: solid points for the main series, dashed line for an optional second
 * series (a 7-day average or estimated 1RM). Tap or drag to read exact values. `unit`: written above the value axis.
 */
export function LineChart({ points, height = 200, legend, unit }: { points: Pt[]; height?: number; legend?: [string, string?]; unit?: string }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  if (!points.length) return null;
  const pl = 48, pr = 12, pt = unit ? 24 : 12, pb = 26;
  const vals = points.flatMap(p => (p.v2 != null ? [p.v, p.v2] : [p.v]));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.15, 1); lo -= pad; hi += pad;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const X = (x: number) => (t1 === t0 ? pl + (w - pl - pr) / 2 : pl + ((x - t0) / (t1 - t0)) * (w - pl - pr));
  const Y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (height - pt - pb);
  const ticks = [0, 1, 2, 3, 4].map(i => lo + ((hi - lo) * i) / 4);
  const path = (k: 'v' | 'v2') => points.filter(p => p[k] != null).map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p[k] as number).toFixed(1)}`).join('');
  const pick = (x: number) => {
    let b = 0;
    points.forEach((p, i) => { if (Math.abs(X(p.t) - x) < Math.abs(X(points[b].t) - x)) b = i; });
    setSel(b);
  };
  const s = sel != null ? points[sel] : null;
  const dec = hi - lo < 8 ? 1 : 0;
  return (
    <View>
      {legend ? (
        <View style={{ flexDirection: 'row', gap: 16, marginBottom: 6 }}>
          <Text style={{ color: t.mute, fontSize: 13 }}><Text style={{ color: t.acc }}>━ </Text>{legend[0]}</Text>
          {legend[1] ? <Text style={{ color: t.mute, fontSize: 13 }}><Text style={{ color: t.mute }}>╍ </Text>{legend[1]}</Text> : null}
        </View>
      ) : null}
      <View
        style={{ height }} onLayout={e => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderGrant={e => pick(e.nativeEvent.locationX)} onResponderMove={e => pick(e.nativeEvent.locationX)}
        onResponderRelease={() => setTimeout(() => setSel(null), 1600)}>
        {w > 0 && (
          <Svg width={w} height={height}>
            {ticks.map((v, i) => (
              <Line key={i} x1={pl} x2={w - pr} y1={Y(v)} y2={Y(v)} stroke={t.line} strokeWidth={1} />
            ))}
            {ticks.map((v, i) => (
              <SvgText {...AXIS} key={`l${i}`} x={pl - 8} y={Y(v) + 4} fill={t.mute} fontSize={12} fontWeight="500" textAnchor="end">{v.toFixed(dec)}</SvgText>
            ))}
            {unit ? <SvgText {...AXIS} x={pl - 8} y={12} fill={t.ink} fontSize={12} fontWeight="700" textAnchor="end">{unit}</SvgText> : null}
            <SvgText {...AXIS} x={pl} y={height - 6} fill={t.mute} fontSize={12} fontWeight="500">{fmtDate(t0)}</SvgText>
            {t1 > t0 ? <SvgText {...AXIS} x={w - pr} y={height - 6} fill={t.mute} fontSize={12} fontWeight="500" textAnchor="end">{fmtDate(t1)}</SvgText> : null}
            {points.some(p => p.v2 != null) ? <Path d={path('v2')} fill="none" stroke={t.mute} strokeWidth={1.5} strokeDasharray="4 3" /> : null}
            <Path d={path('v')} fill="none" stroke={t.acc} strokeWidth={2} strokeLinejoin="round" />
            {points.map((p, i) => <Circle key={i} cx={X(p.t)} cy={Y(p.v)} r={4} fill={t.acc} stroke={t.s1} strokeWidth={2} />)}
            {s ? <Line x1={X(s.t)} x2={X(s.t)} y1={pt} y2={height - pb} stroke={t.dim} /> : null}
          </Svg>
        )}
        {s ? (
          <View style={{ position: 'absolute', top: 0, left: Math.min(Math.max(X(s.t) - 90, 0), Math.max(0, w - 180)), width: 180,
            backgroundColor: t.s2, borderColor: t.line, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: t.ink, fontSize: 13, fontWeight: '500' }}>{fmtDate(s.t)} · {s.label ?? fw(s.v)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
