import { router } from 'expo-router';

let opening = false;
/** Start (or find) a workout and show it. A second tap while that's happening does nothing, so it can't start two. */
export async function openWorkout(start: () => Promise<string>) {
  if (opening) return;
  opening = true;
  try { router.push({ pathname: '/workout', params: { id: await start() } }); }
  finally { setTimeout(() => { opening = false; }, 600); } // until the new screen covers the button
}
