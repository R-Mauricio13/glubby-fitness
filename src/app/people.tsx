import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { PersonRow } from '@/components/Post';
import { Btn, Card, Field, Row, Screen, Toggle, Txt } from '@/components/ui';
import { social, socialMessage, useMe, useSocial, type People as Lists, type Person, type Profile } from '@/lib/social';

/** Find people, answer follow requests, and see who you follow, who follows you and who you blocked. Signed out: only the search. */
export default function People() {
  const me = useMe();
  if (me === undefined) return <Screen>{null}</Screen>;
  return me ? <Mine me={me} /> : <Guest />;
}

/** Without an account: search, and a result opens what that person shows to anyone. */
function Guest() {
  const [q, setQ] = useState('');
  const search = clean(q);
  return (
    <Screen>
      <Field value={q} onChangeText={setQ} placeholder="Search by username" accessibilityLabel="Search by username" autoCapitalize="none" autoCorrect={false} autoFocus />
      {search ? <Found key={search} q={search} guest /> : (
        <Card>
          <Txt k="h3">Find people</Txt>
          <Txt k="mute">Search for someone’s username to see their profile. To follow them and see their workouts, sign in.</Txt>
          <Btn title="Sign in or create an account" onPress={() => router.push('/account')} />
        </Card>
      )}
    </Screen>
  );
}

const clean = (q: string) => q.trim().replace(/^@/, '').toLowerCase();

function Mine({ me }: { me: string }) {
  const { data, msg, refresh, update } = useSocial<Lists>(me, 'my_people');
  const mine = useSocial<Profile>(me, 'person', { person_id: me });
  const [q, setQ] = useState('');
  const [problem, setProblem] = useState('');
  const act = async (fn: string, args: Record<string, unknown>) => {
    setProblem('');
    try { await social(fn, args); } catch (e) { setProblem(socialMessage(e)); }
    await refresh();
  };
  const search = clean(q);

  return (
    <Screen onRefresh={refresh}>
      <Field value={q} onChangeText={setQ} placeholder="Search by username" accessibilityLabel="Search by username" autoCapitalize="none" autoCorrect={false} />
      {msg || problem ? <Txt k="mute">{problem || msg}</Txt> : null}
      {search ? <Found key={search} q={search} /> : data ? (
        <>
          {data.requests.length ? (
            <Card>
              <Txt k="h3">Want to follow you</Txt>
              {data.requests.map(p => (
                <PersonRow key={p.id} person={p}>
                  <Btn small kind="primary" title="Accept" onPress={() => act('accept_follower', { person_id: p.id })} />
                  <Btn small title="Decline" onPress={() => act('remove_follower', { person_id: p.id })} />
                </PersonRow>
              ))}
            </Card>
          ) : null}
          <List title="Following" people={data.following} empty="You don’t follow anyone yet. Search for a username above." />
          <List title="Followers" people={data.followers} empty={`Nobody yet. Friends can find you as @${data.me.handle}.`}
            action={p => <Btn small title="Remove" onPress={() => act('remove_follower', { person_id: p.id })} />} />
          {data.blocked.length ? (
            <List title="Blocked" people={data.blocked} empty="" action={p => <Btn small title="Unblock" onPress={() => act('unblock', { person_id: p.id })} />} />
          ) : null}
          <Card style={{ gap: 16 }}>
            <Row gap={16} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt k="h3">Private account</Txt>
                <Txt k="small">{data.me.private ? 'You approve each new follower. Only followers see your workouts and lifts.' : 'Anyone signed in can see your workouts and lifts, except workouts you didn’t share.'}</Txt>
              </View>
              <Toggle value={data.me.private} onChange={v => { update(d => ({ ...d, me: { ...d.me, private: v } })); void act('set_private', { is_private: v }); }} />
            </Row>
            {data.me.private && data.requests.length ? <Txt k="small">Turning this off accepts everyone who’s waiting.</Txt> : null}
            {mine.data?.weighins != null ? (
              <Row gap={16} style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt k="h3">Share weigh-ins</Txt>
                  <Txt k="small">{mine.data.weighins ? 'Your followers see your weight and its chart on your profile.' : 'Only you see your weigh-ins.'}</Txt>
                </View>
                <Toggle value={mine.data.weighins} onChange={v => {
                  mine.update(d => ({ ...d, weighins: v }));
                  void act('set_share_weighins', { is_shared: v }).then(mine.refresh);
                }} />
              </Row>
            ) : null}
          </Card>
        </>
      ) : msg ? null : <Txt k="mute">Loading…</Txt>}
    </Screen>
  );
}

function List({ title, people, empty, action }: { title: string; people: Person[]; empty: string; action?: (p: Person) => React.ReactNode }) {
  return (
    <Card>
      <Txt k="h3">{title}{people.length ? ` · ${people.length}` : ''}</Txt>
      {people.length ? people.map(p => <PersonRow key={p.id} person={p}>{action?.(p)}</PersonRow>) : <Txt k="mute">{empty}</Txt>}
    </Card>
  );
}

function Found({ q, guest }: { q: string; guest?: boolean }) {
  const [found, setFound] = useState<Person[] | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let on = true;
    // Wait for a pause in typing.
    const t = setTimeout(() => { social<Person[]>('find_people', { q }).then(r => on && setFound(r), e => on && setMsg(
      // Before 0009 is run on the server, search needs an account.
      guest && (e as { code?: string })?.code === '42501' ? 'Sign in to search for people.' : socialMessage(e))); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [q, guest]);
  if (!found) return <Txt k="mute">{msg || 'Searching…'}</Txt>;
  return (
    <Card>
      {found.length ? found.map(p => <PersonRow key={p.id} person={p}
        onPress={guest ? () => router.push({ pathname: '/u/[handle]', params: { handle: p.handle } }) : undefined} />) : <Txt k="mute">{`No username starts with “${q}”.`}</Txt>}
    </Card>
  );
}
