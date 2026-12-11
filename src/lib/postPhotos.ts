import type { SQLiteDatabase } from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { jpegBytes } from './photos';
import { supabase } from './supabase';

/**
 * One photo per post. A chosen photo first waits in `photo_queue` on the phone (schema.ts, v5), from the review page until
 * the workout is posted and there's a connection; a sync then uploads it. The server decides who may load it
 * (supabase/migrations/0006). `sent` fills the gap until the feed is loaded again.
 */
export type PostPhoto = { path: string; w: number; h: number };
export type WaitingPhoto = { data: string; w: number; h: number };

const LONGEST = 1440, BUCKET = 'post-photos';
export const postFiles = () => supabase!.storage.from(BUCKET);
export const postPhotoAddress = (path: string) =>
  `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/${BUCKET}/${path}`;

const sent = new Map<string, PostPhoto>();

/** What to show on your own post when it's newer than what the feed says: a photo that's waiting, or one just uploaded. */
export const ownPhoto = async (db: SQLiteDatabase, sessionId: string): Promise<WaitingPhoto | PostPhoto | null> =>
  (await waitingPhoto(db, sessionId)) ?? sent.get(sessionId) ?? null;

export const waitingPhoto = (db: SQLiteDatabase, sessionId: string) =>
  db.getFirstAsync<WaitingPhoto>('SELECT data, w, h FROM photo_queue WHERE session_id = ?', sessionId);

/** How many photos of finished workouts still have to be uploaded. */
export const photosWaiting = async (db: SQLiteDatabase) => (await db.getFirstAsync<{ n: number }>(
  'SELECT COUNT(*) AS n FROM photo_queue q JOIN sessions s ON s.id = q.session_id WHERE s.deleted = 0 AND s.share = 1 AND s.finished_at IS NOT NULL'))?.n ?? 0;

/* ---------- choosing ---------- */
const PICKING = 'photoFor'; // the workout a photo is being picked for

/** Make it small and keep it on the phone. Saving it anew also drops what the camera stored with it, like the place. */
async function keep(db: SQLiteDatabase, sessionId: string, uri: string) {
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  if (Math.max(image.width, image.height) > LONGEST)
    image = await ImageManipulator.manipulate(image).resize(image.width > image.height ? { width: LONGEST } : { height: LONGEST }).renderAsync();
  const { base64, width, height } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  if (!base64) throw new Error('The photo came back empty');
  await db.runAsync('INSERT OR REPLACE INTO photo_queue (session_id, data, w, h, at) VALUES (?,?,?,?,?)', sessionId, base64, width, height, Date.now());
}

/** Take or choose a photo for a workout. True when there is one, false when cancelled, 'denied' without camera access. */
export async function pickPostPhoto(db: SQLiteDatabase, sessionId: string, from: 'camera' | 'library'): Promise<boolean | 'denied'> {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'denied';
  localStorage.setItem(PICKING, sessionId);
  try {
    const r = await (from === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return false;
    await keep(db, sessionId, r.assets[0].uri);
    return true;
  } finally { localStorage.removeItem(PICKING); }
}

/** Android can close the app while the camera is open; the photo is then handed over at the next start. */
export async function recoverPhoto(db: SQLiteDatabase) {
  const sessionId = localStorage.getItem(PICKING);
  if (Platform.OS !== 'android' || !sessionId) return;
  localStorage.removeItem(PICKING);
  const r = await ImagePicker.getPendingResultAsync();
  if (r && 'assets' in r && r.assets?.length) await keep(db, sessionId, r.assets[0].uri);
}

export const dropWaitingPhoto = (db: SQLiteDatabase, sessionId: string) => db.runAsync('DELETE FROM photo_queue WHERE session_id = ?', sessionId);

/* ---------- uploading ---------- */
async function setPhoto(sessionId: string, photo: PostPhoto | null) {
  const { data, error } = await supabase!.rpc('set_post_photo', { post_id: sessionId, photo: photo?.path ?? null, width: photo?.w ?? null, height: photo?.h ?? null });
  if (error) throw error;
  if (data) await postFiles().remove([data as string]); // the one it replaced
}

/** Upload what's waiting. Run after the workouts themselves were sent. True when something was uploaded. */
export async function sendPhotos(db: SQLiteDatabase, me: string) {
  // Discarded, deleted, or finished without sharing: nobody will see it.
  await db.runAsync('DELETE FROM photo_queue WHERE session_id NOT IN (SELECT id FROM sessions WHERE deleted = 0 AND (finished_at IS NULL OR share = 1))');
  const waiting = await db.getAllAsync<{ session_id: string; at: number }>(
    'SELECT q.session_id, q.at FROM photo_queue q JOIN sessions s ON s.id = q.session_id WHERE s.finished_at IS NOT NULL ORDER BY q.at');
  for (const { session_id: id, at } of waiting) {
    const p = await waitingPhoto(db, id);
    if (!p) continue;
    const photo = { path: `${me}/${Crypto.randomUUID()}.jpg`, w: p.w, h: p.h };
    const up = await postFiles().upload(photo.path, jpegBytes(p.data), { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (up.error) throw up.error;
    try { await setPhoto(id, photo); sent.set(id, photo); }
    catch (e) {
      await postFiles().remove([photo.path]);
      if ((e as { code?: string }).code !== 'P0002') throw e; // P0002: it isn't a post, so drop the photo
    }
    // One picked meanwhile has another time and stays in line.
    await db.runAsync('DELETE FROM photo_queue WHERE session_id = ? AND at = ?', id, at);
  }
  return waiting.length > 0;
}

/** Take the photo off a post. Run through `alone` (sync.ts), so it can't cross an upload. */
export async function removePostPhoto(db: SQLiteDatabase, sessionId: string, posted: boolean) {
  if (posted || sent.has(sessionId)) await setPhoto(sessionId, null);
  sent.delete(sessionId);
  await dropWaitingPhoto(db, sessionId);
}

/** Delete the files of posts that are gone. */
export async function tidyPhotos() {
  const { data, error } = await supabase!.rpc('unused_photos');
  if (error) throw error;
  const names = data as string[];
  if (names.length) await postFiles().remove(names);
}
