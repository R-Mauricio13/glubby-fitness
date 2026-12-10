import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Comments } from '@/components/Comments';
import { PostCard } from '@/components/Post';
import { Screen, Txt } from '@/components/ui';
import { useMe, useSocial, type FeedPage } from '@/lib/social';

/** One posted workout: every set, kudos and comments. */
export default function PostScreen() {
  const { id, owner } = useLocalSearchParams<{ id: string; owner: string }>();
  const me = useMe();
  if (me === undefined) return <Screen>{null}</Screen>;
  return me ? <One key={`${owner}:${id}`} me={me} owner={owner} id={id} /> : <Redirect href="/account" />;
}

function One({ me, owner, id }: { me: string; owner: string; id: string }) {
  const { data, msg, refresh, update } = useSocial<FeedPage>(me, 'feed', { whose: 'post', person_id: owner, only_post: id });
  const [pulled, setPulled] = useState(0); // refreshes the comments too
  const p = data?.posts[0];
  return (
    <Screen onRefresh={async () => { setPulled(n => n + 1); await refresh(); }}>
      {msg ? <Txt k="mute">{msg}</Txt> : null}
      {p ? (
        <>
          <PostCard me={me} post={p} full link onChange={to => {
            if (!to) router.back();
            else update(d => ({ ...d, posts: d.posts.map(x => ({ ...x, ...to })) }));
          }} />
          {p.comments == null ? null : <Comments me={me} post={p} version={pulled} onChanged={refresh} />}
        </>
      ) : msg ? null : <Txt k="mute">{data ? 'This workout isn’t available any more.' : 'Loading…'}</Txt>}
    </Screen>
  );
}
