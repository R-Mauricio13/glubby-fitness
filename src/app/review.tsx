import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { PhotoImage } from '@/components/PostPhoto';
import { Btn, Card, ConfirmBtn, Row, Screen, Txt } from '@/components/ui';
import { photoUrl, removeFile } from '@/lib/photos';
import { social, socialMessage, useMe, useSocial } from '@/lib/social';
import { ago } from '@/lib/util';

type Item = {
  kind: 'comment' | 'post' | 'profile' | 'program'; person_id: string; handle: string; post_id: string | null; comment_id: string | null;
  n: number; reasons: string[]; at: number;
  shown: { body?: string; post?: string; name?: string; caption?: string | null; avatar?: string | null; bio?: string | null; photo?: string | null; words?: string[] };
};
const WHAT = { comment: 'Comment', post: 'Post', profile: 'Photo and bio', program: 'Program' };

/** For the admin: what people reported, to remove or keep. */
export default function Review() {
  const me = useMe();
  if (me === undefined) return <Screen>{null}</Screen>;
  return me ? <List me={me} /> : <Redirect href="/account" />;
}

function List({ me }: { me: string }) {
  const { data, msg, refresh } = useSocial<Item[]>(me, 'review_list');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [now] = useState(() => Date.now());
  const decide = async (x: Item, remove: boolean) => {
    if (busy) return;
    setBusy(true); setProblem('');
    try {
      const file = await social<string | null>('review', { kind: x.kind, person_id: x.person_id, post_id: x.post_id, comment_id: x.comment_id, remove });
      if (file) await removeFile(x.kind === 'post' ? 'post-photos' : 'avatars', file);
    } catch (e) { setProblem(socialMessage(e)); }
    await refresh();
    setBusy(false);
  };
  return (
    <Screen onRefresh={refresh}>
      {msg || problem ? <Txt k="mute">{problem || msg}</Txt> : null}
      {data && !data.length ? <Txt k="mute">Nothing to review.</Txt> : null}
      {data?.map(x => (
        <Card key={`${x.kind}:${x.person_id}:${x.post_id}:${x.comment_id}`}>
          <View style={{ gap: 2 }}>
            <Txt k="h3">{WHAT[x.kind]} by @{x.handle}</Txt>
            <Txt k="small">{x.reasons.join(', ')} · {x.n} {x.n === 1 ? 'report' : 'reports'} · {ago(x.at, now)}</Txt>
          </View>
          {x.shown.avatar ? <Image source={{ uri: photoUrl(x.shown.avatar) }} style={{ width: 120, height: 120, borderRadius: 12 }} /> : null}
          {x.shown.photo ? <View style={{ width: 160 }}><PhotoImage photo={{ path: x.shown.photo, w: 4, h: 5 }} label="The photo on this post" /></View> : null}
          {[x.shown.body, x.shown.name, x.shown.caption, x.shown.bio].map((s, i) => (s ? <Txt key={i}>{s}</Txt> : null))}
          {x.shown.words?.length ? <Txt k="mute">{x.shown.words.join(' · ')}</Txt> : null}
          {x.kind === 'program' ? <Txt k="small">Removing takes it off their profile. It stays on their phone.</Txt> : null}
          {x.shown.post ? <Txt k="small">On the workout {x.shown.post}</Txt> : null}
          <Row>
            <View style={{ flex: 1 }}><Btn small title="Keep it" disabled={busy} onPress={() => decide(x, false)} /></View>
            <View style={{ flex: 1 }}><ConfirmBtn small title="Remove" confirm="Tap again to remove" onPress={() => decide(x, true)} /></View>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
