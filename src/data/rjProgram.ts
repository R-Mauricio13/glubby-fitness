/** The RJ Program as it exists in the original web app, used to import its backups. */
export const RJ_DAYS: { id: string; name: string; slots: { id: string; ex: string; cue: string; muscle: string }[] }[] = [
  { id: 'u1', name: 'Upper 1', slots: [
    { id: 'u1a', ex: 'Neutral grip pulldowns', cue: 'Pull with elbows', muscle: 'back' },
    { id: 'u1b', ex: 'Machine chest press', cue: 'Chest up', muscle: 'chest' },
    { id: 'u1c', ex: 'Neutral grip machine press', cue: 'Tuck elbows', muscle: 'chest' },
    { id: 'u1d', ex: 'Chest supported pronated row', cue: 'Pull to upper abs', muscle: 'back' },
    { id: 'u1e', ex: 'Lateral raises', cue: 'Raise with elbows', muscle: 'shoulders' },
    { id: 'u1f', ex: 'Single arm tricep push down', cue: 'Elbows tuck to hip', muscle: 'triceps' },
    { id: 'u1g', ex: 'Cable curl', cue: 'Wrist to shoulder', muscle: 'biceps' },
  ] },
  { id: 'l1', name: 'Lower 1', slots: [
    { id: 'l1a', ex: 'Standing calf raise', cue: 'Pause at bottom', muscle: 'calves' },
    { id: 'l1b', ex: 'Seated hamstring curl', cue: 'Pull yourself down', muscle: 'hamstrings' },
    { id: 'l1c', ex: 'Leg extensions', cue: 'Kick and squeeze', muscle: 'quads' },
    { id: 'l1d', ex: 'Hack squat', cue: 'Knees over toes', muscle: 'quads' },
    { id: 'l1e', ex: 'Weighted hyperextensions', cue: 'Round upper back', muscle: 'glutes' },
    { id: 'l1f', ex: 'Machine ab crunch', cue: 'Curl pelvis up', muscle: 'abs' },
  ] },
  { id: 'u2', name: 'Upper 2', slots: [
    { id: 'u2a', ex: 'Incline Smith bench press', cue: 'Chest up', muscle: 'chest' },
    { id: 'u2b', ex: 'Wide grip lat pulldown', cue: 'Elbow to back pockets', muscle: 'back' },
    { id: 'u2c', ex: 'Chest fly', cue: 'Bend elbows slightly', muscle: 'chest' },
    { id: 'u2d', ex: 'Seated lat row', cue: 'Row to hip', muscle: 'back' },
    { id: 'u2e', ex: 'Machine shoulder press', cue: 'Grip thumbless', muscle: 'shoulders' },
    { id: 'u2f', ex: 'Preacher curl', cue: 'Grip thumbless', muscle: 'biceps' },
    { id: 'u2g', ex: 'Cable push downs', cue: 'Elbows tuck to hip', muscle: 'triceps' },
  ] },
  { id: 'l2', name: 'Lower 2', slots: [
    { id: 'l2a', ex: 'Standing calf raise', cue: 'Pause at bottom', muscle: 'calves' },
    { id: 'l2b', ex: 'Leg press', cue: 'Keep hips/butt down', muscle: 'quads' },
    { id: 'l2c', ex: 'Single leg leg press', cue: 'Drive through heels', muscle: 'quads' },
    { id: 'l2d', ex: 'Adductor (good girls)', cue: 'Pause at the stretch', muscle: 'adductors' },
    { id: 'l2e', ex: 'Lying hamstring curl', cue: 'Hips press down', muscle: 'hamstrings' },
    { id: 'l2f', ex: 'Machine ab crunch', cue: 'Ribs to pelvis', muscle: 'abs' },
  ] },
];
