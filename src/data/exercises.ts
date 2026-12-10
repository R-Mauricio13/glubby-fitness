export type Equipment = 'barbell' | 'smith' | 'plate-loaded' | 'machine' | 'cable' | 'dumbbell' | 'bodyweight';
export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'adductors' | 'abs';

type Seed = { name: string; muscle: Muscle; equipment: Equipment };

const e = (name: string, muscle: Muscle, equipment: Equipment): Seed => ({ name, muscle, equipment });

/** Built-in library. Users add their own gym's machines as custom exercises. */
export const EXERCISE_LIBRARY: Seed[] = [
  // Chest
  e('Bench press', 'chest', 'barbell'), e('Incline bench press', 'chest', 'barbell'), e('Decline bench press', 'chest', 'barbell'),
  e('Smith machine bench press', 'chest', 'smith'), e('Incline Smith bench press', 'chest', 'smith'),
  e('Flat DB bench', 'chest', 'dumbbell'), e('Incline DB bench', 'chest', 'dumbbell'), e('DB fly', 'chest', 'dumbbell'),
  e('Machine chest press', 'chest', 'machine'), e('Neutral grip machine press', 'chest', 'machine'),
  e('Plate loaded chest press', 'chest', 'plate-loaded'), e('Plate loaded incline press', 'chest', 'plate-loaded'),
  e('Cable chest press', 'chest', 'cable'), e('Cable fly', 'chest', 'cable'), e('Low to high cable fly', 'chest', 'cable'),
  e('Chest fly', 'chest', 'machine'), e('Pec deck', 'chest', 'machine'), e('Push ups', 'chest', 'bodyweight'), e('Dips / dip machine', 'chest', 'bodyweight'),
  // Back
  e('Neutral grip pulldowns', 'back', 'cable'), e('Wide grip lat pulldown', 'back', 'cable'), e('Supinated pulldowns', 'back', 'cable'),
  e('Single arm neutral grip pulldown', 'back', 'cable'), e('Seated lat row', 'back', 'cable'), e('Seated pronated cable row', 'back', 'cable'),
  e('Lat pullovers', 'back', 'cable'), e('45° pulldown', 'back', 'machine'), e('Chest supported lat row', 'back', 'machine'),
  e('Chest supported pronated row', 'back', 'machine'), e('Machine row', 'back', 'machine'), e('T-bar row', 'back', 'plate-loaded'),
  e('Plate loaded row', 'back', 'plate-loaded'), e('Plate loaded pulldown', 'back', 'plate-loaded'), e('Barbell row', 'back', 'barbell'),
  e('Deadlift', 'back', 'barbell'), e('DB row', 'back', 'dumbbell'), e('Pull ups', 'back', 'bodyweight'), e('Chin ups', 'back', 'bodyweight'),
  e('Shrugs', 'back', 'dumbbell'), e('Barbell shrugs', 'back', 'barbell'),
  // Shoulders
  e('Overhead press', 'shoulders', 'barbell'), e('Smith machine shoulder press', 'shoulders', 'smith'),
  e('Seated DB shoulder press', 'shoulders', 'dumbbell'), e('Machine shoulder press', 'shoulders', 'machine'),
  e('Plate loaded shoulder press', 'shoulders', 'plate-loaded'), e('Lateral raises', 'shoulders', 'dumbbell'),
  e('Cable lateral raises', 'shoulders', 'cable'), e('Machine lateral raises', 'shoulders', 'machine'), e('Cable Y raises', 'shoulders', 'cable'),
  e('Rear delt fly', 'shoulders', 'machine'), e('Reverse cable fly', 'shoulders', 'cable'), e('Face pulls', 'shoulders', 'cable'),
  // Biceps
  e('Barbell curl', 'biceps', 'barbell'), e('EZ bar curl', 'biceps', 'barbell'), e('DB curl', 'biceps', 'dumbbell'),
  e('Hammer curl', 'biceps', 'dumbbell'), e('Incline DB curl', 'biceps', 'dumbbell'), e('Preacher curl', 'biceps', 'machine'),
  e('Cable curl', 'biceps', 'cable'), e('Bayesian cable curl', 'biceps', 'cable'),
  // Triceps
  e('Cable push downs', 'triceps', 'cable'), e('Single arm tricep push down', 'triceps', 'cable'), e('Overhead extensions', 'triceps', 'cable'),
  e('Skull crushers', 'triceps', 'barbell'), e('JM press', 'triceps', 'smith'), e('Close grip bench press', 'triceps', 'barbell'),
  e('Machine tricep extension', 'triceps', 'machine'), e('DB overhead extension', 'triceps', 'dumbbell'),
  // Forearms
  e('Wrist curls', 'forearms', 'dumbbell'), e('Reverse curls', 'forearms', 'barbell'),
  // Quads
  e('Barbell squat', 'quads', 'barbell'), e('Front squat', 'quads', 'barbell'), e('Smith machine squat', 'quads', 'smith'),
  e('Hack squat', 'quads', 'plate-loaded'), e('Pendulum squat', 'quads', 'plate-loaded'), e('Leg press', 'quads', 'plate-loaded'),
  e('Single leg leg press', 'quads', 'plate-loaded'), e('Belt squat', 'quads', 'plate-loaded'), e('Leg extensions', 'quads', 'machine'),
  e('Split squat', 'quads', 'dumbbell'), e('Bulgarian split squat', 'quads', 'dumbbell'), e('Walking lunges', 'quads', 'dumbbell'),
  e('Sissy squat', 'quads', 'bodyweight'), e('Goblet squat', 'quads', 'dumbbell'),
  // Hamstrings
  e('Seated hamstring curl', 'hamstrings', 'machine'), e('Lying hamstring curl', 'hamstrings', 'machine'),
  e('Single leg hamstring curl', 'hamstrings', 'machine'), e('RDL', 'hamstrings', 'barbell'), e('DB RDL', 'hamstrings', 'dumbbell'),
  e('Stiff leg deadlift', 'hamstrings', 'barbell'), e('Good mornings', 'hamstrings', 'barbell'), e('Nordic curls', 'hamstrings', 'bodyweight'),
  // Glutes
  e('Hip thrusts', 'glutes', 'barbell'), e('Machine hip thrust', 'glutes', 'machine'), e('Weighted hyperextensions', 'glutes', 'bodyweight'),
  e('Cable kickbacks', 'glutes', 'cable'), e('Hip abduction machine', 'glutes', 'machine'),
  // Adductors
  e('Adductor machine', 'adductors', 'machine'), e('Copenhagen plank', 'adductors', 'bodyweight'),
  // Calves
  e('Standing calf raise', 'calves', 'machine'), e('Seated calf raise', 'calves', 'plate-loaded'),
  e('Leg press calf raise', 'calves', 'plate-loaded'), e('Smith machine calf raise', 'calves', 'smith'),
  // Abs
  e('Machine ab crunch', 'abs', 'machine'), e('Cable ab crunch', 'abs', 'cable'), e('Ab crunch', 'abs', 'bodyweight'),
  e('Decline ab crunch', 'abs', 'bodyweight'), e('Lying ab crunch', 'abs', 'bodyweight'), e('Hanging leg raises', 'abs', 'bodyweight'),
  e('Ab wheel', 'abs', 'bodyweight'), e('Plank', 'abs', 'bodyweight'),
];

export const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abs'];
export const EQUIPMENT: Equipment[] = ['barbell', 'smith', 'plate-loaded', 'machine', 'cable', 'dumbbell', 'bodyweight'];
