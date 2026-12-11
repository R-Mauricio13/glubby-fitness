import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

/** Profile photos: small square JPEGs in the server's `avatars` bucket (supabase/migrations/0003). */
const SIZE = 320;
export const jpegBytes = (base64: string) => Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer;
const files = () => supabase!.storage.from('avatars');

/** Where to load a photo from. One that was just picked is already a `data:` address. */
export const photoUrl = (photo: string) => (photo.startsWith('data:') ? photo : files().getPublicUrl(photo).data.publicUrl);

/** Let the user choose and crop a photo. Returns it small, as base64 (no file to read back), or null when they cancel. */
export async function pickPhoto() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (r.canceled) return null;
  const { uri, width, height } = r.assets[0], side = Math.min(width, height);
  const image = await ImageManipulator.manipulate(uri)
    // Already square after cropping; this covers phones whose photo editor skips the crop.
    .crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side })
    .resize({ width: SIZE, height: SIZE })
    .renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error('The photo came back empty');
  return base64;
}

/** Save the bio and photo. `photo`: new base64 picture, null to remove it, undefined to keep `current`. */
export async function saveProfile(me: string, bio: string, photo: string | null | undefined, current: string | null) {
  let path = photo === undefined ? current : null;
  if (photo) {
    path = `${me}/${Crypto.randomUUID()}.jpg`; // a new name each time, so no phone keeps showing the old one
    const up = await files().upload(path, jpegBytes(photo), { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (up.error) throw up.error;
  }
  const { error } = await supabase!.rpc('set_profile', { new_bio: bio, new_avatar: path });
  if (error) throw error;
  if (current && path !== current) await files().remove([current]);
}

/** For the admin, after removing a reported photo. */
export const removeFile = async (bucket: 'avatars' | 'post-photos', path: string) => {
  const { error } = await supabase!.storage.from(bucket).remove([path]);
  if (error) throw error;
};

/** Before deleting the account: its photos aren't removed with it. */
export async function removePhotos(me: string) {
  for (const bucket of ['avatars', 'post-photos'])
    for (;;) { // a page at a time
      const at = supabase!.storage.from(bucket), { data } = await at.list(me);
      if (!data?.length) break;
      const gone = await at.remove(data.map(f => `${me}/${f.name}`));
      if (gone.error || !gone.data.length) break;
    }
}
