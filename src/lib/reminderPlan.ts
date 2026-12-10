/** Which reminders to schedule. Pure (no phone APIs), so it can be checked on its own. */

/** `time`: minutes after midnight. `days`: 0 = Sunday … 6 = Saturday, used when the program has no weekdays of its own. */
export type Reminders = { workout: { on: boolean; time: number; days: number[] }; weigh: { on: boolean; time: number } };
export const DEFAULT_REMINDERS: Reminders = { workout: { on: false, time: 17 * 60, days: [1, 3, 5] }, weigh: { on: false, time: 7 * 60 } };

export type PlanInput = {
  reminders: Reminders;
  /** Training days by weekday, for a program on fixed weekdays; null otherwise. */
  weekdays: { weekday: number; name: string }[] | null;
  /** Up next in a rotation program, if there is one. */
  next: string | null;
  trainedToday: boolean;
  weighedToday: boolean;
};
export type Planned = { id: string; at: number; title: string; body: string };

/** Two weeks ahead. It's rebuilt on every app open and after logging, so the next workout's name stays right. */
export const DAYS_AHEAD = 14;

export function planReminders(p: PlanInput, now: number): Planned[] {
  const out: Planned[] = [];
  const d0 = new Date(now);
  for (let i = 0; i < DAYS_AHEAD; i++) {
    // From calendar parts, so the time of day holds when the clocks change.
    const at = (time: number) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i, Math.floor(time / 60), time % 60).getTime();
    const { workout, weigh } = p.reminders;
    const weekday = new Date(at(720)).getDay();
    const w = at(workout.time);
    if (workout.on && w > now && !(i === 0 && p.trainedToday)) {
      const names = p.weekdays?.filter(d => d.weekday === weekday).map(d => d.name);
      if (names ? names.length : workout.days.includes(weekday))
        out.push({ id: `remind-workout-${i}`, at: w, title: 'Workout day',
          body: names ? `Today: ${names.join(' and ')}` : p.next ? `Up next: ${p.next}` : 'Time to train' });
    }
    const g = at(weigh.time);
    if (weigh.on && g > now && !(i === 0 && p.weighedToday))
      out.push({ id: `remind-weigh-${i}`, at: g, title: 'Weigh-in', body: 'Log today’s weight' });
  }
  return out;
}
