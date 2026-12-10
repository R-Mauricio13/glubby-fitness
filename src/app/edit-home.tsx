import { Pressable, View } from 'react-native';
import { IconDown, IconUp } from '@/components/icons';
import { Card, Screen, Toggle, Txt } from '@/components/ui';
import { HOME_CARD_INFO, useApp } from '@/lib/store';

/** Turn Home cards on or off and change their order. */
export default function EditHome() {
  const { home, setHome, theme: t } = useApp();
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= home.length) return;
    const next = [...home];
    [next[i], next[j]] = [next[j], next[i]];
    setHome(next);
  };
  return (
    <Screen>
      <Txt k="mute">Switch cards on or off and use the arrows to reorder. Home shows them top to bottom.</Txt>
      {home.map((c, i) => (
        <Card key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ gap: 2 }}>
            <Pressable onPress={() => move(i, -1)} accessibilityLabel={`Move ${HOME_CARD_INFO[c.id].name} up`} style={{ padding: 4, opacity: i ? 1 : 0.3 }}>
              <IconUp color={t.mute} size={20} />
            </Pressable>
            <Pressable onPress={() => move(i, 1)} accessibilityLabel={`Move ${HOME_CARD_INFO[c.id].name} down`} style={{ padding: 4, opacity: i < home.length - 1 ? 1 : 0.3 }}>
              <IconDown color={t.mute} size={20} />
            </Pressable>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt k="h3">{HOME_CARD_INFO[c.id].name}</Txt>
            <Txt k="dim">{HOME_CARD_INFO[c.id].desc}</Txt>
          </View>
          <Toggle value={c.on} onChange={v => setHome(home.map(x => (x.id === c.id ? { ...x, on: v } : x)))} />
        </Card>
      ))}
    </Screen>
  );
}
