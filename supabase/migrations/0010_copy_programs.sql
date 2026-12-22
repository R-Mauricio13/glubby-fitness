-- Glubby Fitness: run once in the Supabase SQL editor, after 0009 (docs/SUPABASE.md).
-- Copying programs: people tick which of their programs show on their profile, and whoever sees one can copy it.
-- Nobody shows more than before: whoever had the program switch on keeps showing the program that's current now, without
-- its cues and swap lists until they save their choices again.

alter table public.programs add column source text; -- on a copy: whose it was, "@username". Only its owner sees it.

alter table public.profiles
  add column shared_programs text[] not null default '{}' check (cardinality(shared_programs) <= 20), -- program ids, in order
  add column program_details boolean not null default false; -- cues and swap lists too

update public.profiles p set shared_programs = array(
  select pr.id from public.programs pr where pr.user_id = p.id and pr.active = 1 and pr.deleted = 0 order by pr.updated_at desc limit 1)
where p.public_program;

-- Programs the admin took off someone's profile.
create table public.removed_programs (
  owner_id uuid not null references public.profiles (id) on delete cascade, program_id text not null,
  primary key (owner_id, program_id));
alter table public.removed_programs enable row level security;
revoke all on public.removed_programs from public, anon, authenticated;

alter table public.reports drop constraint reports_kind_check,
  add constraint reports_kind_check check (kind in ('comment', 'post', 'profile', 'program'));

/* ---------- helpers, not callable from the app ---------- */

-- May `viewer` (null without an account) see this program? Also whether it's shown at all, for its owner.
create function public.program_shows(viewer uuid, person_id uuid, program text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join public.programs pr on pr.user_id = p.id and pr.id = program and pr.deleted = 0
      where p.id = person_id and p.public_program and program = any (p.shared_programs))
    and not exists (select 1 from public.removed_programs r where r.owner_id = person_id and r.program_id = program)
    and (viewer is null or (not public.is_blocked(viewer, person_id)
      and not exists (select 1 from public.reports r where r.reporter = viewer and r.kind = 'program' and r.owner_id = person_id and r.session_id = program)))
$$;

-- An exercise as a copy needs it. Built-in ones nobody edited aren't on the server: the app knows them by id.
create function public.exercise_doc(person_id uuid, exercise text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', exercise, 'name', nullif(e.name, ''), 'muscle', e.muscle, 'equipment', e.equipment, 'uses_plates', e.uses_plates)
  from (select 1) one left join public.exercises e on e.user_id = person_id and e.id = exercise
  where coalesce(e.deleted, 0) = 0
$$;

-- A program as others see it. Never weights, machine notes or the program's notes.
create function public.program_doc(person_id uuid, program text, details boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', pr.id, 'name', pr.name, 'current', pr.active = 1, 'schedule', pr.schedule, 'weeks', pr.weeks, 'days', coalesce((
    select jsonb_agg(jsonb_build_object('name', d.name, 'weekday', d.weekday, 'exercises', coalesce((
      select jsonb_agg(x.doc || jsonb_build_object('scheme', pe.scheme) || case when details then jsonb_build_object(
          'cue', coalesce(e.cue, pe.cue),
          'swaps', (select coalesce(jsonb_agg(s.doc order by l.n), '[]')
            from jsonb_array_elements_text(case when pe.swaps like '[%' then pe.swaps::jsonb else '[]' end) with ordinality as l (id, n),
              lateral public.exercise_doc(person_id, l.id) as s (doc) where s.doc is not null))
        else '{}' end order by pe.position, pe.id)
      from public.program_exercises pe left join public.exercises e on e.user_id = pe.user_id and e.id = pe.exercise_id,
        lateral public.exercise_doc(person_id, pe.exercise_id) as x (doc)
      where pe.user_id = person_id and pe.day_id = d.id and pe.deleted = 0 and x.doc is not null), '[]')) order by d.position, d.id)
    from public.program_days d where d.user_id = person_id and d.program_id = pr.id and d.deleted = 0), '[]'))
  from public.programs pr where pr.user_id = person_id and pr.id = program and pr.deleted = 0
$$;

/* ---------- called by the app ---------- */

-- Saving with this one means agreeing to show cues and swap lists: the app says so next to the switch.
create function public.set_public_profile(highlights boolean, weighins boolean, program boolean, new_headline text, new_pins text[], new_programs text[])
returns void language sql security definer set search_path = '' as $$
  update public.profiles set public_highlights = highlights, public_weighins = weighins, public_program = program,
    headline = nullif(trim(new_headline), ''), pins = coalesce(new_pins[1:3], '{}'), shared_programs = coalesce(new_programs[1:20], '{}'), program_details = true
  where id = auth.uid()
$$;

-- 0.5.0 and older have only the switch: turning it on shows the program that's current then.
create or replace function public.set_public_profile(highlights boolean, weighins boolean, program boolean, new_headline text, new_pins text[])
returns void language sql security definer set search_path = '' as $$
  update public.profiles p set public_highlights = highlights, public_weighins = weighins, public_program = program,
    headline = nullif(trim(new_headline), ''), pins = coalesce(new_pins[1:3], '{}'),
    shared_programs = case when program and p.shared_programs = '{}' then array(
      select pr.id from public.programs pr where pr.user_id = p.id and pr.active = 1 and pr.deleted = 0 order by pr.updated_at desc limit 1) else p.shared_programs end
  where p.id = auth.uid()
$$;

-- As in 0008, with every program they chose. `mine` also returns which are ticked, whether cues and swap lists show, and
-- which ones the admin removed.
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
    'programs', case when p.public_program then (select coalesce(jsonb_agg(x.doc order by (x.doc ->> 'current')::boolean desc, x.n), '[]') from docs x) end,
    'shared', case when mine then to_jsonb(p.shared_programs) end,
    'details', case when mine then p.program_details end,
    'removed', case when mine then (select coalesce(jsonb_agg(r.program_id), '[]') from public.removed_programs r where r.owner_id = p.id) end)
  from public.profiles p, lateral (select coalesce(p.id = auth.uid(), false) as mine) m
  where p.handle = lower(trim(who)) and (auth.uid() is null or not public.is_blocked(auth.uid(), p.id))
$$;

-- As in 0008, plus programs (`post_id` holds the program's id).
create or replace function public.report(kind text, person_id uuid, post_id text, comment_id uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); seen jsonb; whose uuid := person_id;
begin
  if kind = 'comment' then
    select jsonb_build_object('body', c.body, 'post', p.name), c.user_id into seen, whose
      from public.comments c join public.posts p on p.user_id = c.owner_id and p.id = c.session_id
      where c.id = report.comment_id and public.can_see(me, c.owner_id) and not public.comments_are_off(c.owner_id, c.session_id);
  elsif kind = 'post' then
    select jsonb_build_object('name', p.name, 'caption', p.caption, 'photo', f.path) into seen from public.posts p
      left join public.post_photos f on f.owner_id = p.user_id and f.session_id = p.id
      where p.user_id = person_id and p.id = report.post_id and public.can_see(me, person_id);
  elsif kind = 'profile' then
    select jsonb_build_object('avatar', p.avatar, 'bio', p.bio, 'headline', case when p.public_highlights then p.headline end) into seen from public.profiles p
      where p.id = person_id and not public.is_blocked(me, person_id)
        and (p.avatar is not null or p.bio is not null or (p.public_highlights and p.headline is not null));
  elsif kind = 'program' then -- `post_id` is the program's id; what's kept is every piece of text a stranger could read
    select jsonb_build_object('name', d.doc -> 'name', 'words', (
      select coalesce(jsonb_agg(distinct w.word), '[]') from (
        select day ->> 'name' as word from jsonb_array_elements(d.doc -> 'days') day
        union all select x ->> 'name' from jsonb_path_query(d.doc, '$.days[*].exercises[*]') x
        union all select x ->> 'cue' from jsonb_path_query(d.doc, '$.days[*].exercises[*]') x
        union all select x ->> 'name' from jsonb_path_query(d.doc, '$.days[*].exercises[*].swaps[*]') x) w where w.word is not null)) into seen
      from (select public.program_doc(p.id, report.post_id, p.program_details) as doc from public.profiles p
        where p.id = person_id and public.program_shows(me, p.id, report.post_id)) d;
  end if;
  if seen is null or whose = me then raise exception 'Nothing to report' using errcode = 'P0002'; end if;
  insert into public.reports as r (reporter, kind, owner_id, session_id, comment_id, reason, shown)
    values (me, report.kind, whose, case when report.kind in ('post', 'program') then report.post_id end, case when report.kind = 'comment' then report.comment_id end, trim(report.reason), seen)
    on conflict on constraint one_report do update set reason = excluded.reason, shown = excluded.shown, created_at = now(), decided = null;
end $$;

create or replace function public.review(kind text, person_id uuid, post_id text, comment_id uuid, remove boolean) returns text language plpgsql security definer set search_path = '' as $$
declare file text; bios text[]; files text[]; headlines text[];
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if remove and kind = 'post' then
    insert into public.post_flags (owner_id, session_id, removed) values (person_id, post_id, true)
      on conflict (owner_id, session_id) do update set removed = true;
    delete from public.post_photos f where f.owner_id = review.person_id and f.session_id = review.post_id returning f.path into file;
  elsif remove and kind = 'profile' then
    -- Only what was reported: something they changed since stays.
    select array_agg(r.shown ->> 'avatar'), array_agg(r.shown ->> 'bio'), array_agg(r.shown ->> 'headline') into files, bios, headlines
      from public.reports r where r.kind = 'profile' and r.owner_id = person_id and r.decided is null;
    select p.avatar into file from public.profiles p where p.id = person_id and p.avatar = any (files);
    update public.profiles p set avatar = case when p.avatar = any (files) then null else p.avatar end,
      bio = case when p.bio = any (bios) then null else p.bio end,
      headline = case when p.headline = any (headlines) then null else p.headline end where p.id = person_id;
  elsif remove and kind = 'program' then -- off their profile for good; it stays on their phone
    insert into public.removed_programs (owner_id, program_id) values (person_id, post_id) on conflict do nothing;
  end if;
  update public.reports r set decided = case when remove then 'removed' else 'kept' end
    where r.decided is null and r.kind = review.kind and r.owner_id = review.person_id
      and r.session_id is not distinct from review.post_id and r.comment_id is not distinct from review.comment_id;
  if remove and kind = 'comment' then delete from public.comments c where c.id = review.comment_id; end if; -- takes its reports along
  return file;
end $$;

revoke execute on function public.program_shows(uuid, uuid, text), public.exercise_doc(uuid, text), public.program_doc(uuid, text, boolean),
  public.set_public_profile(boolean, boolean, boolean, text, text[], text[]) from public, anon, authenticated;
grant execute on function public.set_public_profile(boolean, boolean, boolean, text, text[], text[]) to authenticated;
