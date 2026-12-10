import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Avatar, FeedStatus, PostList } from '@/components/Post';
import { Btn, Card, ConfirmBtn, Row, Screen, Txt } from '@/components/ui';
import { social, socialMessage, useMe, useSocial, type FeedPage, type Profile } from '@/lib/social';

/** Someone's profile: their name, counts and the workouts you may see. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  if (me === undefined) return <Screen>{null}</Screen>;
  return me ? <One key={id} me={me} id={id} /> : <Redirect href="/account" />;
}

function One({ me, id }: { me: string; id: string }) {
  const who = useSocial<Profile | null>(me, 'person', { person_id: id });
  const feed = useSocial<FeedPage>(me, 'feed', { whose: 'person', person_id: id });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const refresh = async () => { await Promise.all([who.refresh(), feed.refresh()]); };
  const act = async (fn: string) => {
    setBusy(true); setMsg('');
    try { await social(fn, { person_id: id }); } catch (e) { setMsg(socialMessage(e)); }
    await refresh();
    setBusy(false);
  };

  const p = who.data;
  if (!p) return <Screen onRefresh={refresh}><Txt k="mute">{who.msg || (p === null ? 'This person isn’t available.' : 'Loading…')}</Txt></Screen>;
  return (
    <Screen onRefresh={refresh}>
      <Card>
        <Row gap={14}>
          <Avatar handle={p.handle} photo={p.avatar} size={64} />
          <View style={{ flex: 1 }}>
            <Txt k="h2" numberOfLines={1}>@{p.handle}</Txt>
            <Txt k="mute" num>{p.followers} {p.followers === 1 ? 'follower' : 'followers'} · {p.following} following</Txt>
            {p.follows_me ? <Txt k="small">Follows you</Txt> : null}
          </View>
        </Row>
        {p.bio ? <Txt>{p.bio}</Txt> : null}
        {p.state === 'none' ? <Btn kind="primary" title={p.private ? 'Ask to follow' : 'Follow'} disabled={busy} onPress={() => act('follow')} />
          : p.state === 'requested' ? <Btn title="Requested · tap to cancel" disabled={busy} onPress={() => act('unfollow')} />
          : p.state === 'following' ? <ConfirmBtn key="following" title="Following" confirm="Tap again to unfollow" kind="plain" onPress={() => act('unfollow')} />
          : p.state === 'blocked' ? <Btn title="Unblock" disabled={busy} onPress={() => act('unblock')} /> : null}
        {msg || who.msg ? <Txt k="mute">{msg || who.msg}</Txt> : null}
      </Card>

      {p.state === 'blocked' ? <Txt k="mute">You blocked this person. You don’t see each other’s workouts.</Txt>
        : !p.sees ? <Card><Txt k="h3">This account is private</Txt><Txt k="mute">Follow them to see their workouts.</Txt></Card>
        : (
          <>
            <FeedStatus feed={feed} />
            {feed.data && !feed.data.posts.length ? <Txt k="mute">No shared workouts yet.</Txt> : null}
            <PostList me={me} feed={feed} whose="person" personId={id} />
          </>
        )}
      {p.state !== 'me' && p.state !== 'blocked' ? (
        <ConfirmBtn key="block" small title="Block" confirm="Tap again to block: you won’t see each other" onPress={() => act('block')} />
      ) : null}
    </Screen>
  );
}
