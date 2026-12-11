import { useEffect, useState } from 'react';
import { Image, Platform, View, type ImageSourcePropType } from 'react-native';
import { useSession } from '@/lib/auth';
import { pickPostPhoto, postFiles, postPhotoAddress, type PostPhoto, type WaitingPhoto } from '@/lib/postPhotos';
import { useApp } from '@/lib/store';
import { Btn, Row, Txt } from './ui';

type Photo = PostPhoto | WaitingPhoto;

/** The server checks who's asking, so the login goes along. Browsers can't do that for a picture: fetch it first. */
function useSource(photo: Photo): ImageSourcePropType | null {
  const token = useSession()?.access_token;
  const path = 'path' in photo ? photo.path : null;
  const [blob, setBlob] = useState<{ path: string; uri: string } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !path || !token) return;
    let uri: string | undefined, gone = false;
    void postFiles().download(path).then(({ data }) => { if (data && !gone) setBlob({ path, uri: uri = URL.createObjectURL(data) }); });
    return () => { gone = true; if (uri) URL.revokeObjectURL(uri); };
  }, [path, token]);
  if ('data' in photo) return { uri: `data:image/jpeg;base64,${photo.data}` };
  if (Platform.OS === 'web') return blob?.path === path ? { uri: blob.uri } : null;
  return token ? { uri: postPhotoAddress(photo.path), headers: { Authorization: `Bearer ${token}`, apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY! } } : null;
}

/** A post's photo. In lists very tall ones are cut to 4:5 and very wide ones to 2:1; `full` shows all of it. */
export function PhotoImage({ photo, label, full }: { photo: Photo; label: string; full?: boolean }) {
  const { theme: t } = useApp();
  const source = useSource(photo), shape = photo.w / photo.h;
  return (
    <View style={{ width: '100%', aspectRatio: full ? shape : Math.min(2, Math.max(0.8, shape)), borderRadius: 12, overflow: 'hidden', backgroundColor: t.s2 }}>
      {source ? <Image source={source} accessible accessibilityLabel={label} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: '100%', height: '100%' }} /> : null}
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
