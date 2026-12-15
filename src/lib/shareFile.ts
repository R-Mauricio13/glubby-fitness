import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Hand a file to the phone's share sheet (save to Drive, send, open…). Returns a message when it had to do something else. */
export async function shareFile(name: string, content: string | Uint8Array<ArrayBuffer>, mimeType: string, title: string) {
  if (Platform.OS === 'web') {
    // iPhones: the share sheet (Save to Files, AirDrop, Mail…). Elsewhere, or if it's refused, a download.
    const file = new globalThis.File([content], name, { type: mimeType });
    if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return '';
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return '';
      }
    }
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return `Downloaded ${name}`;
  }
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(content);
  if (!(await Sharing.isAvailableAsync())) return `Saved to ${f.uri}`;
  await Sharing.shareAsync(f.uri, { mimeType, dialogTitle: title });
  return '';
}

/** "2026-12-10", in local time. */
export const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};
