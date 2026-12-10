import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { pickPhoto, saveProfile } from '@/lib/photos';
import { socialMessage, useSocial, type Profile } from '@/lib/social';
import { Avatar } from './Post';
import { Btn, Field, Row, Sheet, Txt } from './ui';

const BIO_MAX = 160;

/** Top of the Profile tab: photo, username, follower counts and bio. */
export function ProfileHead({ me, handle, manage }: { me: string; handle: string; manage: React.ReactNode }) {
  const { data: p, refresh } = useSocial<Profile>(me, 'person', { person_id: me });
  const [editing, setEditing] = useState(0); // counts openings, so the form starts fresh each time
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row gap={14}>
        <Pressable onPress={() => router.push({ pathname: '/person/[id]', params: { id: me, handle } })} accessibilityRole="button" accessibilityLabel="See your profile as others do">
          <Avatar handle={handle} photo={p?.avatar} size={72} />
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt k="h2" numberOfLines={1}>@{handle}</Txt>
          <Pressable onPress={() => router.push('/people')} accessibilityRole="button" style={{ flexDirection: 'row', gap: 16, minHeight: 32, alignItems: 'center' }}>
            <Count n={p?.followers} what={p?.followers === 1 ? 'follower' : 'followers'} />
            <Count n={p?.following} what="following" />
          </Pressable>
        </View>
      </Row>
      {p?.bio ? <Txt>{p.bio}</Txt> : null}
      <Row>
        <Btn small title="Edit profile" style={{ flex: 1 }} disabled={!p} onPress={() => { setEditing(n => n + 1); setOpen(true); }} />
        {manage}
      </Row>
      {p?.reviews ? <Btn small kind="primary" title={`${p.reviews} ${p.reviews === 1 ? 'report' : 'reports'} to review`} onPress={() => router.push('/review')} /> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Edit profile">
        {p ? <EditProfile key={editing} me={me} profile={p} onDone={async () => { await refresh(); setOpen(false); }} /> : null}
      </Sheet>
    </>
  );
}

function Count({ n, what }: { n: number | undefined; what: string }) {
  return <Txt k="mute" num><Txt num style={{ fontWeight: '700' }}>{n ?? '–'}</Txt> {what}</Txt>;
}

function EditProfile({ me, profile: p, onDone }: { me: string; profile: Profile; onDone: () => Promise<void> }) {
  const [bio, setBio] = useState(p.bio ?? '');
  const [photo, setPhoto] = useState<string | null | undefined>(undefined); // undefined = unchanged, null = removed
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const shown = photo === undefined ? p.avatar : photo && `data:image/jpeg;base64,${photo}`;

  const choose = async () => {
    setMsg('');
    try { const picked = await pickPhoto(); if (picked) setPhoto(picked); }
    catch (e) { console.log('Photo:', e); setMsg('That photo couldn’t be opened. Try another one.'); }
  };
  const save = async () => {
    setBusy(true); setMsg('');
    try { await saveProfile(me, bio.trim().replace(/\n{3,}/g, '\n\n'), photo, p.avatar ?? null); await onDone(); }
    catch (e) { setMsg(`Not saved. ${socialMessage(e)}`); }
    setBusy(false);
  };

  return (
    <>
      <Row gap={14}>
        <Avatar handle={p.handle} photo={shown} size={72} />
        <View style={{ flex: 1, gap: 8 }}>
          <Btn small title={shown ? 'Change photo' : 'Add a photo'} disabled={busy} onPress={choose} />
          {shown ? <Btn small title="Remove photo" disabled={busy} onPress={() => setPhoto(p.avatar ? null : undefined)} /> : null}
        </View>
      </Row>
      <Field value={bio} onChangeText={setBio} multiline maxLength={BIO_MAX} placeholder="A little about you (optional)" accessibilityLabel="Bio"
        style={{ minHeight: 96, paddingVertical: 12, textAlignVertical: 'top' }} />
      <Txt k="small" num>{`${bio.length} of ${BIO_MAX}. Your photo and bio are visible to anyone signed in, also when your account is private.`}</Txt>
      <Btn kind="primary" title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} />
      {msg ? <Txt>{msg}</Txt> : null}
    </>
  );
}
