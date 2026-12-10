import { router } from 'expo-router';
import { useState } from 'react';
import { FeedStatus, PostList } from '@/components/Post';
import { Btn, Card, Row, Screen, Seg, Txt } from '@/components/ui';
import { listFinishedSessions } from '@/db/repo';
import { useMe, useSocial, type FeedPage } from '@/lib/social';
import { useData } from '@/lib/store';
import { useSyncStatus } from '@/lib/sync';
import { fmtDate } from '@/lib/util';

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
        <Btn small title={requests ? `People · ${requests} new` : 'People'} onPress={() => router.push('/people')} />
      </Row>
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

function History() {
  const sessions = useData(d => listFinishedSessions(d, 30));
  if (sessions && !sessions.length) return <Txt k="mute">Finish a workout and it shows up here.</Txt>;
  return (
    <>
      {sessions?.map(s => (
        <Card key={s.id}>
          <Txt k="h3">{s.name}{s.week ? ` · week ${s.week}` : ''}</Txt>
          <Txt k="small">{fmtDate(s.finished_at ?? s.started_at, { weekday: 'short', month: 'short', day: 'numeric' })}</Txt>
          {s.caption ? <Txt>{s.caption}</Txt> : null}
        </Card>
      ))}
    </>
  );
}
