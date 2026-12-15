import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Overview } from '@/components/Overview';
import { Avatar } from '@/components/Post';
import { Btn, Card, Row, Screen, Txt } from '@/components/ui';
import { useMe, useSocial, type PublicProfile } from '@/lib/social';

/**
 * Where a profile link opens (glubby://u/<username>). Signed in: their profile. Signed out: what they show to anyone,
 * and a way to sign in, which comes back here and goes on to the profile.
 */
export default function ProfileLink() {
  const { handle = '' } = useLocalSearchParams<{ handle: string }>();
  const me = useMe();
  const pub = useSocial<PublicProfile | null>(me ?? 'anon', 'public_profile', { who: handle.toLowerCase() });
  const p = pub.data;
  const title = <Stack.Screen options={{ title: `@${p?.handle ?? handle.toLowerCase()}` }} />;
  if (me && p) return <Redirect href={{ pathname: '/person/[id]', params: { id: p.id, handle: p.handle } }} />;
  if (me === undefined || p === undefined) return <Screen>{title}<Txt k="mute">{pub.msg || 'Loading…'}</Txt></Screen>;
  if (p === null) return <Screen>{title}<Txt k="mute">{`Nobody goes by @${handle} on Glubby Fitness.`}</Txt></Screen>;
  return (
    <Screen onRefresh={pub.refresh}>
      {title}
      <Card>
        <Row gap={14}>
          <Avatar handle={p.handle} photo={p.avatar} size={64} />
          <View style={{ flex: 1 }}><Txt k="h2" numberOfLines={1}>@{p.handle}</Txt></View>
        </Row>
        {p.bio ? <Txt>{p.bio}</Txt> : null}
        <Btn kind="primary" title={`Sign in to follow @${p.handle}`} onPress={() => router.push('/account')} />
      </Card>
      <Overview p={p} />
    </Screen>
  );
}
