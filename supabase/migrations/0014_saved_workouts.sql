-- Glubby Fitness: run once in the Supabase SQL editor, after 0013 (docs/SUPABASE.md).
-- Saved workouts (phone database v11): single days kept on Train and started any time. They are program_days under the
-- fixed program_id 'saved', with no programs row, so everything that reads days through a program (profiles, copying,
-- program_doc) never sees them. The only new thing is where a saved workout came from ("@username" on a copied day).
-- sync_push (0012) and sync_pull (0001) read the table's columns as they are, so they need no change.
-- Older apps (0.6.0) keep working: they skip the column on rows they fetch, never list the days (they read days through
-- their program), and see a workout started from one as a quick workout. sync_push only changes the columns a phone sent,
-- so an older phone can't blank `source`.

alter table public.program_days add column source text;
