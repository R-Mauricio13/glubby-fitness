-- Glubby Fitness: run once in the Supabase SQL editor, after 0010 (docs/SUPABASE.md).
-- People choose who sees and copies the programs they tick: their followers, or anyone. Still off until they switch it on.
-- Whoever shows programs now keeps showing them to anyone; everyone else starts at followers.

alter table public.profiles add column programs_for text not null default 'followers' check (programs_for in ('followers', 'anyone'));
update public.profiles set programs_for = 'anyone' where public_program;

-- As in 0010, with who they're for. A follower is one they accepted (or anyone who follows, on an account that isn't private).
create or replace function public.program_shows(viewer uuid, person_id uuid, program text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join public.programs pr on pr.user_id = p.id and pr.id = program and pr.deleted = 0
      where p.id = person_id and p.public_program and program = any (p.shared_programs)
        and (p.programs_for = 'anyone' or viewer = person_id
          or exists (select 1 from public.follows f where f.follower = viewer and f.followee = person_id and f.accepted)))
    and not exists (select 1 from public.removed_programs r where r.owner_id = person_id and r.program_id = program)
    and (viewer is null or (not public.is_blocked(viewer, person_id)
      and not exists (select 1 from public.reports r where r.reporter = viewer and r.kind = 'program' and r.owner_id = person_id and r.session_id = program)))
$$;

-- As in 0010, plus `programs_for` on your own. `programs` is null when there's nothing this viewer may see.
create or replace function public.public_profile(who text) returns jsonb language sql stable security definer set search_path = '' as $$
  with docs as (
    select s.n, public.program_doc(p.id, s.id, p.program_details) as doc
    from public.profiles p, unnest(p.shared_programs) with ordinality as s (id, n)
    where p.handle = lower(trim(who)) and public.program_shows(auth.uid(), p.id, s.id))
  select jsonb_build_object(
    'id', p.id, 'handle', p.handle, 'private', p.private,
    'avatar', case when not public.hid(auth.uid(), p.id, 'avatar', p.avatar) then p.avatar end,
    'bio', case when not public.hid(auth.uid(), p.id, 'bio', p.bio) then p.bio end,
    'unit', coalesce((select trim(both '"' from u.value) from public.settings u where u.user_id = p.id and u.id = 'unit'), 'lb'),
    'mine', mine,
    'switches', case when mine then jsonb_build_object('highlights', p.public_highlights, 'weighins', p.public_weighins, 'program', p.public_program) end,
    'headline', case when (p.public_highlights or mine) and not public.hid(auth.uid(), p.id, 'headline', p.headline) then p.headline end,
    'pins', case when p.public_highlights or mine then (
      select coalesce(jsonb_agg(jsonb_build_object('id', pin.id, 'name', nullif(e.name, ''), 'series', (
        select coalesce(jsonb_agg(jsonb_build_object('t', x.finished_at, 'w', x.weight, 'r', x.reps) order by x.finished_at), '[]')
        from (select distinct on (l.session_id) l.session_id, l.finished_at, l.weight, l.reps from public.lift_sets l
          where l.user_id = p.id and l.exercise_id = pin.id and l.weight > 0
          order by l.session_id, l.weight * (1 + l.reps / 30.0) desc, l.reps desc) x)) order by pin.n), '[]')
      from unnest(p.pins) with ordinality as pin (id, n)
      left join public.exercises e on e.user_id = p.id and e.id = pin.id
      where coalesce(e.deleted, 0) = 0) end, -- built-in exercises never edited aren't on the server: the app names them by id
    'weighins', case when p.public_weighins then (
      select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'ts', w.ts, 'weight', w.weight) order by w.ts), '[]')
      from public.weighins w where w.user_id = p.id and w.deleted = 0) end,
    -- 0.5.0 and older read only this one: the current program, when it's shown.
    'program', (select jsonb_build_object('name', x.doc -> 'name', 'days', x.doc -> 'days') from docs x where (x.doc ->> 'current')::boolean limit 1),
    'programs', case when p.public_program then (select jsonb_agg(x.doc order by (x.doc ->> 'current')::boolean desc, x.n) from docs x) end,
    'shared', case when mine then to_jsonb(p.shared_programs) end,
    'details', case when mine then p.program_details end,
    'programs_for', case when mine then p.programs_for end,
    'removed', case when mine then (select coalesce(jsonb_agg(r.program_id), '[]') from public.removed_programs r where r.owner_id = p.id) end)
  from public.profiles p, lateral (select coalesce(p.id = auth.uid(), false) as mine) m
  where p.handle = lower(trim(who)) and (auth.uid() is null or not public.is_blocked(auth.uid(), p.id))
$$;

create function public.set_public_profile(highlights boolean, weighins boolean, program boolean, new_headline text, new_pins text[], new_programs text[], programs_to text)
returns void language sql security definer set search_path = '' as $$
  select public.set_public_profile(highlights, weighins, program, new_headline, new_pins, new_programs);
  update public.profiles set programs_for = programs_to where id = auth.uid();
$$;
revoke execute on function public.set_public_profile(boolean, boolean, boolean, text, text[], text[], text) from public, anon;
grant execute on function public.set_public_profile(boolean, boolean, boolean, text, text[], text[], text) to authenticated;
