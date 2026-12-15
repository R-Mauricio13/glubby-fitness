// The web app's swap lists, which it built from these groups.
const LATS = ['Neutral grip pulldowns', 'Wide grip lat pulldown', 'Seated lat row', 'Chest supported lat row', 'Supinated pulldowns', 'Pull ups', 'DB row', 'Lat pullovers', '45° pulldown'];
const CHEST = ['Machine chest press', 'Incline Smith bench press', 'Cable chest press', 'Smith machine bench press', 'Flat DB bench', 'Incline DB bench', 'Chest fly', 'Bench press', 'Incline bench press'];
const TRI = ['Single arm tricep push down', 'Cable push downs', 'Skull crushers', 'Dips / dip machine', 'Overhead extensions', 'JM press'];
const BI = ['Cable curl', 'Preacher curl', 'DB curl', 'Hammer curl', 'Barbell curl', 'Incline DB curl'];
const SQ = ['Hack squat', 'Leg press', 'Smith machine squat', 'Barbell squat', 'Split squat', 'Single leg leg press'];
const ABS = ['Machine ab crunch', 'Ab crunch', 'Decline ab crunch', 'Cable ab crunch', 'Lying ab crunch'];

/**
 * The RJ Program as it exists in the original web app, used to import its backups. `opts`: the slot's swap list
 * (the slot's own exercise is added in front where missing).
 */
export const RJ_DAYS: { id: string; name: string; slots: { id: string; ex: string; cue: string; muscle: string; opts: string[] }[] }[] = [
  { id: 'u1', name: 'Upper 1', slots: [
    { id: 'u1a', ex: 'Neutral grip pulldowns', cue: 'Pull with elbows', muscle: 'back', opts: [...LATS, 'Single arm neutral grip pulldown'] },
    { id: 'u1b', ex: 'Machine chest press', cue: 'Chest up', muscle: 'chest', opts: CHEST },
    { id: 'u1c', ex: 'Neutral grip machine press', cue: 'Tuck elbows', muscle: 'chest', opts: [...CHEST.filter(x => x !== 'Chest fly'), 'Pec deck'] },
    { id: 'u1d', ex: 'Chest supported pronated row', cue: 'Pull to upper abs', muscle: 'back', opts: ['T-bar row', 'Seated pronated cable row', 'Barbell row', 'Shrugs', 'Rear delt fly'] },
    { id: 'u1e', ex: 'Lateral raises', cue: 'Raise with elbows', muscle: 'shoulders', opts: ['Seated DB shoulder press', 'Smith machine shoulder press', 'Machine shoulder press', 'Plate loaded shoulder press', 'Rear delt fly'] },
    { id: 'u1f', ex: 'Single arm tricep push down', cue: 'Elbows tuck to hip', muscle: 'triceps', opts: TRI },
    { id: 'u1g', ex: 'Cable curl', cue: 'Wrist to shoulder', muscle: 'biceps', opts: BI },
  ] },
  { id: 'l1', name: 'Lower 1', slots: [
    { id: 'l1a', ex: 'Standing calf raise', cue: 'Pause at bottom', muscle: 'calves', opts: [] },
    { id: 'l1b', ex: 'Seated hamstring curl', cue: 'Pull yourself down', muscle: 'hamstrings', opts: ['Lying hamstring curl', 'Single leg hamstring curl'] },
    { id: 'l1c', ex: 'Leg extensions', cue: 'Kick and squeeze', muscle: 'quads', opts: ['Split squat', 'Sissy squat'] },
    { id: 'l1d', ex: 'Hack squat', cue: 'Knees over toes', muscle: 'quads', opts: SQ.filter(x => x !== 'Single leg leg press') },
    { id: 'l1e', ex: 'Weighted hyperextensions', cue: 'Round upper back', muscle: 'glutes', opts: ['RDL', 'Hip thrusts', 'Stiff leg deadlift'] },
    { id: 'l1f', ex: 'Machine ab crunch', cue: 'Curl pelvis up', muscle: 'abs', opts: [...ABS, 'Hanging leg raises'] },
  ] },
  { id: 'u2', name: 'Upper 2', slots: [
    { id: 'u2a', ex: 'Incline Smith bench press', cue: 'Chest up', muscle: 'chest', opts: CHEST },
    { id: 'u2b', ex: 'Wide grip lat pulldown', cue: 'Elbow to back pockets', muscle: 'back', opts: LATS },
    { id: 'u2c', ex: 'Chest fly', cue: 'Bend elbows slightly', muscle: 'chest', opts: [...CHEST, 'Neutral grip machine press'] },
    { id: 'u2d', ex: 'Seated lat row', cue: 'Row to hip', muscle: 'back', opts: LATS.filter(x => x !== 'Neutral grip pulldowns') },
    { id: 'u2e', ex: 'Machine shoulder press', cue: 'Grip thumbless', muscle: 'shoulders', opts: ['Smith machine shoulder press', 'Plate loaded shoulder press', 'Seated DB shoulder press', 'Lateral raises', 'Rear delt fly', 'Cable Y raises'] },
    { id: 'u2f', ex: 'Preacher curl', cue: 'Grip thumbless', muscle: 'biceps', opts: BI },
    { id: 'u2g', ex: 'Cable push downs', cue: 'Elbows tuck to hip', muscle: 'triceps', opts: TRI },
  ] },
  { id: 'l2', name: 'Lower 2', slots: [
    { id: 'l2a', ex: 'Standing calf raise', cue: 'Pause at bottom', muscle: 'calves', opts: [] },
    { id: 'l2b', ex: 'Leg press', cue: 'Keep hips/butt down', muscle: 'quads', opts: SQ },
    { id: 'l2c', ex: 'Single leg leg press', cue: 'Drive through heels', muscle: 'quads', opts: SQ },
    { id: 'l2d', ex: 'Adductor (good girls)', cue: 'Pause at the stretch', muscle: 'adductors', opts: [] },
    { id: 'l2e', ex: 'Lying hamstring curl', cue: 'Hips press down', muscle: 'hamstrings', opts: ['Seated hamstring curl'] },
    { id: 'l2f', ex: 'Machine ab crunch', cue: 'Ribs to pelvis', muscle: 'abs', opts: ABS },
  ] },
];
