import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { WeighTrend } from '@/components/HomeCards';
import { LiftCard, LiftList } from '@/components/Lifts';
import { Overview } from '@/components/Overview';
import { Avatar, FeedStatus, PostList } from '@/components/Post';
import { ReportSheet } from '@/components/ReportSheet';
import { Btn, Card, ConfirmBtn, Row, Screen, Seg, Txt } from '@/components/ui';
import { liftKey, type Weighin } from '@/db/repo';
import { exerciseName, shareProfile, social, socialMessage, useMe, useSocial, type FeedPage, type FriendLift as Lift, type Profile, type PublicProfile } from '@/lib/social';
import { useApp } from '@/lib/store';
import { convert, liftIn, weighinsIn, type Unit } from '@/lib/units';
import { e1rm } from '@/lib/util';

/** Someone's profile: their name and counts, and what you may see of their workouts, lifts and weigh-ins. */
export default function PersonScreen() {
  // `lift` (and `machine`): opened from an exercise in a post
  const { id, handle, lift, machine } = useLocalSearchParams<{ id: string; handle?: string; lift?: string; machine?: string }>();
  const me = useMe();
  if (me === undefined) return <Screen>{null}</Screen>;
  return me ? <One key={id} me={me} id={id} handle={handle} lift={lift ? liftKey(lift, machine) : undefined} /> : <Redirect href="/account" />;
}

function One({ me, id, handle, lift: first }: { me: string; id: string; handle?: string; lift?: string }) {
  const who = useSocial<Profile | null>(me, 'person', { person_id: id });
  const feed = useSocial<FeedPage>(me, 'feed', { whose: 'person', person_id: id });
  const [tab, setTab] = useState<'posts' | 'lifts' | 'weight'>(first ? 'lifts' : 'posts');
  const [lift, setLift] = useState(first);
  const [pulled, setPulled] = useState(0); // refreshes the lifts and weigh-ins too
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const refresh = async () => { setPulled(n => n + 1); await Promise.all([who.refresh(), feed.refresh()]); };
  const act = async (fn: string) => {
    setBusy(true); setMsg('');
    try { await social(fn, { person_id: id }); } catch (e) { setMsg(socialMessage(e)); }
    await refresh();
    setBusy(false);
  };

  const p = who.data;
  // The username is the page's title, so the bar with the back arrow isn't empty.
  const title = <Stack.Screen options={{ title: p || handle ? `@${p?.handle ?? handle}` : '' }} />;
  if (!p) return <Screen onRefresh={refresh}>{title}<Txt k="mute">{who.msg || (p === null ? 'This person isn’t available.' : 'Loading…')}</Txt></Screen>;
  return (
    <Screen onRefresh={refresh}>
      {title}
      <Card>
        <Row gap={14}>
          <Avatar handle={p.handle} photo={p.avatar} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt num><Txt num style={{ fontWeight: '700' }}>{p.followers}</Txt> {p.followers === 1 ? 'follower' : 'followers'}   <Txt num style={{ fontWeight: '700' }}>{p.following}</Txt> following</Txt>
            {p.follows_me ? <Txt k="small">Follows you</Txt> : null}
          </View>
        </Row>
        {p.bio ? <Txt>{p.bio}</Txt> : null}
        {p.state === 'none' ? <Btn kind="primary" title={p.private ? 'Ask to follow' : 'Follow'} disabled={busy} onPress={() => act('follow')} />
          : p.state === 'requested' ? <Btn small title="Requested · tap to cancel" disabled={busy} onPress={() => act('unfollow')} />
          : p.state === 'following' ? <ConfirmBtn key="following" title="Following" confirm="Tap again to unfollow" small kind="plain" onPress={() => act('unfollow')} />
          : p.state === 'blocked' ? <Btn title="Unblock" disabled={busy} onPress={() => act('unblock')} /> : null}
        {p.state !== 'blocked' ? <Btn small title="Share profile" onPress={() => shareProfile(p.handle, p.state === 'me')} /> : null}
        {msg || who.msg ? <Txt k="mute">{msg || who.msg}</Txt> : null}
      </Card>
      {p.state !== 'blocked' ? <PersonOverview me={me} handle={p.handle} version={pulled} /> : null}

      {p.state === 'blocked' ? <Txt k="mute">You blocked this person. You don’t see each other’s workouts.</Txt>
        : !p.sees ? <Card><Txt k="h3">This account is private</Txt><Txt k="mute">Follow them to see their workouts.</Txt></Card>
        : (
          <>
            {p.state === 'me' ? (
              <Txt k="mute">{`Others also see your lifts here, the same charts as in Progress${p.weighins ? ', and followers see your weigh-ins' : ''}.`}</Txt>
            ) : (
              <Seg value={tab} onChange={setTab} options={[
                { v: 'posts', label: 'Workouts' }, { v: 'lifts', label: 'Lifts' }, ...(p.weighins ? [{ v: 'weight' as const, label: 'Body weight' }] : []),
              ]} />
            )}
            {tab === 'lifts' ? <FriendLifts me={me} id={id} unit={p.unit ?? 'lb'} sel={lift} onSel={setLift} version={pulled} />
              : tab === 'weight' && p.weighins ? <FriendWeight me={me} id={id} unit={p.unit ?? 'lb'} version={pulled} />
              : (
                <>
                  <FeedStatus feed={feed} />
                  {feed.data && !feed.data.posts.length ? <Txt k="mute">No shared workouts yet.</Txt> : null}
                  <PostList me={me} feed={feed} whose="person" personId={id} />
                </>
              )}
          </>
        )}
      {p.state !== 'me' && p.state !== 'blocked' ? (
        <>
          {p.avatar || p.bio ? <Btn small title="Report photo or bio" onPress={() => setReporting(true)} /> : null}
          <ConfirmBtn key="block" small title="Block" confirm="Tap again to block: you won’t see each other" onPress={() => act('block')} />
          <ReportSheet what={{ kind: 'profile', person_id: id }} open={reporting} onClose={() => setReporting(false)} onDone={refresh} />
        </>
      ) : null}
    </Screen>
  );
}

/** What they chose to show to anyone with their link (0008); nothing until the server has it. */
function PersonOverview({ me, handle, version }: { me: string; handle: string; version: number }) {
  const { data, refresh } = useSocial<PublicProfile | null>(me, 'public_profile', { who: handle }, version);
  return data ? <Overview p={data} me={me} onReported={refresh} /> : null;
}

/** `unit`: what the server's numbers are in, their owner's lifting unit. They show in yours. */
type Part = { me: string; id: string; unit: Unit; version: number };

/** From 0012 on each machine is its own lift, as in your own Progress. A server before it sends every machine together. */
function FriendLifts({ sel, onSel, ...part }: Part & { sel?: string; onSel: (id: string) => void }) {
  const { data, msg } = useSocial<Lift[]>(part.me, 'lifts', { person_id: part.id }, part.version);
  if (!data) return <Txt k="mute">{msg || 'Loading…'}</Txt>;
  const lifts = data.flatMap(e => (e.machines ?? [{ id: null, name: null, n: e.n }]).map(m => ({
    key: liftKey(e.id, m.id), exercise: exerciseName(e), machine: m.id ? m.name || 'Machine' : null, n: m.n,
    lift: e.id, machineId: m.id, perMachine: !!e.machines,
  })));
  const at = lifts.find(e => e.key === sel) ?? lifts[0];
  if (!at) return <Txt k="mute">No shared workouts yet.</Txt>;
  return (
    <>
      {msg ? <Txt k="mute">{msg}</Txt> : null}
      <FriendLift {...part} lift={at.lift} machine={at.perMachine ? at.machineId : undefined} name={at.machine ? `${at.exercise} · ${at.machine}` : at.exercise} />
      <LiftList lifts={lifts} sel={at.key} onSel={onSel} />
    </>
  );
}

/** `machine` undefined: every machine together (a server before 0012); null: workouts without one. */
function FriendLift({ me, id, unit, version, lift, machine, name }: Part & { lift: string; machine?: string | null; name: string }) {
  const { liftUnit } = useApp();
  const { data, msg } = useSocial<{ t: number; w: number; r: number }[]>(me, machine === undefined ? 'lift' : 'machine_lift',
    machine === undefined ? { person_id: id, lift_id: lift } : { person_id: id, lift_id: lift, machine }, version);
  if (!data) return <Card><Txt k="h2">{name}</Txt><Txt k="mute">{msg || 'Loading…'}</Txt></Card>;
  return <LiftCard name={name} unit={liftUnit} series={data.map(s => ({ ...s, w: liftIn(s.w, unit, liftUnit), e: e1rm(convert(s.w, unit, liftUnit), s.r) }))} />;
}

function FriendWeight({ me, id, unit, version }: Part) {
  const { bodyUnit } = useApp();
  const { data, msg } = useSocial<Omit<Weighin, 'unit'>[]>(me, 'weighins_of', { person_id: id }, version);
  return data ? <WeighTrend rows={weighinsIn(data, bodyUnit, unit)} unit={bodyUnit} empty="No weigh-ins yet." /> : <Txt k="mute">{msg || 'Loading…'}</Txt>;
}
