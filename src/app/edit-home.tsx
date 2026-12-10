import { View } from 'react-native';
import { DragList } from '@/components/DragList';
import { Card, Screen, Toggle, Txt } from '@/components/ui';
import { HOME_CARD_INFO, useApp, type HomeCardId } from '@/lib/store';

/** Turn Home cards on or off and drag them into order. */
export default function EditHome() {
  const { home, setHome } = useApp();
  const info = (id: string) => HOME_CARD_INFO[id as HomeCardId];
  return (
    <Screen>
      <Txt k="mute">Switch cards on or off, and drag the handle to reorder them. Home shows them top to bottom.</Txt>
      <DragList
        ids={home.map(c => c.id)} nameOf={id => info(id).name}
        onReorder={ids => setHome(ids.flatMap(id => home.find(c => c.id === id) ?? []))}
        render={(id, handle) => (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6 }}>
            {handle}
            <View style={{ flex: 1, gap: 2 }}>
              <Txt k="h3">{info(id).name}</Txt>
              <Txt k="dim">{info(id).desc}</Txt>
            </View>
            <Toggle value={!!home.find(c => c.id === id)?.on} onChange={v => setHome(home.map(x => (x.id === id ? { ...x, on: v } : x)))} />
          </Card>
        )}
      />
    </Screen>
  );
}
