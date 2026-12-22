import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { exercisesWithHistory, listPrograms } from '@/db/repo';
import { exerciseName, profileLink, shareProfile, social, socialMessage, useSocial, type PublicProfile, type PublicSwitches } from '@/lib/social';
import { useData, useTheme } from '@/lib/store';
import { Btn, Card, Field, Row, Rows, Seg, Sheet, Toggle, Txt } from './ui';

const HEADLINE_MAX = 80, PINS_MAX = 3, PROGRAMS_MAX = 20;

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
      {p?.switches ? <Choices key={JSON.stringify([p.switches, p.headline, p.pins?.map(x => x.id), p.shared, p.details, p.programs_for])} p={p} switches={p.switches} onSaved={pub.refresh} />
        : <Txt k="mute">{pub.msg || (p === null ? 'This isn’t switched on yet on the server.' : 'Loading…')}</Txt>}
    </Card>
  );
}

function Choices({ p, switches, onSaved }: { p: PublicProfile; switches: PublicSwitches; onSaved: () => Promise<void> }) {
  const t = useTheme();
  const [on, setOn] = useState(switches);
  const [headline, setHeadline] = useState(p.headline ?? '');
  const [pins, setPins] = useState(() => (p.pins ?? []).map(x => ({ id: x.id, name: exerciseName(x) })));
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const lifts = useData(d => (picking ? exercisesWithHistory(d) : Promise.resolve(null)), [picking]); // only when choosing: it reads every set
  // Before server migration 0010 there's no choosing: the switch shows the active program.
  const choosing = !!p.shared, removed = p.removed ?? [];
  const [who, setWho] = useState(p.programs_for); // undefined before server migration 0011: anyone
  const programs = useData(listPrograms);
  const [ticked, setTicked] = useState(p.shared ?? []);
  const shown = ticked.filter(id => programs?.some(x => x.id === id)); // without the ones deleted since
  const agreed = !choosing || p.details || !on.program; // to show cues and swap lists as well
  const changed = JSON.stringify([on, headline.trim(), pins.map(x => x.id), ticked, who]) !== JSON.stringify([switches, p.headline ?? '', (p.pins ?? []).map(x => x.id), p.shared ?? [], p.programs_for]);

  const save = async () => {
    setBusy(true); setMsg('');
    try {
      await social('set_public_profile', { highlights: on.highlights, weighins: on.weighins, program: on.program, new_headline: headline.trim(), new_pins: pins.map(x => x.id), ...(choosing ? { new_programs: shown } : {}), ...(who ? { programs_to: who } : {}) });
      await onSaved();
    } catch (e) { setMsg(`Not saved. ${socialMessage(e)}`); }
    setBusy(false);
  };
  const flip = (k: keyof PublicSwitches) => (v: boolean) => setOn(o => ({ ...o, [k]: v }));
  const flipPrograms = (v: boolean) => {
    flip('program')(v);
    const active = programs?.find(x => x.active);
    if (v && choosing && !shown.length && active && !removed.includes(active.id)) setTicked([active.id]); // a sensible start
  };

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
        {choosing ? <Line title="Programs" sub={`The ones you tick, for ${who ? 'others' : 'anyone'} to see and copy: days, exercises, sets, schedule, cues and swap lists. No weights or notes`} value={on.program} onChange={flipPrograms} />
          : <Line title="Program" sub="Your active program’s days, exercises and sets × reps. No weights" value={on.program} onChange={flip('program')} />}
        {choosing && on.program ? (
          <View style={{ paddingTop: who ? 12 : 4, paddingBottom: 4 }}>
            {who ? (
              <View style={{ gap: 6, paddingBottom: 6 }}>
                <Txt k="label">Who can see and copy them</Txt>
                <Seg value={who} onChange={setWho} options={[{ v: 'followers', label: 'Followers' }, { v: 'anyone', label: 'Anyone' }]} />
                <Txt k="small">{who === 'followers' ? 'People who follow you, on your profile in the app.' : 'Everyone with your link, no account needed.'}</Txt>
              </View>
            ) : null}
            {programs?.map(x => {
              const off = removed.includes(x.id), tick = !off && ticked.includes(x.id);
              return (
                <Pressable key={x.id} disabled={off} onPress={() => setTicked(ids => (tick ? ids.filter(y => y !== x.id) : [...ids, x.id].slice(-PROGRAMS_MAX)))}
                  accessibilityRole="checkbox" accessibilityLabel={x.name} aria-checked={tick} aria-disabled={off}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, opacity: off ? 0.5 : pressed ? 0.6 : 1 })}>
                  <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: tick ? t.acc : t.mute, backgroundColor: tick ? t.acc : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    {tick ? <Txt style={{ color: t.on, fontSize: 14, lineHeight: 18, fontWeight: '700' }}>✓</Txt> : null}
                  </View>
                  <Txt style={{ flex: 1 }}>{x.name}</Txt>
                  <Txt k="small">{off ? 'Removed after a report' : x.active ? 'Active' : ''}</Txt>
                </Pressable>
              );
            })}
            {programs && !programs.length ? <Txt k="mute">No programs yet. Create one in Train.</Txt> : null}
          </View>
        ) : null}
      </Rows>
      {!agreed && !changed ? <Txt k="mute">Your program shows without its cues and swap lists. Save to let people copy those too.</Txt> : null}
      {changed || !agreed ? <Btn kind="primary" title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} /> : null}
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
