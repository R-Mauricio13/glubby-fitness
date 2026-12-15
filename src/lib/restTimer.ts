import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { AppState, Platform, Vibration } from 'react-native';
import { getSetting, setSetting } from '@/db/repo';
import { ensureChannel } from './channel';

/**
 * The rest timer. One at a time, kept outside React so it survives swiping and leaving the workout, and saved so it
 * survives Android closing the app. It stores the end time, so the countdown is right after the screen was off.
 *
 * Alerts: a local notification is scheduled for the end time. With the app open it only plays the sound (no banner)
 * and we vibrate ourselves; otherwise Android shows it, using the channel's sound and vibration.
 */
export type Rest = { endsAt: number; total: number; exerciseId: string; exerciseName: string };

export const REST_DEFAULT = 120;
export const REST_STEP = 15;
const REST_MIN = 5, REST_MAX = 60 * 60;
export const clampRest = (s: number) => Math.min(REST_MAX, Math.max(REST_MIN, Math.round(s)));

const ID = 'rest-timer';
const PATTERN = [0, 400, 200, 400];
const FORGET_AFTER = 10 * 60e3; // a finished rest found this late on app start is old news
const native = Platform.OS !== 'web';

/* ---------- state ---------- */
let rest: Rest | null = null;
let buzz: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getRest = () => rest;
export const useRest = () => useSyncExternalStore(subscribe, getRest);

let soundDb: SQLiteDatabase | null = null; // web: where to read the sound switch

function setRest(r: Rest | null) {
  rest = r;
  clearTimeout(buzz);
  const left = r ? r.endsAt - Date.now() : 0;
  if (left > 0)
    buzz = setTimeout(() => {
      // In the background the notification vibrates instead.
      if (native) { if (AppState.currentState === 'active') Vibration.vibrate(PATTERN); return; }
      // Web: no notifications. A browser in the background pauses timers, so a rest that ended unseen stays quiet.
      if (document.visibilityState !== 'visible' || Date.now() - (r?.endsAt ?? 0) > 3000) return;
      Vibration.vibrate(PATTERN); // Android browsers; iPhones can't
      if (soundDb) getSetting(soundDb, 'restSound', true).then(on => { if (on) chime(); }).catch(() => {});
    }, left);
  listeners.forEach(l => l());
}

/* ---------- web sound ---------- */
let audio: AudioContext | null = null;
/** Safari plays sound only from a page that started its audio during a tap: call this from one (Start). */
function unlockSound() {
  if (native || typeof AudioContext === 'undefined') return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { audio = null; }
}
/** Three short beeps. */
function chime() {
  if (!audio) return;
  const t0 = audio.currentTime;
  for (const at of [0, 0.25, 0.5]) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, t0 + at);
    gain.gain.exponentialRampToValueAtTime(0.4, t0 + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + 0.2);
  }
}

function change(db: SQLiteDatabase, r: Rest | null) {
  soundDb = db;
  if (r) unlockSound();
  setRest(r);
  setSetting(db, 'rest', r).catch(() => {});
  syncAlert(db);
}

export const startRest = (db: SQLiteDatabase, ex: { id: string; name: string }, secs: number) =>
  change(db, { endsAt: Date.now() + secs * 1000, total: secs, exerciseId: ex.id, exerciseName: ex.name });

export const stopRest = (db: SQLiteDatabase) => { if (rest) change(db, null); };

/** Lengthen or shorten the running rest. Returns the new full length, or null if it can't change that way. */
export function adjustRest(db: SQLiteDatabase, delta: number) {
  if (!rest) return null;
  const total = clampRest(rest.total + delta);
  const endsAt = rest.endsAt + (total - rest.total) * 1000;
  if (total === rest.total || endsAt <= Date.now()) return null;
  change(db, { ...rest, total, endsAt });
  return total;
}

/** Pick up a rest that was running when the app was closed. */
export async function loadRest(db: SQLiteDatabase) {
  const saved = await getSetting<Rest | null>(db, 'rest', null);
  if (saved && !rest && Date.now() - saved.endsAt < FORGET_AFTER) setRest(saved);
}

/* ---------- alerts ---------- */
if (native)
  Notifications.setNotificationHandler({
    handleNotification: async n => {
      const mine = n.request.identifier === ID;
      return {
        shouldShowBanner: !mine, shouldShowList: !mine, shouldSetBadge: false,
        shouldPlaySound: mine ? n.request.content.data?.sound === true : true,
      };
    },
  });

// Android fixes a channel's sound when it's created, so sound on and off are two channels.
async function ensureChannels() {
  const base = { importance: AndroidImportance.HIGH, vibrationPattern: PATTERN, enableVibrate: true };
  const sound = await ensureChannel('rest-sound', { ...base, name: 'Rest timer', sound: 'default' });
  const vibrate = await ensureChannel('rest-vibrate', { ...base, name: 'Rest timer (vibrate only)', sound: null });
  return { sound, vibrate };
}

// One at a time, each using the latest state, so quick taps can't leave a stale alert behind.
let queue: Promise<unknown> = Promise.resolve();
function syncAlert(db: SQLiteDatabase) {
  if (!native) return;
  queue = queue.then(async () => {
    await Notifications.cancelScheduledNotificationAsync(ID);
    await Notifications.dismissNotificationAsync(ID);
    const r = rest;
    if (!r || r.endsAt <= Date.now()) return;
    const sound = await getSetting(db, 'restSound', true);
    const channels = await ensureChannels();
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: 'Rest over', body: `Next set: ${r.exerciseName}`, sound: sound ? 'default' : false, vibrate: PATTERN, data: { sound } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.endsAt,
        channelId: sound ? channels.sound : channels.vibrate, delivery: 'alarmClock',
      },
    });
  }).catch(e => console.warn('Rest alert not scheduled:', e));
}

/**
 * First timer only: ask to show notifications. Returns true when we should also explain and ask for Android's
 * "Alarms & reminders" permission (off by default from Android 14; without it alerts can be late).
 */
export async function askForAlerts(db: SQLiteDatabase) {
  if (!native || await getSetting(db, 'restAsked', false)) return false;
  await setSetting(db, 'restAsked', true);
  try {
    await ensureChannels(); // Android only shows the prompt once a channel exists
    const p = await Notifications.requestPermissionsAsync();
    if (!p.granted || Platform.OS !== 'android') return false;
    const exact = await Notifications.getExactAlarmPermissionsAsync();
    return !exact.granted && exact.canAskAgain;
  } catch { return false; }
}

export async function openExactAlarmSettings(db: SQLiteDatabase) {
  try { await Notifications.requestExactAlarmPermissionsAsync(); } catch { return; }
  syncAlert(db); // reschedule the running rest with the new permission
}
