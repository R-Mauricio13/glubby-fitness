-- Glubby Fitness: run once in the Supabase SQL editor, after 0012 (docs/SUPABASE.md). It needs 0012: it replaces its
-- sync_push, lift_sets and feed, keeping the machines.
-- Units per kind (PRD "Units"). Every set and weigh-in remembers the unit it was typed in, and an exercise can have its own
-- lifting unit. Rows from before get the one unit their owner had ('unit' setting), written down now.
-- What others see stays in the owner's lifting unit ('unit', which the app keeps equal to its lifting setting), converted
-- from each set's and weigh-in's own unit: older apps (0.5.0) show those numbers with that label as before, and newer ones
-- convert them to the viewer's units on the phone.
-- Settings `body_unit` and `lift_unit` need nothing here: settings rows take any name.

alter table public.session_sets add column unit text check (unit in ('lb', 'kg'));
alter table public.weighins add column unit text check (unit in ('lb', 'kg'));
alter table public.exercises add column unit text check (unit in ('lb', 'kg', '')); -- null or '' = the lifting setting

/* ---------- helpers, not callable from the app ---------- */

-- Someone's lifting unit, as older apps know it: their 'unit' setting (a JSON string), lb without one.
create function public.unit_of(person_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when trim(both '"' from s.value) = 'kg' then 'kg' else 'lb' end
    from public.settings s where s.user_id = person_id and s.id = 'unit'), 'lb')
$$;

-- Their body-weight unit, for the profile page: 'body_unit', else the one unit from before.
create function public.body_unit_of(person_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case trim(both '"' from s.value) when 'kg' then 'kg' when 'lb' then 'lb' end
    from public.settings s where s.user_id = person_id and s.id = 'body_unit'), public.unit_of(person_id))
$$;

-- A weight in another unit. Unknown units (null) are left as they are.
create function public.in_unit(w double precision, from_unit text, to_unit text) returns double precision language sql immutable set search_path = '' as $$
  select case when w is null or from_unit is null or from_unit = to_unit then w
    when to_unit = 'kg' then w * 0.45359237 else w / 0.45359237 end
$$;

update public.session_sets ss set unit = public.unit_of(ss.user_id) where ss.unit is null;
update public.weighins w set unit = public.unit_of(w.user_id) where w.unit is null;

-- An older app sends sets and weigh-ins without `unit` (sync_push then has null for it). One whose weight didn't change
-- keeps the unit it has; a new or changed weight was typed in what that app shows, the 'unit' setting. Before insert,
-- because sync_push's upsert takes `excluded` (the row after this trigger) for the update.
create function public.fill_unit() returns trigger language plpgsql set search_path = '' as $$
declare was_unit text; was_weight double precision; was boolean := false;
begin
  if new.unit is not null then return new; end if;
  execute format('select unit, weight, true from public.%I where user_id = $1 and id = $2', tg_table_name)
    into was_unit, was_weight, was using new.user_id, new.id;
  new.unit := case when was and new.weight is not distinct from was_weight and was_unit is not null then was_unit else public.unit_of(new.user_id) end;
  return new;
end $$;
create trigger fill_unit before insert on public.session_sets for each row execute function public.fill_unit();
create trigger fill_unit before insert on public.weighins for each row execute function public.fill_unit();

-- The same for an exercise's own unit: an older app editing a note doesn't clear it. (Clearing it sends '', not null.)
create function public.keep_exercise_unit() returns trigger language plpgsql set search_path = '' as $$
declare was_unit text;
begin
  if new.unit is not null then return new; end if;
  select e.unit into was_unit from public.exercises e where e.user_id = new.user_id and e.id = new.id;
  new.unit := was_unit;
  return new;
end $$;
create trigger keep_exercise_unit before insert on public.exercises for each row execute function public.keep_exercise_unit();

-- As in 0012, but `unit` is always written, sent or not: for an older app it is what the triggers above filled in (a changed
-- weight takes the 'unit' setting), where 0012 alone would keep the old unit.
create or replace function public.sync_push(changes jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  latest bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint + 300000; -- a phone with its clock ahead can't win forever
  t text; cols text; sets text; sent text[]; rows jsonb; newer jsonb; result jsonb := '{}';
begin
  if me is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  -- One push at a time per person: otherwise a later seq could become visible before an earlier one and be skipped.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  foreach t in array public.sync_tables() loop
    rows := changes -> t;
    if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 then continue; end if;
    if jsonb_array_length(rows) > 1000 then raise exception 'Too many rows at once'; end if;
    sent := array(select distinct k from jsonb_array_elements(rows) r, lateral jsonb_object_keys(case when jsonb_typeof(r) = 'object' then r else '{}' end) k);
    select string_agg(quote_ident(attname), ', '),
        coalesce(string_agg(format(', %1$I = excluded.%1$I', attname), '') filter (where attname <> 'id' and (attname = any (sent) or attname = 'unit')), '')
      into cols, sets from pg_catalog.pg_attribute
      where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attname not in ('user_id', 'seq', 'updated_at');
    execute format(
      'insert into public.%1$I as old (user_id, seq, updated_at, %2$s)
         select $1, nextval(''public.sync_seq''), least(updated_at, $3), %2$s from jsonb_populate_recordset(null::public.%1$I, $2)
       on conflict (user_id, id) do update set seq = excluded.seq, updated_at = excluded.updated_at%3$s
         where excluded.updated_at >= old.updated_at', t, cols, sets) using me, rows, latest;
    execute format(
      'select jsonb_agg(to_jsonb(s) - ''user_id'' - ''seq'') from public.%1$I s
         join jsonb_populate_recordset(null::public.%1$I, $2) c on c.id = s.id
       where s.user_id = $1 and s.updated_at > least(c.updated_at, $3)', t) into newer using me, rows, latest;
    if newer is not null then result := result || jsonb_build_object(t, newer); end if;
  end loop;
  return result;
end $$;

revoke execute on function public.unit_of(uuid), public.body_unit_of(uuid), public.in_unit(double precision, text, text),
  public.fill_unit(), public.keep_exercise_unit() from public, anon, authenticated;

/* ---------- what others see, in the owner's lifting unit ---------- */

-- As in 0012 (with the machine), with each set's weight in its owner's lifting unit. lifts(), lift(), machine_lift(), the
-- pins in public_profile() and the feed's "last time" read it, so they follow without a change.
create or replace view public.lift_sets as
  select s.user_id, s.id as session_id, s.finished_at, se.exercise_id, public.in_unit(ss.weight, ss.unit, public.unit_of(s.user_id)) as weight, ss.reps, se.machine_id
  from public.sessions s
  join public.session_exercises se on se.user_id = s.user_id and se.session_id = s.id and se.deleted = 0
  join public.session_sets ss on ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
  where s.deleted = 0 and s.share = 1 and s.finished_at is not null;
revoke all on public.lift_sets from public, anon, authenticated;

-- As in 0012 (each exercise's machine, last time on that machine), with every set (best, all, volume) in the owner's
-- lifting unit, which is `unit`.
create or replace function public.feed(older_than bigint default null, whose text default 'all', person_id uuid default null, how_many int default 20, only_post text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as materialized (
    select p.* from public.posts p
    where p.finished_at < coalesce(older_than, (extract(epoch from now()) * 1000)::bigint + 300000)
      and case whose
        when 'person' then p.user_id = person_id
        when 'post' then p.user_id = person_id and p.id = only_post
        else (whose = 'all' and p.user_id = auth.uid())
          or exists (select 1 from public.follows f where f.follower = auth.uid() and f.followee = p.user_id and f.accepted)
      end
      and public.can_see(auth.uid(), p.user_id)
      and not exists (select 1 from public.reports r where r.reporter = auth.uid() and r.kind = 'post' and r.owner_id = p.user_id and r.session_id = p.id)
    order by p.finished_at desc, p.id limit least(greatest(how_many, 1), 50))
  select jsonb_build_object(
    'more', (select count(*) from page) = least(greatest(how_many, 1), 50),
    'requests', (select count(*) from public.follows f where f.followee = auth.uid() and not f.accepted),
    'posts', coalesce((select jsonb_agg(jsonb_build_object(
      'user_id', x.user_id, 'id', x.id, 'handle', x.handle, 'avatar', public.person_row(auth.uid(), x.user_id) -> 'avatar', 'name', x.name, 'block', x.block, 'week', x.week,
      'finished_at', x.finished_at, 'caption', x.caption,
      'program', (select nullif(g.name, '') from public.programs g where g.user_id = x.user_id and g.id = x.program_id),
      'unit', own.u,
      'sets', coalesce(t.sets, 0), 'volume', coalesce(t.volume, 0), 'exercises', coalesce(t.exercises, '[]'),
      'kudos', (select count(*) from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id),
      'kudos_by_me', exists (select 1 from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id and k.user_id = auth.uid()),
      'comments', (select count(*) from public.comments_for(auth.uid(), x.user_id, x.id)),
      'comments_off', public.comments_are_off(x.user_id, x.id),
      'photo', (select jsonb_build_object('path', f.path, 'w', f.width, 'h', f.height) from public.post_photos f where f.owner_id = x.user_id and f.session_id = x.id)
    ) order by x.finished_at desc, x.id)
    from page x cross join lateral (select public.unit_of(x.user_id) as u) own left join lateral (
      select sum(d.sets) as sets, sum(d.volume) as volume,
        jsonb_agg(jsonb_build_object('id', se.exercise_id, 'name', nullif(e.name, ''), 'machine_id', se.machine_id, 'machine', nullif(m.name, ''),
          'weight', d.best -> 0, 'reps', d.best -> 1, 'all', d.every, 'last', last.best) order by se.position, se.id) as exercises
      from public.session_exercises se
      left join public.exercises e on e.user_id = se.user_id and e.id = se.exercise_id
      left join public.machines m on m.user_id = se.user_id and m.id = se.machine_id
      join lateral (
        select count(*) as sets, sum(coalesce(cw.weight, 0) * ss.reps) as volume,
          (array_agg(jsonb_build_array(cw.weight, ss.reps) order by coalesce(cw.weight, 0) * (1 + ss.reps / 30) desc, ss.reps desc))[1] as best,
          jsonb_agg(jsonb_build_array(cw.weight, ss.reps) order by ss.set_index) as every
        from public.session_sets ss cross join lateral (select public.in_unit(ss.weight, ss.unit, own.u) as weight) cw
        where ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
      ) d on d.sets > 0
      left join lateral ( -- the best set the last time they did this exercise on this machine
        select jsonb_build_object('t', l.finished_at, 'weight', l.weight, 'reps', l.reps) as best from public.lift_sets l
        where l.user_id = se.user_id and l.exercise_id = se.exercise_id and l.machine_id is not distinct from se.machine_id and l.finished_at < x.finished_at
        order by l.finished_at desc, coalesce(l.weight, 0) * (1 + l.reps / 30) desc, l.reps desc limit 1
      ) last on true
      where se.user_id = x.user_id and se.session_id = x.id and se.deleted = 0
    ) t on true), '[]'))
$$;

-- As in 0004, in the owner's lifting unit (the `unit` that person() sends).
create or replace function public.weighins_of(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'ts', w.ts, 'weight', public.in_unit(w.weight, w.unit, public.unit_of(person_id))) order by w.ts), '[]')
  from public.weighins w
  where w.user_id = person_id and w.deleted = 0 and public.can_see_weighins(auth.uid(), person_id)
$$;

-- As in 0011, with weigh-ins in the owner's lifting unit (`unit`) and their body-weight unit (`body_unit`) for the web page.
-- The pins come from lift_sets, already in `unit`.
create or replace function public.public_profile(who text) returns jsonb language sql stable security definer set search_path = '' as $$
  with docs as (
    select s.n, public.program_doc(p.id, s.id, p.program_details) as doc
    from public.profiles p, unnest(p.shared_programs) with ordinality as s (id, n)
    where p.handle = lower(trim(who)) and public.program_shows(auth.uid(), p.id, s.id))
  select jsonb_build_object(
    'id', p.id, 'handle', p.handle, 'private', p.private,
    'avatar', case when not public.hid(auth.uid(), p.id, 'avatar', p.avatar) then p.avatar end,
    'bio', case when not public.hid(auth.uid(), p.id, 'bio', p.bio) then p.bio end,
    'unit', public.unit_of(p.id),
    'body_unit', public.body_unit_of(p.id),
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
      select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'ts', w.ts, 'weight', public.in_unit(w.weight, w.unit, public.unit_of(p.id))) order by w.ts), '[]')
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
