import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { exercisesWithHistory } from '@/db/repo';
import { exerciseName, profileLink, shareProfile, social, socialMessage, useSocial, type PublicProfile, type PublicSwitches } from '@/lib/social';
import { useData } from '@/lib/store';
import { Btn, Card, Field, Row, Rows, Sheet, Toggle, Txt } from './ui';

const HEADLINE_MAX = 80, PINS_MAX = 3;

/** Profile → Public profile: what anyone with your link sees, and the link itself. Signed in only. */
export function PublicProfileCard({ me, handle }: { me: string; handle: string }) {
  const pub = useSocial<PublicProfile | null>(me, 'public_profile', { who: handle });
  const p = pub.data;
  return (
    <Card>
      <Txt k="h3">Public profile</Txt>
      <Txt k="mute">Anyone with your link sees your username, photo and bio, and what you switch on here. No account needed.</Txt>
      <Btn kind="primary" title="Share profile link" onPress={() => shareProfile(handle, true)} />
      <Txt k="small">{profileLink(handle)}</Txt>
      {p?.switches ? <Choices key={JSON.stringify([p.switches, p.headline, p.pins?.map(x => x.id)])} p={p} switches={p.switches} onSaved={pub.refresh} />
        : <Txt k="mute">{pub.msg || (p === null ? 'This isn’t switched on yet on the server.' : 'Loading…')}</Txt>}
    </Card>
  );
}

function Choices({ p, switches, onSaved }: { p: PublicProfile; switches: PublicSwitches; onSaved: () => Promise<void> }) {
  const [on, setOn] = useState(switches);
  const [headline, setHeadline] = useState(p.headline ?? '');
  const [pins, setPins] = useState(() => (p.pins ?? []).map(x => ({ id: x.id, name: exerciseName(x) })));
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const lifts = useData(d => (picking ? exercisesWithHistory(d) : Promise.resolve(null)), [picking]); // only when choosing: it reads every set
  const changed = JSON.stringify([on, headline.trim(), pins.map(x => x.id)]) !== JSON.stringify([switches, p.headline ?? '', (p.pins ?? []).map(x => x.id)]);

  const save = async () => {
    setBusy(true); setMsg('');
    try {
      await social('set_public_profile', { highlights: on.highlights, weighins: on.weighins, program: on.program, new_headline: headline.trim(), new_pins: pins.map(x => x.id) });
      await onSaved();
    } catch (e) { setMsg(`Not saved. ${socialMessage(e)}`); }
    setBusy(false);
  };
  const flip = (k: keyof PublicSwitches) => (v: boolean) => setOn(o => ({ ...o, [k]: v }));

  return (
    <>
      <Rows top>
        <Line title="Highlights" sub="A headline and up to 3 lifts you pin, with your best set and progress" value={on.highlights} onChange={flip('highlights')} />
        {on.highlights ? (
          <View style={{ gap: 8, paddingVertical: 12 }}>
            <Field value={headline} onChangeText={setHeadline} maxLength={HEADLINE_MAX} placeholder="Headline, e.g. First 2-plate squat in November" accessibilityLabel="Headline" />
            <Txt k="small" num>{`${headline.length} of ${HEADLINE_MAX}`}</Txt>
            {pins.map(x => (
              <Row key={x.id} style={{ justifyContent: 'space-between' }}>
                <Txt style={{ flex: 1 }}>★ {x.name}</Txt>
                <Btn small kind="ghost" title="Unpin" onPress={() => setPins(ps => ps.filter(y => y.id !== x.id))} />
              </Row>
            ))}
            {pins.length < PINS_MAX ? <Btn small title="+ Pin a lift" onPress={() => setPicking(true)} /> : null}
          </View>
        ) : null}
        <Line title="Body weight" sub="Your weigh-in chart, with numbers. Separate from sharing it with followers" value={on.weighins} onChange={flip('weighins')} />
        <Line title="Program" sub="Your active program’s days, exercises and sets × reps. No weights" value={on.program} onChange={flip('program')} />
      </Rows>
      {changed ? <Btn kind="primary" title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} /> : null}
      {msg ? <Txt>{msg}</Txt> : null}
      <Sheet open={picking} onClose={() => setPicking(false)} title="Pin a lift">
        <Txt k="mute">Lifts from workouts you shared to the feed show their sets.</Txt>
        <Rows>{(lifts ?? []).filter(e => !pins.some(x => x.id === e.id)).map(e => (
          <Pressable key={e.id} onPress={() => { setPins(ps => [...ps, { id: e.id, name: e.name }].slice(0, PINS_MAX)); setPicking(false); }} accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
            <Txt style={{ flex: 1 }}>{e.name}</Txt><Txt k="mute" num>{e.n}×</Txt>
          </Pressable>
        ))}</Rows>
        {lifts && !lifts.length ? <Txt k="mute">Finish a workout first.</Txt> : null}
      </Sheet>
    </>
  );
}

function Line({ title, sub, value, onChange }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 12 }}>
      <View style={{ flex: 1, gap: 2 }}><Txt>{title}</Txt><Txt k="small">{sub}</Txt></View>
      <Toggle value={value} onChange={onChange} />
    </Row>
  );
}
