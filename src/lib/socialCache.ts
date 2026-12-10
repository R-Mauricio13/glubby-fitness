import './supabase'; // sets up localStorage on the phone

const CACHE = 'social:';
/** Forget what's kept on the phone: when signing out. */
export function clearSocial() {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
  for (const k of keys) if (k?.startsWith(CACHE)) localStorage.removeItem(k);
}
export const readCache = <T>(key: string): T | undefined => {
  try { return JSON.parse(localStorage.getItem(CACHE + key) ?? '') as T; } catch { return undefined; }
};
export const saveCache = (key: string, v: unknown) => localStorage.setItem(CACHE + key, JSON.stringify(v));
