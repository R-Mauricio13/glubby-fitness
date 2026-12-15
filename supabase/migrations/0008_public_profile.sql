-- Glubby Fitness: run once in the Supabase SQL editor, after 0007 (docs/SUPABASE.md).
-- The profile link's public overview: what each person chooses to show to anyone with the link, no account needed.
-- Everything is off until they switch it on.

alter table public.profiles
  add column public_highlights boolean not null default false, -- the headline and pinned lifts
  add column public_weighins boolean not null default false,   -- the full weigh-in chart (separate from sharing with followers)
  add column public_program boolean not null default false,    -- the active program's days and exercises, no weights
  add column headline text check (char_length(headline) <= 80),
  add column pins text[] not null default '{}' check (cardinality(pins) <= 3); -- exercise ids, in order

create function public.set_public_profile(highlights boolean, weighins boolean, program boolean, new_headline text, new_pins text[])
returns void language sql security definer set search_path = '' as $$
  update public.profiles set public_highlights = highlights, public_weighins = weighins, public_program = program,
    headline = nullif(trim(new_headline), ''), pins = coalesce(new_pins[1:3], '{}')
  where id = auth.uid()
$$;

-- One person's public overview by username, or null. Works signed out (`anon`): the web page and signed-out app use it.
-- `mine` (your own, signed in) also returns the switches and the headline/pins while switched off, for the settings card.
-- Pinned lifts use the same workouts as friends' lifts (finished, Share to feed on): their best set in each workout, oldest first.
create function public.public_profile(who text) returns jsonb language sql stable security definer set search_path = '' as $$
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
    'program', case when p.public_program then (
      select jsonb_build_object('name', pr.name, 'days', coalesce((
        select jsonb_agg(jsonb_build_object('name', d.name, 'exercises', coalesce((
          select jsonb_agg(jsonb_build_object('id', pe.exercise_id, 'name', nullif(e.name, ''), 'scheme', pe.scheme) order by pe.position, pe.id)
          from public.program_exercises pe left join public.exercises e on e.user_id = pe.user_id and e.id = pe.exercise_id
          where pe.user_id = p.id and pe.day_id = d.id and pe.deleted = 0 and coalesce(e.deleted, 0) = 0), '[]')) order by d.position, d.id)
        from public.program_days d where d.user_id = p.id and d.program_id = pr.id and d.deleted = 0), '[]'))
      from public.programs pr where pr.user_id = p.id and pr.active = 1 and pr.deleted = 0
      order by pr.updated_at desc limit 1) end)
  from public.profiles p, lateral (select coalesce(p.id = auth.uid(), false) as mine) m
  where p.handle = lower(trim(who)) and (auth.uid() is null or not public.is_blocked(auth.uid(), p.id))
$$;

-- Reports on a profile now cover the headline too: the same two functions as in 0006, plus `headline`.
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
  end if;
  if seen is null or whose = me then raise exception 'Nothing to report' using errcode = 'P0002'; end if;
  insert into public.reports as r (reporter, kind, owner_id, session_id, comment_id, reason, shown)
    values (me, report.kind, whose, case when report.kind = 'post' then report.post_id end, case when report.kind = 'comment' then report.comment_id end, trim(report.reason), seen)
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
  end if;
  update public.reports r set decided = case when remove then 'removed' else 'kept' end
    where r.decided is null and r.kind = review.kind and r.owner_id = review.person_id
      and r.session_id is not distinct from review.post_id and r.comment_id is not distinct from review.comment_id;
  if remove and kind = 'comment' then delete from public.comments c where c.id = review.comment_id; end if; -- takes its reports along
  return file;
end $$;

revoke execute on function public.set_public_profile(boolean, boolean, boolean, text, text[]), public.public_profile(text) from public, anon, authenticated;
grant execute on function public.set_public_profile(boolean, boolean, boolean, text, text[]) to authenticated;
grant execute on function public.public_profile(text) to anon, authenticated;
