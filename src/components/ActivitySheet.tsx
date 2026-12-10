import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSocial, type Person } from '@/lib/social';
import { useTheme } from '@/lib/store';
import { ago } from '@/lib/util';
import { Avatar, openPerson, openPost } from './Post';
import { Rows, Sheet, Txt } from './ui';

type Item = {
  kind: 'kudos' | 'comment' | 'reply' | 'follow' | 'request'; at: number; who: Person; new: boolean;
  post_owner: string | null; post_id: string | null; post_name: string | null; body: string | null;
};
const says = (a: Item) => ({
  kudos: `gave kudos on ${a.post_name}`, comment: `commented on ${a.post_name}`, reply: `also commented on ${a.post_name}`,
  follow: 'started following you', request: 'wants to follow you',
})[a.kind];

/** What others did: comments, kudos and followers. Tapping one opens it. */
export function ActivitySheet({ me, open, onClose }: { me: string; open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="Activity"><List me={me} onClose={onClose} /></Sheet>;
}

function List({ me, onClose }: { me: string; onClose: () => void }) {
  const t = useTheme();
  const { data, msg } = useSocial<Item[]>(me, 'activity');
  const [now] = useState(() => Date.now());
  if (!data) return <Txt k="mute">{msg || 'Loading…'}</Txt>;
  if (!data.length) return <Txt k="mute">Comments, kudos and new followers show up here.</Txt>;
  const go = (a: Item) => {
    onClose();
    if (a.post_owner && a.post_id) openPost({ user_id: a.post_owner, id: a.post_id });
    else if (a.kind === 'request') router.push('/people');
    else openPerson(a.who.id, a.who.handle);
  };
  return (
    <>
      {msg ? <Txt k="mute">{msg}</Txt> : null}
      <Rows>{data.map((a, i) => (
        <Pressable key={i} onPress={() => go(a)} accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
          <Avatar handle={a.who.handle} photo={a.who.avatar} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ fontSize: 15 }}><Txt style={{ fontSize: 15, fontWeight: '600' }}>@{a.who.handle}</Txt> {says(a)}</Txt>
            {a.body ? <Txt k="mute" numberOfLines={2}>{a.body}</Txt> : null}
            <Txt k="small">{ago(a.at, now)}</Txt>
          </View>
          {a.new ? <View accessibilityLabel="New" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.acc }} /> : null}
        </Pressable>
      ))}</Rows>
    </>
  );
}
