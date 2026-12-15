import { View } from 'react-native';
import { exerciseName, type PublicProfile } from '@/lib/social';
import { useTheme } from '@/lib/store';
import { parseScheme, schemeSummary } from '@/lib/training';
import { e1rm, fw } from '@/lib/util';
import { Delta, WeighTrend } from './HomeCards';
import { Card, Row, Rows, Txt } from './ui';

/**
 * The public overview someone chose to show: headline and pinned lifts, body weight, program. Your own shows only what
 * is switched on, as others see it. Nothing when it's all off.
 */
export function Overview({ p }: { p: PublicProfile }) {
  const t = useTheme();
  const on = p.mine ? p.switches : null;
  const highlights = p.mine ? !!on?.highlights : p.headline != null || !!p.pins?.length;
  const pins = (highlights ? p.pins ?? [] : []).filter(x => x.series.length);
  const weighins = p.mine && !on?.weighins ? null : p.weighins;
  const program = p.mine && !on?.program ? null : p.program;
  if (!(highlights && (p.headline || pins.length)) && !weighins?.length && !program) return null;

  return (
    <>
      {highlights && (p.headline || pins.length) ? (
        <Card>
          {p.headline ? <Txt k="h3" style={{ color: t.acc }}>{p.headline}</Txt> : null}
          {pins.length ? (
            <View style={{ marginBottom: -8 }}><Rows top={!!p.headline}>{pins.map(pin => {
              const best = pin.series.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
              const first = pin.series[0];
              return (
                <View key={pin.id} style={{ gap: 6, paddingVertical: 12 }}>
                  <Txt k="label">★ {exerciseName(pin)}</Txt>
                  <Row style={{ flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 22, rowGap: 8 }}>
                    <View><Txt k="h2" num>{fw(best.w)}<Txt k="mute"> × {best.r}</Txt></Txt><Txt k="small">Best set</Txt></View>
                    <View><Txt k="h2" num>{Math.round(e1rm(best.w, best.r))}</Txt><Txt k="small">Est. 1RM, {p.unit}</Txt></View>
                    {pin.series.length > 1 ? <Delta gain v={Math.round(e1rm(best.w, best.r) - e1rm(first.w, first.r))} label="since first" /> : null}
                  </Row>
                </View>
              );
            })}</Rows></View>
          ) : null}
        </Card>
      ) : null}
      {weighins?.length ? <WeighTrend rows={weighins} unit={p.unit} empty="" /> : null}
      {program ? (
        <Card>
          <Txt k="small">Current program</Txt>
          <Txt k="h3">{program.name}</Txt>
          {program.days.map((d, i) => (
            <View key={i} style={{ gap: 4, borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
              <Txt k="label">{d.name}</Txt>
              {d.exercises.map((x, j) => (
                <Row key={j} gap={12} style={{ justifyContent: 'space-between' }}>
                  <Txt style={{ flex: 1 }}>{exerciseName(x)}</Txt>
                  <Txt k="small" num style={{ flexShrink: 1, textAlign: 'right' }}>{schemeSummary(parseScheme(x.scheme))}</Txt>
                </Row>
              ))}
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}
