export type Equipment = 'barbell' | 'smith' | 'plate-loaded' | 'machine' | 'cable' | 'dumbbell' | 'bodyweight';
export type Muscle =
  | 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'adductors' | 'abs' | 'cardio';

/** `fields`: a cardio exercise's fields switched on at the start (keys of `FIELDS` in lib/cardio.ts). */
type Seed = { name: string; muscle: Muscle; equipment: Equipment; fields?: string[] };

const e = (name: string, muscle: Muscle, equipment: Equipment): Seed => ({ name, muscle, equipment });
/** Cardio is the muscle 'cardio': older apps keep it as a plain label, so the exercise stays readable there. */
const c = (name: string, equipment: Equipment, fields: string[]): Seed => ({ name, muscle: 'cardio', equipment, fields });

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
  e('Paused bench press', 'chest', 'barbell'), e('Floor press', 'chest', 'barbell'),
  e('Decline Smith bench press', 'chest', 'smith'), e('Decline DB bench', 'chest', 'dumbbell'),
  e('Neutral grip DB bench', 'chest', 'dumbbell'), e('Incline DB fly', 'chest', 'dumbbell'),
  e('Incline machine chest press', 'chest', 'machine'), e('Plate loaded decline press', 'chest', 'plate-loaded'),
  e('High to low cable fly', 'chest', 'cable'), e('Single arm cable fly', 'chest', 'cable'),
  e('Weighted dips', 'chest', 'bodyweight'),
  // Back
  e('Neutral grip pulldowns', 'back', 'cable'), e('Wide grip lat pulldown', 'back', 'cable'), e('Supinated pulldowns', 'back', 'cable'),
  e('Single arm neutral grip pulldown', 'back', 'cable'), e('Seated lat row', 'back', 'cable'), e('Seated pronated cable row', 'back', 'cable'),
  e('Lat pullovers', 'back', 'cable'), e('45° pulldown', 'back', 'machine'), e('Chest supported lat row', 'back', 'machine'),
  e('Chest supported pronated row', 'back', 'machine'), e('Machine row', 'back', 'machine'), e('T-bar row', 'back', 'plate-loaded'),
  e('Plate loaded row', 'back', 'plate-loaded'), e('Plate loaded pulldown', 'back', 'plate-loaded'), e('Barbell row', 'back', 'barbell'),
  e('Deadlift', 'back', 'barbell'), e('DB row', 'back', 'dumbbell'), e('Pull ups', 'back', 'bodyweight'), e('Chin ups', 'back', 'bodyweight'),
  e('Shrugs', 'back', 'dumbbell'), e('Barbell shrugs', 'back', 'barbell'),
  e('Close grip lat pulldown', 'back', 'cable'), e('Straight arm pulldown', 'back', 'cable'),
  e('Single arm cable row', 'back', 'cable'), e('Cable shrugs', 'back', 'cable'), e('Machine pullover', 'back', 'machine'),
  e('Assisted pull ups', 'back', 'machine'), e('Single arm plate loaded row', 'back', 'plate-loaded'),
  e('Chest supported T-bar row', 'back', 'plate-loaded'), e('Pendlay row', 'back', 'barbell'), e('Seal row', 'back', 'barbell'),
  e('Rack pulls', 'back', 'barbell'), e('Sumo deadlift', 'back', 'barbell'), e('Trap bar deadlift', 'back', 'barbell'),
  e('Smith machine row', 'back', 'smith'), e('Smith machine shrugs', 'back', 'smith'),
  e('Chest supported DB row', 'back', 'dumbbell'), e('Neutral grip pull ups', 'back', 'bodyweight'),
  e('Weighted pull ups', 'back', 'bodyweight'), e('Inverted rows', 'back', 'bodyweight'),
  // Shoulders
  e('Overhead press', 'shoulders', 'barbell'), e('Smith machine shoulder press', 'shoulders', 'smith'),
  e('Seated DB shoulder press', 'shoulders', 'dumbbell'), e('Machine shoulder press', 'shoulders', 'machine'),
  e('Plate loaded shoulder press', 'shoulders', 'plate-loaded'), e('Lateral raises', 'shoulders', 'dumbbell'),
  e('Cable lateral raises', 'shoulders', 'cable'), e('Machine lateral raises', 'shoulders', 'machine'), e('Cable Y raises', 'shoulders', 'cable'),
  e('Rear delt fly', 'shoulders', 'machine'), e('Reverse cable fly', 'shoulders', 'cable'), e('Face pulls', 'shoulders', 'cable'),
  e('Push press', 'shoulders', 'barbell'), e('Upright row', 'shoulders', 'barbell'), e('Arnold press', 'shoulders', 'dumbbell'),
  e('Standing DB shoulder press', 'shoulders', 'dumbbell'), e('DB front raises', 'shoulders', 'dumbbell'),
  e('DB rear delt fly', 'shoulders', 'dumbbell'), e('Cable front raises', 'shoulders', 'cable'),
  e('Cable upright row', 'shoulders', 'cable'), e('Single arm reverse cable fly', 'shoulders', 'cable'),
  e('Pike push ups', 'shoulders', 'bodyweight'),
  // Biceps
  e('Barbell curl', 'biceps', 'barbell'), e('EZ bar curl', 'biceps', 'barbell'), e('DB curl', 'biceps', 'dumbbell'),
  e('Hammer curl', 'biceps', 'dumbbell'), e('Incline DB curl', 'biceps', 'dumbbell'), e('Preacher curl', 'biceps', 'machine'),
  e('Cable curl', 'biceps', 'cable'), e('Bayesian cable curl', 'biceps', 'cable'),
  e('EZ bar preacher curl', 'biceps', 'barbell'), e('Drag curl', 'biceps', 'barbell'), e('DB preacher curl', 'biceps', 'dumbbell'),
  e('Spider curl', 'biceps', 'dumbbell'), e('Concentration curl', 'biceps', 'dumbbell'),
  e('Cross body hammer curl', 'biceps', 'dumbbell'), e('Rope hammer curl', 'biceps', 'cable'),
  e('High cable curl', 'biceps', 'cable'), e('Cable preacher curl', 'biceps', 'cable'),
  e('Machine bicep curl', 'biceps', 'machine'),
  // Triceps
  e('Cable push downs', 'triceps', 'cable'), e('Single arm tricep push down', 'triceps', 'cable'), e('Overhead extensions', 'triceps', 'cable'),
  e('Skull crushers', 'triceps', 'barbell'), e('JM press', 'triceps', 'smith'), e('Close grip bench press', 'triceps', 'barbell'),
  e('Machine tricep extension', 'triceps', 'machine'), e('DB overhead extension', 'triceps', 'dumbbell'),
  e('Rope push downs', 'triceps', 'cable'), e('Cross body cable extension', 'triceps', 'cable'),
  e('Single arm overhead cable extension', 'triceps', 'cable'), e('Tricep cable kickbacks', 'triceps', 'cable'),
  e('EZ bar overhead extension', 'triceps', 'barbell'), e('Smith machine close grip bench press', 'triceps', 'smith'),
  e('DB skull crushers', 'triceps', 'dumbbell'), e('DB kickbacks', 'triceps', 'dumbbell'),
  e('Bench dips', 'triceps', 'bodyweight'), e('Diamond push ups', 'triceps', 'bodyweight'),
  // Forearms
  e('Wrist curls', 'forearms', 'dumbbell'), e('Reverse curls', 'forearms', 'barbell'),
  e('Barbell wrist curls', 'forearms', 'barbell'), e('Reverse wrist curls', 'forearms', 'dumbbell'),
  e('DB reverse curls', 'forearms', 'dumbbell'), e('Farmer carry', 'forearms', 'dumbbell'),
  e('Cable wrist curls', 'forearms', 'cable'), e('Dead hang', 'forearms', 'bodyweight'),
  // Quads
  e('Barbell squat', 'quads', 'barbell'), e('Front squat', 'quads', 'barbell'), e('Smith machine squat', 'quads', 'smith'),
  e('Hack squat', 'quads', 'plate-loaded'), e('Pendulum squat', 'quads', 'plate-loaded'), e('Leg press', 'quads', 'plate-loaded'),
  e('Single leg leg press', 'quads', 'plate-loaded'), e('Belt squat', 'quads', 'plate-loaded'), e('Leg extensions', 'quads', 'machine'),
  e('Split squat', 'quads', 'dumbbell'), e('Bulgarian split squat', 'quads', 'dumbbell'), e('Walking lunges', 'quads', 'dumbbell'),
  e('Sissy squat', 'quads', 'bodyweight'), e('Goblet squat', 'quads', 'dumbbell'),
  e('Paused squat', 'quads', 'barbell'), e('Box squat', 'quads', 'barbell'), e('Safety bar squat', 'quads', 'barbell'),
  e('Barbell lunges', 'quads', 'barbell'), e('Smith machine split squat', 'quads', 'smith'), e('V squat', 'quads', 'plate-loaded'),
  e('Seated leg press', 'quads', 'machine'), e('Single leg leg extensions', 'quads', 'machine'),
  e('Reverse lunges', 'quads', 'dumbbell'), e('Step ups', 'quads', 'dumbbell'), e('Pistol squat', 'quads', 'bodyweight'),
  e('Snatch', 'quads', 'barbell'), e('Clean & Jerk', 'quads', 'barbell'), // database v8
  // Hamstrings
  e('Seated hamstring curl', 'hamstrings', 'machine'), e('Lying hamstring curl', 'hamstrings', 'machine'),
  e('Single leg hamstring curl', 'hamstrings', 'machine'), e('RDL', 'hamstrings', 'barbell'), e('DB RDL', 'hamstrings', 'dumbbell'),
  e('Stiff leg deadlift', 'hamstrings', 'barbell'), e('Good mornings', 'hamstrings', 'barbell'), e('Nordic curls', 'hamstrings', 'bodyweight'),
  e('Smith machine RDL', 'hamstrings', 'smith'), e('Single leg RDL', 'hamstrings', 'dumbbell'),
  e('Standing hamstring curl', 'hamstrings', 'machine'), e('Glute ham raise', 'hamstrings', 'bodyweight'),
  e('Sliding hamstring curl', 'hamstrings', 'bodyweight'),
  // Glutes
  e('Hip thrusts', 'glutes', 'barbell'), e('Machine hip thrust', 'glutes', 'machine'), e('Weighted hyperextensions', 'glutes', 'bodyweight'),
  e('Cable kickbacks', 'glutes', 'cable'), e('Hip abduction machine', 'glutes', 'machine'),
  e('Barbell glute bridge', 'glutes', 'barbell'), e('Smith machine hip thrust', 'glutes', 'smith'),
  e('DB hip thrust', 'glutes', 'dumbbell'), e('Kettlebell swing', 'glutes', 'dumbbell'), e('Curtsy lunges', 'glutes', 'dumbbell'),
  e('Machine kickbacks', 'glutes', 'machine'), e('Reverse hyperextensions', 'glutes', 'machine'),
  e('Cable pull through', 'glutes', 'cable'), e('Cable hip abduction', 'glutes', 'cable'),
  e('Single leg hip thrust', 'glutes', 'bodyweight'),
  // Adductors
  e('Adductor machine', 'adductors', 'machine'), e('Copenhagen plank', 'adductors', 'bodyweight'),
  e('Cable hip adduction', 'adductors', 'cable'), e('DB sumo squat', 'adductors', 'dumbbell'),
  e('Cossack squat', 'adductors', 'bodyweight'),
  // Calves
  e('Standing calf raise', 'calves', 'machine'), e('Seated calf raise', 'calves', 'plate-loaded'),
  e('Leg press calf raise', 'calves', 'plate-loaded'), e('Smith machine calf raise', 'calves', 'smith'),
  e('Barbell calf raise', 'calves', 'barbell'), e('Hack squat calf raise', 'calves', 'plate-loaded'),
  e('Donkey calf raise', 'calves', 'machine'), e('DB calf raise', 'calves', 'dumbbell'),
  e('Single leg calf raise', 'calves', 'bodyweight'), e('Tibialis raise', 'calves', 'bodyweight'),
  // Abs
  e('Machine ab crunch', 'abs', 'machine'), e('Cable ab crunch', 'abs', 'cable'), e('Ab crunch', 'abs', 'bodyweight'),
  e('Decline ab crunch', 'abs', 'bodyweight'), e('Lying ab crunch', 'abs', 'bodyweight'), e('Hanging leg raises', 'abs', 'bodyweight'),
  e('Ab wheel', 'abs', 'bodyweight'), e('Plank', 'abs', 'bodyweight'),
  e('Cable woodchop', 'abs', 'cable'), e('Pallof press', 'abs', 'cable'), e('Machine torso rotation', 'abs', 'machine'),
  e('DB side bend', 'abs', 'dumbbell'), e('Russian twist', 'abs', 'dumbbell'), e('Hanging knee raises', 'abs', 'bodyweight'),
  e('Reverse crunch', 'abs', 'bodyweight'), e('Bicycle crunch', 'abs', 'bodyweight'), e('Sit ups', 'abs', 'bodyweight'),
  e('V ups', 'abs', 'bodyweight'), e('Side plank', 'abs', 'bodyweight'), e('Dead bug', 'abs', 'bodyweight'),
  // Cardio (0.7.0): logged as segments with fields, not sets
  c('Treadmill', 'machine', ['time', 'speed', 'incline', 'dist', 'hr']), c('Outdoor run', 'bodyweight', ['time', 'dist', 'pace', 'hr']),
  c('Walk', 'bodyweight', ['time', 'dist', 'steps', 'hr']), c('Stationary bike', 'machine', ['time', 'res', 'dist', 'cadence', 'hr']),
  c('Outdoor ride', 'bodyweight', ['time', 'dist', 'speed', 'elev', 'hr']), c('Rower', 'machine', ['time', 'dist', 'split', 'strokes', 'hr']),
  c('Stairmaster', 'machine', ['time', 'level', 'floors', 'hr']), c('Elliptical', 'machine', ['time', 'res', 'incline', 'dist', 'hr']),
  c('Jump rope', 'bodyweight', ['time', 'jumps', 'hr']), c('Swim', 'bodyweight', ['time', 'dist', 'laps', 'hr']),
  c('Ski erg', 'machine', ['time', 'dist', 'split', 'hr']), c('Air bike', 'machine', ['time', 'cal', 'watts', 'hr']),
  c('Hike', 'bodyweight', ['time', 'dist', 'elev', 'hr']),
];

/** A built-in exercise's id: the same on every phone, so synced workouts point at the same exercise. Never change a name above. */
export const libraryId = (name: string) => `lib-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;

/** Other names people search for. Equipment and muscle are searched too, so "dumbbell curl" already finds DB curl. */
export const ALIASES: Record<string, string> = {
  RDL: 'romanian deadlift', 'DB RDL': 'romanian deadlift', 'Smith machine RDL': 'romanian deadlift', 'Single leg RDL': 'romanian deadlift',
  'Overhead press': 'ohp military press', 'Trap bar deadlift': 'hex bar', 'Chest fly': 'pec fly', 'Pec deck': 'pec fly', 'Ab wheel': 'rollout',
  'Cable push downs': 'tricep pushdown', 'Rope push downs': 'tricep pushdown', 'Single arm tricep push down': 'pushdown',
  'Skull crushers': 'lying tricep extension', 'Seated hamstring curl': 'leg curl', 'Lying hamstring curl': 'leg curl',
  'Single leg hamstring curl': 'leg curl', 'Standing hamstring curl': 'leg curl', 'Nordic curls': 'leg curl', 'Bulgarian split squat': 'rear foot elevated',
  'Supinated pulldowns': 'lat pulldown underhand', 'Neutral grip pulldowns': 'lat pulldown', 'Weighted hyperextensions': 'back extension',
  'Hip abduction machine': 'abductor', 'Seated lat row': 'cable row', 'Push ups': 'press ups', 'Glute ham raise': 'ghr', 'Goblet squat': 'kettlebell',
  Snatch: 'olympic weightlifting', 'Clean & Jerk': 'clean and jerk olympic weightlifting c&j',
  Treadmill: 'run jog', 'Outdoor run': 'jog running', 'Stationary bike': 'cycling spin exercise bike', 'Outdoor ride': 'cycling bike',
  Rower: 'rowing machine erg concept2', Stairmaster: 'stair climber stepmill', 'Air bike': 'assault bike echo fan bike',
  'Ski erg': 'skierg', 'Jump rope': 'skipping', Swim: 'swimming pool', Hike: 'hiking', Walk: 'walking',
};

export const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abs', 'cardio'];
export const EQUIPMENT: Equipment[] = ['barbell', 'smith', 'plate-loaded', 'machine', 'cable', 'dumbbell', 'bodyweight'];
