-- Glubby Fitness: run once in the Supabase SQL editor, after 0011 (docs/SUPABASE.md).
-- Machines inside an exercise ("Leg press" → "Cybex"), phone database v9: a synced table, and the machine each exercise in a
-- workout was done on. Posts say "Leg press · Cybex" and compare with last time on that machine; friends' lifts are per
-- machine. Copied programs never bring machines: program_doc doesn't read them.
-- Older apps (0.5.0) keep working: they skip the new table and column, read only the fields they know, and sync_push no
-- longer blanks columns a phone didn't send, so an older phone editing a workout leaves its machine alone.

create table public.machines (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  exercise_id text not null, name text not null, note text, plate_setup text,
  unit text, -- reserved: a unit per machine
  position int not null,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create index on public.machines (user_id, seq);
alter table public.machines enable row level security;
revoke all on public.machines from anon, authenticated;
grant select on public.machines to authenticated;
create policy "own rows: read" on public.machines for select to authenticated using (user_id = (select auth.uid()));

alter table public.session_exercises add column machine_id text; -- null: none (and every workout from before machines)

create or replace function public.sync_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['exercises', 'machines', 'programs', 'program_days', 'program_exercises', 'sessions', 'session_exercises', 'session_sets', 'weighins', 'settings']
$$;

-- As in 0001, but a row that's already on the server only changes in the columns the phone sent: an app from before a
-- column existed (0.5.0 has no machine_id, nor programs.source) can't blank it.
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
        coalesce(string_agg(format(', %1$I = excluded.%1$I', attname), '') filter (where attname <> 'id' and attname = any (sent)), '')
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

-- As in 0004, plus the machine (a new last column, as a view allows).
create or replace view public.lift_sets as
  select s.user_id, s.id as session_id, s.finished_at, se.exercise_id, ss.weight, ss.reps, se.machine_id
  from public.sessions s
  join public.session_exercises se on se.user_id = s.user_id and se.session_id = s.id and se.deleted = 0
  join public.session_sets ss on ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
  where s.deleted = 0 and s.share = 1 and s.finished_at is not null;
revoke all on public.lift_sets from public, anon, authenticated;

-- As in 0004, plus `machines`: how often each machine was used (`id` null: without one). `n` stays the exercise's total,
-- which is all 0.5.0 reads.
create or replace function public.lifts(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.exercise_id, 'name', nullif(e.name, ''), 'n', x.n, 'machines', (
      select jsonb_agg(jsonb_build_object('id', g.machine_id, 'name', nullif(m.name, ''), 'n', g.n) order by g.last desc, g.machine_id)
      from (select l.machine_id, count(distinct l.session_id) as n, max(l.finished_at) as last from public.lift_sets l
        where l.user_id = person_id and l.exercise_id = x.exercise_id group by l.machine_id) g
      left join public.machines m on m.user_id = person_id and m.id = g.machine_id)) order by x.last desc, x.exercise_id), '[]')
  from (select l.exercise_id, count(distinct l.session_id) as n, max(l.finished_at) as last from public.lift_sets l
    where l.user_id = person_id and public.can_see(auth.uid(), person_id) group by l.exercise_id) x
  left join public.exercises e on e.user_id = person_id and e.id = x.exercise_id
$$;

-- Like `lift` (which 0.5.0 keeps using, every machine together), for one machine; `machine` null: workouts without one.
create function public.machine_lift(person_id uuid, lift_id text, machine text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('t', x.finished_at, 'w', x.weight, 'r', x.reps) order by x.finished_at), '[]')
  from (select distinct on (l.session_id) l.session_id, l.finished_at, l.weight, l.reps from public.lift_sets l
    where l.user_id = person_id and l.exercise_id = lift_id and l.machine_id is not distinct from machine and l.weight > 0
      and public.can_see(auth.uid(), person_id)
    order by l.session_id, l.weight * (1 + l.reps / 30) desc, l.reps desc) x
$$;
revoke execute on function public.machine_lift(uuid, text, text) from public, anon, authenticated;
grant execute on function public.machine_lift(uuid, text, text) to authenticated;

-- As in 0006, with each exercise's machine (`machine_id`, `machine`: its name) and last time on that machine.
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
      'unit', coalesce((select trim(both '"' from u.value) from public.settings u where u.user_id = x.user_id and u.id = 'unit'), 'lb'),
      'sets', coalesce(t.sets, 0), 'volume', coalesce(t.volume, 0), 'exercises', coalesce(t.exercises, '[]'),
      'kudos', (select count(*) from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id),
      'kudos_by_me', exists (select 1 from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id and k.user_id = auth.uid()),
      'comments', (select count(*) from public.comments_for(auth.uid(), x.user_id, x.id)),
      'comments_off', public.comments_are_off(x.user_id, x.id),
      'photo', (select jsonb_build_object('path', f.path, 'w', f.width, 'h', f.height) from public.post_photos f where f.owner_id = x.user_id and f.session_id = x.id)
    ) order by x.finished_at desc, x.id)
    from page x left join lateral (
      select sum(d.sets) as sets, sum(d.volume) as volume,
        jsonb_agg(jsonb_build_object('id', se.exercise_id, 'name', nullif(e.name, ''), 'machine_id', se.machine_id, 'machine', nullif(m.name, ''),
          'weight', d.best -> 0, 'reps', d.best -> 1, 'all', d.every, 'last', last.best) order by se.position, se.id) as exercises
      from public.session_exercises se
      left join public.exercises e on e.user_id = se.user_id and e.id = se.exercise_id
      left join public.machines m on m.user_id = se.user_id and m.id = se.machine_id
      join lateral (
        select count(*) as sets, sum(coalesce(ss.weight, 0) * ss.reps) as volume,
          (array_agg(jsonb_build_array(ss.weight, ss.reps) order by coalesce(ss.weight, 0) * (1 + ss.reps / 30) desc, ss.reps desc))[1] as best,
          jsonb_agg(jsonb_build_array(ss.weight, ss.reps) order by ss.set_index) as every
        from public.session_sets ss where ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
      ) d on d.sets > 0
      left join lateral ( -- the best set the last time they did this exercise on this machine
        select jsonb_build_object('t', l.finished_at, 'weight', l.weight, 'reps', l.reps) as best from public.lift_sets l
        where l.user_id = se.user_id and l.exercise_id = se.exercise_id and l.machine_id is not distinct from se.machine_id and l.finished_at < x.finished_at
        order by l.finished_at desc, coalesce(l.weight, 0) * (1 + l.reps / 30) desc, l.reps desc limit 1
      ) last on true
      where se.user_id = x.user_id and se.session_id = x.id and se.deleted = 0
    ) t on true), '[]'))
$$;
