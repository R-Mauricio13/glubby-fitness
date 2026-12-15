-- Glubby Fitness: run once in the Supabase SQL editor, after 0006 (docs/SUPABASE.md).
-- Swap lists per program slot and a note per exercise in a workout (phone database v6).
-- sync_push and sync_pull read each table's columns as they run, so the new columns sync without changing them.
-- The feed and friends' lifts name their columns, so a workout's notes are never shown to anyone else.
alter table public.program_exercises add column swaps text; -- JSON list of exercise ids
alter table public.session_exercises add column note text;
