import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { AppState, Platform } from 'react-native';
import { getActiveProgram, getSetting, loggedSince, programProgress } from '@/db/repo';
import { DEFAULT_REMINDERS, planReminders, type Reminders } from './reminderPlan';
import { startOfDay } from './util';

/** Workout-day and weigh-in reminders: local notifications, scheduled two weeks ahead (see reminderPlan.ts). */

const native = Platform.OS !== 'web';
const CHANNEL = 'reminders';
const isOurs = (id: string) => id.startsWith('remind-');

export const getReminders = (db: SQLiteDatabase) => getSetting<Reminders>(db, 'reminders', DEFAULT_REMINDERS);

/** The active program's training days, if it runs on fixed weekdays. */
export async function programWeekdays(db: SQLiteDatabase) {
  const program = await getActiveProgram(db);
  const prog = program ? await programProgress(db, program) : null;
  const days = program?.schedule === 'weekdays'
    ? (prog?.days ?? []).flatMap(d => (d.weekday == null ? [] : [{ weekday: d.weekday, name: d.name }])) : [];
  return { weekdays: days.length ? days : null, next: prog?.next?.name ?? null };
}

const ensureChannel = () => (Platform.OS === 'android'
  ? Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: AndroidImportance.DEFAULT }) : null);

/** Ask to show notifications. False when they're blocked and only the phone's settings can allow them. */
export async function allowNotifications() {
  if (!native) return true;
  await ensureChannel(); // Android only shows the prompt once a channel exists
  return (await Notifications.requestPermissionsAsync()).granted;
}

let scheduled = '[]'; // what the last sync scheduled, so writes that change nothing cost nothing
let fresh = false; // the first sync always runs: the phone may hold reminders from last time
let queue: Promise<unknown> = Promise.resolve();

function sync(db: SQLiteDatabase) {
  queue = queue.then(async () => {
    const reminders = await getReminders(db);
    const now = Date.now();
    const on = reminders.workout.on || reminders.weigh.on;
    const plan = on ? planReminders({ reminders, ...await programWeekdays(db), ...await loggedSince(db, startOfDay(now)) }, now) : [];
    const key = JSON.stringify(plan);
    if (fresh && key === scheduled) return;
    for (const n of await Notifications.getAllScheduledNotificationsAsync())
      if (isOurs(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    if (plan.length) await ensureChannel();
    for (const p of plan)
      await Notifications.scheduleNotificationAsync({
        identifier: p.id, content: { title: p.title, body: p.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL },
      });
    scheduled = key; fresh = true;
  }).catch(e => console.warn('Reminders not scheduled:', e));
}

/** Keep reminders in step with what's logged: on start, when the app comes back, and shortly after any write. */
export function watchReminders(db: SQLiteDatabase, onWrite: (l: () => void) => () => void) {
  if (!native) return () => {};
  let t: ReturnType<typeof setTimeout> | undefined;
  const soon = () => { clearTimeout(t); t = setTimeout(() => sync(db), 1500); };
  soon();
  const off = onWrite(soon);
  const app = AppState.addEventListener('change', s => { if (s === 'active') soon(); });
  return () => { clearTimeout(t); off(); app.remove(); };
}
