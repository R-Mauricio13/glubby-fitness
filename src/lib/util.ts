import * as Crypto from 'expo-crypto';

export const uid = () => Crypto.randomUUID();

export type Unit = 'lb' | 'kg';
export const stepOf = (u: Unit) => (u === 'kg' ? 2.5 : 5);
export const roundTo = (w: number, step: number) => Math.round(w / step) * step;

/** Weight for display: drops trailing zeros, keeps up to 2 decimals. */
export const fw = (w: number | null | undefined) =>
  w == null || Number.isNaN(w) ? '—' : String(Math.round(w * 100) / 100);

/** Epley estimated one-rep max. */
export const e1rm = (w: number, r: number) => (w > 0 && r > 0 ? w * (1 + r / 30) : 0);

export const DAY = 864e5;
export const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const fmtDate = (t: number, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(t).toLocaleDateString(undefined, o);
export const fmtTime = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** "12 min ago", "3 h ago", then the date. */
export const ago = (t: number, now: number) => {
  const min = Math.floor((now - t) / 6e4);
  return min < 1 ? 'Just now' : min < 60 ? `${min} min ago` : min < 24 * 60 ? `${Math.floor(min / 60)} h ago` : fmtDate(t, { weekday: 'short', month: 'short', day: 'numeric' });
};

/** Seconds as a countdown: "1:05". */
export const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const parseNum = (s: string) => {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};
