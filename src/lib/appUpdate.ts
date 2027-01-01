import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

/** The installed APK's version, e.g. "0.6.0". */
export const appVersion = Constants.expoConfig?.version ?? '0.0.0';

/** Only an installed APK updates by download: Expo Go and the web app always run the latest code. */
export const checksForUpdates = Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** "v0.6.0", "v.0.5.0" or "0.6.0" → [0, 6, 0]. */
export const versionParts = (v: string) => (v.match(/\d+/g) ?? []).slice(0, 3).map(Number);

/** Is `a` a later version than `b`? */
export function isNewer(a: string, b: string) {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

export type Release = { version: string; tag: string; url: string };

/** The newest published release on GitHub, with a link to its APK (or the release page). Null offline or on any error. */
export async function latestRelease(): Promise<Release | null> {
  try {
    const r = await fetch('https://api.github.com/repos/R-Mauricio13/glubby-fitness/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const j = (await r.json()) as { tag_name?: string; html_url?: string; assets?: { name: string; browser_download_url: string }[] };
    if (!j.tag_name || !j.html_url) return null;
    const apk = j.assets?.find(a => a.name.endsWith('.apk'));
    return { version: versionParts(j.tag_name).join('.'), tag: j.tag_name, url: apk?.browser_download_url ?? j.html_url };
  } catch {
    return null;
  }
}
