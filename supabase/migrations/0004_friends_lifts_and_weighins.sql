-- Glubby Fitness: friends' lifts, weigh-in sharing, and "better than last time" on posts. Run once in the Supabase SQL editor,
-- after 0003 (docs/SUPABASE.md).

-- Weigh-ins stay hidden until their owner switches this on; then approved followers see them, nobody else.
alter table public.profiles add column share_weighins boolean not null default false;
create index on public.session_exercises (user_id, exercise_id);

-- Every set that counts towards someone's lifts: from finished workouts, old and imported ones too, except where
-- "Share to feed" was off.
create view public.lift_sets as
  select s.user_id, s.id as session_id, s.finished_at, se.exercise_id, ss.weight, ss.reps
  from public.sessions s
  join public.session_exercises se on se.user_id = s.user_id and se.session_id = s.id and se.deleted = 0
  join public.session_sets ss on ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
  where s.deleted = 0 and s.share = 1 and s.finished_at is not null;
revoke all on public.lift_sets from public, anon, authenticated;

-- May `viewer` see the weigh-ins of `person_id`?
create function public.can_see_weighins(viewer uuid, person_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join public.follows f on f.followee = p.id and f.follower = viewer and f.accepted
    where p.id = person_id and p.share_weighins) and not public.is_blocked(viewer, person_id)
$$;

create function public.set_share_weighins(is_shared boolean) returns void language sql security definer set search_path = '' as $$
  update public.profiles set share_weighins = is_shared where id = auth.uid()
$$;

-- The exercises someone trained, latest first. As in the feed, the name is null for built-in ones nobody edited.
create function public.lifts(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.exercise_id, 'name', nullif(e.name, ''), 'n', x.n) order by x.last desc, x.exercise_id), '[]')
  from (select l.exercise_id, count(distinct l.session_id) as n, max(l.finished_at) as last from public.lift_sets l
    where l.user_id = person_id and public.can_see(auth.uid(), person_id) group by l.exercise_id) x
  left join public.exercises e on e.user_id = person_id and e.id = x.exercise_id
$$;

-- Their best set of one exercise in each workout, oldest first.
create function public.lift(person_id uuid, lift_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('t', x.finished_at, 'w', x.weight, 'r', x.reps) order by x.finished_at), '[]')
  from (select distinct on (l.session_id) l.session_id, l.finished_at, l.weight, l.reps from public.lift_sets l
    where l.user_id = person_id and l.exercise_id = lift_id and l.weight > 0 and public.can_see(auth.uid(), person_id)
    order by l.session_id, l.weight * (1 + l.reps / 30) desc, l.reps desc) x
$$;

create function public.weighins_of(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'ts', w.ts, 'weight', w.weight) order by w.ts), '[]') from public.weighins w
  where w.user_id = person_id and w.deleted = 0 and public.can_see_weighins(auth.uid(), person_id)
$$;

revoke execute on function public.can_see_weighins(uuid, uuid), public.set_share_weighins(boolean), public.lifts(uuid), public.lift(uuid, text),
  public.weighins_of(uuid) from public, anon, authenticated;
grant execute on function public.set_share_weighins(boolean), public.lifts(uuid), public.lift(uuid, text), public.weighins_of(uuid) to authenticated;

-- The same functions as before, now with their unit and whether you may see their weigh-ins (for yourself: whether you share them)...
create or replace function public.person(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select public.person_row(auth.uid(), person_id) || jsonb_build_object(
    'bio', (select p.bio from public.profiles p where p.id = person_id),
    'followers', (select count(*) from public.follows f where f.followee = person_id and f.accepted),
    'following', (select count(*) from public.follows f where f.follower = person_id and f.accepted),
    'sees', public.can_see(auth.uid(), person_id),
    'weighins', case when person_id = auth.uid() then (select p.share_weighins from public.profiles p where p.id = person_id)
      else public.can_see_weighins(auth.uid(), person_id) end,
    'unit', coalesce((select trim(both '"' from u.value) from public.settings u where u.user_id = person_id and u.id = 'unit'), 'lb'),
    'follows_me', exists (select 1 from public.follows f where f.follower = person_id and f.followee = auth.uid() and f.accepted))
  where not exists (select 1 from public.blocks b where b.blocker = person_id and b.blocked = auth.uid())
$$;

-- ...and posts with every set, and the best set from the last time they did each exercise.
create or replace function public.feed(older_than bigint default null, whose text default 'all', person_id uuid default null, how_many int default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as materialized (
    select p.* from public.posts p
    where p.finished_at < coalesce(older_than, (extract(epoch from now()) * 1000)::bigint + 300000)
      and case whose
        when 'person' then p.user_id = person_id
        else (whose = 'all' and p.user_id = auth.uid())
          or exists (select 1 from public.follows f where f.follower = auth.uid() and f.followee = p.user_id and f.accepted)
      end
      and public.can_see(auth.uid(), p.user_id)
    order by p.finished_at desc, p.id limit least(greatest(how_many, 1), 50))
  select jsonb_build_object(
    'more', (select count(*) from page) = least(greatest(how_many, 1), 50),
    'requests', (select count(*) from public.follows f where f.followee = auth.uid() and not f.accepted),
    'posts', coalesce((select jsonb_agg(jsonb_build_object(
      'user_id', x.user_id, 'id', x.id, 'handle', x.handle, 'avatar', (select pr.avatar from public.profiles pr where pr.id = x.user_id), 'name', x.name, 'block', x.block, 'week', x.week,
      'finished_at', x.finished_at, 'caption', x.caption,
      'program', (select nullif(g.name, '') from public.programs g where g.user_id = x.user_id and g.id = x.program_id),
      'unit', coalesce((select trim(both '"' from u.value) from public.settings u where u.user_id = x.user_id and u.id = 'unit'), 'lb'),
      'sets', coalesce(t.sets, 0), 'volume', coalesce(t.volume, 0), 'exercises', coalesce(t.exercises, '[]'),
      'kudos', (select count(*) from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id),
      'kudos_by_me', exists (select 1 from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id and k.user_id = auth.uid())
    ) order by x.finished_at desc, x.id)
    from page x left join lateral (
      select sum(d.sets) as sets, sum(d.volume) as volume,
        jsonb_agg(jsonb_build_object('id', se.exercise_id, 'name', nullif(e.name, ''), 'weight', d.best -> 0, 'reps', d.best -> 1, 'all', d.every, 'last', last.best) order by se.position, se.id) as exercises
      from public.session_exercises se
      left join public.exercises e on e.user_id = se.user_id and e.id = se.exercise_id
      join lateral (
        select count(*) as sets, sum(coalesce(ss.weight, 0) * ss.reps) as volume,
          (array_agg(jsonb_build_array(ss.weight, ss.reps) order by coalesce(ss.weight, 0) * (1 + ss.reps / 30) desc, ss.reps desc))[1] as best,
          jsonb_agg(jsonb_build_array(ss.weight, ss.reps) order by ss.set_index) as every
        from public.session_sets ss where ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
      ) d on d.sets > 0
      left join lateral ( -- the best set the last time they did this exercise
        select jsonb_build_object('t', l.finished_at, 'weight', l.weight, 'reps', l.reps) as best from public.lift_sets l
        where l.user_id = se.user_id and l.exercise_id = se.exercise_id and l.finished_at < x.finished_at
        order by l.finished_at desc, coalesce(l.weight, 0) * (1 + l.reps / 30) desc, l.reps desc limit 1
      ) last on true
      where se.user_id = x.user_id and se.session_id = x.id and se.deleted = 0
    ) t on true), '[]'))
$$;
