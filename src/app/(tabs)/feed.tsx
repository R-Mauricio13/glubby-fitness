import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ActivitySheet } from '@/components/ActivitySheet';
import { IconBell } from '@/components/icons';
import { Avatar, FeedStatus, openPerson, PostList } from '@/components/Post';
import { Btn, Card, Row, Screen, Seg, Txt } from '@/components/ui';
import { listFinishedSessions } from '@/db/repo';
import { useMe, useSocial, type FeedPage, type People } from '@/lib/social';
import { sawActivity, useNewActivity } from '@/lib/activity';
import { useData, useTheme } from '@/lib/store';
import { useSyncStatus } from '@/lib/sync';
import { fmtDate, fmtTime } from '@/lib/util';
import { wheelSideways } from '@/lib/sideWheel';

/** Workouts from you and the people you follow, or your own history. Without an account only the history. */
export default function Feed() {
  const me = useMe();
  if (me === undefined) return <Screen><Txt k="h1">Feed</Txt></Screen>;
  return me ? <Following key={me} me={me} /> : (
    <Screen>
      <Txt k="h1">Feed</Txt>
      <Card>
        <Txt k="h3">Train with friends</Txt>
        <Txt k="mute">Sign in to follow people, see their workouts and post your own.</Txt>
        <Btn kind="primary" title="Sign in or create an account" onPress={() => router.push('/account')} />
        <Btn title="Find people" onPress={() => router.push('/people')} />
      </Card>
      <Txt k="h3" style={{ marginTop: 8 }}>Your workouts</Txt>
      <History />
    </Screen>
  );
}

function Following({ me }: { me: string }) {
  const [tab, setTab] = useState<'feed' | 'mine'>('feed');
  const sync = useSyncStatus(); // a workout you just finished shows up once it's synced
  const feed = useSocial<FeedPage>(me, 'feed', { whose: 'all' }, sync.at);
  const requests = feed.data?.requests ?? 0;
  return (
    <Screen onRefresh={tab === 'feed' ? feed.refresh : undefined}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt k="h1">Feed</Txt>
        <Row>
          <Bell me={me} />
          <Btn small title={requests ? `${requests} follow ${requests === 1 ? 'request' : 'requests'}` : 'Find people'} onPress={() => router.push('/people')} />
        </Row>
      </Row>
      <Friends me={me} />
      <Seg value={tab} onChange={setTab} options={[{ v: 'feed', label: 'Following' }, { v: 'mine', label: 'Your history' }]} />
      {tab === 'mine' ? <History /> : (
        <>
          <FeedStatus feed={feed} />
          {feed.data && !feed.data.posts.length ? (
            <Card>
              <Txt k="h3">Nothing here yet</Txt>
              <Txt k="mute">Finish a workout with Share to feed on, or find friends by their username.</Txt>
              <Btn kind="primary" title="Find people" onPress={() => router.push('/people')} />
            </Card>
          ) : null}
          <PostList me={me} feed={feed} whose="all" />
        </>
      )}
    </Screen>
  );
}

/** New comments, kudos and followers: how many, and the list. */
function Bell({ me }: { me: string }) {
  const t = useTheme();
  const news = useNewActivity();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => { setOpen(true); void sawActivity(); }} accessibilityRole="button" accessibilityLabel={news ? `Activity, ${news} new` : 'Activity'}
        style={({ pressed }) => ({ flexDirection: 'row', gap: 4, minWidth: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        <IconBell color={news ? t.acc : t.mute} />
        {news ? <Text style={{ color: t.acc, fontSize: 14, fontWeight: '700' }}>{news}</Text> : null}
      </Pressable>
      <ActivitySheet me={me} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Everyone you follow, one tap from their profile. */
function Friends({ me }: { me: string }) {
  const { data } = useSocial<People>(me, 'my_people');
  const friends = data?.following.filter(p => p.state === 'following');
  if (!friends?.length) return null;
  return (
    <ScrollView ref={wheelSideways} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
      {friends.map(p => (
        <Pressable key={p.id} onPress={() => openPerson(p.id, p.handle)} accessibilityRole="button" accessibilityLabel={`@${p.handle}’s profile`}
          style={({ pressed }) => ({ width: 68, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
          <Avatar handle={p.handle} photo={p.avatar} size={56} />
          <Txt k="small" numberOfLines={1}>{p.handle}</Txt>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Your finished workouts, newest first. Tap one for every set, to delete it or to put it (back) on the feed. */
function History() {
  const t = useTheme();
  const me = useMe();
  const sessions = useData(d => listFinishedSessions(d, 30));
  if (sessions && !sessions.length) return <Txt k="mute">Finish a workout and it shows up here.</Txt>;
  return (
    <>
      {sessions?.map(s => (
        <Card key={s.id} onPress={() => router.push({ pathname: '/session/[id]', params: { id: s.id } })}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt k="h3">{s.name}{s.week ? ` · week ${s.week}` : ''}</Txt>
              <Txt k="small">
                {fmtDate(s.finished_at ?? s.started_at, { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTime(s.finished_at ?? s.started_at)}
                {me && !s.share && (s.finished_at ?? 0) > s.started_at ? ' · not on the feed' : ''}
              </Txt>
            </View>
            <Text style={{ color: t.mute, fontSize: 18 }}>›</Text>
          </Row>
          {s.caption ? <Txt>{s.caption}</Txt> : null}
        </Card>
      ))}
    </>
  );
}
