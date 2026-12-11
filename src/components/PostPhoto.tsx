import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { forgetLink, photoLink, pickPostPhoto, type PostPhoto, type WaitingPhoto } from '@/lib/postPhotos';
import { useApp } from '@/lib/store';
import { Btn, Row, Txt } from './ui';

type Photo = PostPhoto | WaitingPhoto;

/** A post's photo. In lists very tall ones are cut to 4:5 and very wide ones to 2:1; `full` shows all of it. */
export function PhotoImage({ photo, label, full }: { photo: Photo; label: string; full?: boolean }) {
  const { theme: t } = useApp();
  const path = 'path' in photo ? photo.path : null, shape = photo.w / photo.h;
  const [link, setLink] = useState<{ path: string; url: string | null } | null>(null); // url null: it can't be loaded
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!path) return;
    let gone = false;
    photoLink(path).then(url => { if (!gone) setLink({ path, url }); }, e => { console.log('Photo:', e); if (!gone) setLink({ path, url: null }); });
    return () => { gone = true; };
  }, [path, tries]);
  const got = link?.path === path ? link : null;
  const uri = 'data' in photo ? `data:image/jpeg;base64,${photo.data}` : got?.url;
  return (
    <View style={{ width: '100%', aspectRatio: full ? shape : Math.min(2, Math.max(0.8, shape)), borderRadius: 12, overflow: 'hidden', backgroundColor: t.s2 }}>
      {uri ? (
        <Image source={{ uri }} accessible accessibilityLabel={label} accessibilityIgnoresInvertColors resizeMode="cover" style={StyleSheet.absoluteFill}
          onError={e => {
            console.log('Photo:', e.nativeEvent);
            if (path) { forgetLink(path); setLink({ path, url: null }); }
          }} />
      ) : got ? (
        <Pressable onPress={() => { setLink(null); setTries(n => n + 1); }} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
          <Txt k="small" style={{ textAlign: 'center' }}>The photo didn’t load. Tap to try again.</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Take, choose, replace or remove a workout's photo. */
export function PhotoField({ sessionId, photo, onPicked, onRemove }: {
  sessionId: string; photo: Photo | null; onPicked: () => void; /** Throw to say it didn't work. */ onRemove: () => Promise<unknown>;
}) {
  const { db } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<unknown>, failed: string) => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { console.log('Photo:', e); setMsg(failed); }
    setBusy(false);
  };
  const pick = (from: 'camera' | 'library') => run(async () => {
    const got = await pickPostPhoto(db, sessionId, from);
    if (got === 'denied') setMsg('The camera is switched off for this app. Turn it on in your phone’s settings, or choose a photo instead.');
    else if (got) onPicked();
  }, 'That photo couldn’t be opened. Try another one.');

  const take = <Btn small title={photo ? 'Take a new one' : 'Take a photo'} disabled={busy} onPress={() => pick('camera')} style={photo ? undefined : { flex: 1 }} />;
  const choose = <Btn small title={photo ? 'Choose another' : 'Choose a photo'} disabled={busy} onPress={() => pick('library')} style={photo ? undefined : { flex: 1 }} />;
  return (
    <View style={{ gap: 8 }}>
      {photo ? (
        <Row gap={14} style={{ alignItems: 'flex-start' }}>
          <View style={{ width: 120 }}><PhotoImage photo={photo} label="Photo for this workout" /></View>
          <View style={{ flex: 1, gap: 8 }}>
            {take}{choose}
            <Btn small title="Remove photo" disabled={busy} onPress={() => run(onRemove, 'Not removed. Try again with a connection.')} />
          </View>
        </Row>
      ) : <Row>{take}{choose}</Row>}
      {msg ? <Txt k="mute">{msg}</Txt> : null}
    </View>
  );
}
