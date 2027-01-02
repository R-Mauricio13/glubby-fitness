-- Glubby Fitness: run once in the Supabase SQL editor, after 0013 (docs/SUPABASE.md). It needs 0012 and 0013: it replaces
-- their lift_sets and feed, keeping machines and units. It doesn't need 0014 (saved workouts), and either can run first.
-- Cardio (PRD "Cardio"). A cardio segment is a set with weight and reps empty and its numbers in `data` (JSON text:
-- {"du": "mi" | "km", "v": {"time": 1800, "dist": 3.1, ...}}); a cardio exercise's fields are `exercises.cardio` (JSON text).
-- sync_push and sync_pull need no change: they take every column of the table, and 0013's sync_push only writes the
-- columns a phone sends, so an older app (0.6.0, which doesn't know these columns) editing a row leaves them as they are.
-- Older apps see segments as empty sets: the lifting numbers here (reps > 0) already leave them out, and from now on
-- every one of them also skips rows with `data`.

alter table public.session_sets add column data text check (data is null or length(data) <= 4000);
alter table public.exercises add column cardio text check (cardio is null or length(cardio) <= 4000);

-- As in 0013 (machine, owner's lifting unit), without cardio segments.
create or replace view public.lift_sets as
  select s.user_id, s.id as session_id, s.finished_at, se.exercise_id, public.in_unit(ss.weight, ss.unit, public.unit_of(s.user_id)) as weight, ss.reps, se.machine_id
  from public.sessions s
  join public.session_exercises se on se.user_id = s.user_id and se.session_id = s.id and se.deleted = 0
  join public.session_sets ss on ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0 and ss.data is null
  where s.deleted = 0 and s.share = 1 and s.finished_at is not null;
revoke all on public.lift_sets from public, anon, authenticated;

-- As in 0013, plus each post's `cardio`: every cardio exercise with logged segments, with its fields (`fields`, the
-- owner's `exercises.cardio`, null for the defaults) and its segments' `data` as the phone stored it (`segs`, at most 50).
-- The app works out the totals, in the viewer's units, and checks every number (lib/cardio.ts). `pos` on each exercise
-- and cardio entry puts them back in workout order. Older apps ignore both; lifting sets, volume and "last time" leave
-- segments out.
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
      'cardio', coalesce(c.cardio, '[]'),
      'kudos', (select count(*) from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id),
      'kudos_by_me', exists (select 1 from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id and k.user_id = auth.uid()),
      'comments', (select count(*) from public.comments_for(auth.uid(), x.user_id, x.id)),
      'comments_off', public.comments_are_off(x.user_id, x.id),
      'photo', (select jsonb_build_object('path', f.path, 'w', f.width, 'h', f.height) from public.post_photos f where f.owner_id = x.user_id and f.session_id = x.id)
    ) order by x.finished_at desc, x.id)
    from page x cross join lateral (select public.unit_of(x.user_id) as u) own left join lateral (
      select sum(d.sets) as sets, sum(d.volume) as volume,
        jsonb_agg(jsonb_build_object('id', se.exercise_id, 'name', nullif(e.name, ''), 'machine_id', se.machine_id, 'machine', nullif(m.name, ''),
          'weight', d.best -> 0, 'reps', d.best -> 1, 'all', d.every, 'last', last.best, 'pos', se.position) order by se.position, se.id) as exercises
      from public.session_exercises se
      left join public.exercises e on e.user_id = se.user_id and e.id = se.exercise_id
      left join public.machines m on m.user_id = se.user_id and m.id = se.machine_id
      join lateral (
        select count(*) as sets, sum(coalesce(cw.weight, 0) * ss.reps) as volume,
          (array_agg(jsonb_build_array(cw.weight, ss.reps) order by coalesce(cw.weight, 0) * (1 + ss.reps / 30) desc, ss.reps desc))[1] as best,
          jsonb_agg(jsonb_build_array(cw.weight, ss.reps) order by ss.set_index) as every
        from public.session_sets ss cross join lateral (select public.in_unit(ss.weight, ss.unit, own.u) as weight) cw
        where ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0 and ss.data is null
      ) d on d.sets > 0
      left join lateral ( -- the best set the last time they did this exercise on this machine
        select jsonb_build_object('t', l.finished_at, 'weight', l.weight, 'reps', l.reps) as best from public.lift_sets l
        where l.user_id = se.user_id and l.exercise_id = se.exercise_id and l.machine_id is not distinct from se.machine_id and l.finished_at < x.finished_at
        order by l.finished_at desc, coalesce(l.weight, 0) * (1 + l.reps / 30) desc, l.reps desc limit 1
      ) last on true
      where se.user_id = x.user_id and se.session_id = x.id and se.deleted = 0
    ) t on true left join lateral (
      select jsonb_agg(jsonb_build_object('id', se.exercise_id, 'name', nullif(e.name, ''), 'machine_id', se.machine_id, 'machine', nullif(m.name, ''),
          'fields', e.cardio, 'segs', g.segs, 'pos', se.position) order by se.position, se.id) as cardio
      from public.session_exercises se
      left join public.exercises e on e.user_id = se.user_id and e.id = se.exercise_id
      left join public.machines m on m.user_id = se.user_id and m.id = se.machine_id
      join lateral (
        select jsonb_agg(z.data order by z.set_index) as segs from (
          select ss.data, ss.set_index from public.session_sets ss
          where ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.data is not null
          order by ss.set_index limit 50) z
      ) g on g.segs is not null
      where se.user_id = x.user_id and se.session_id = x.id and se.deleted = 0
    ) c on true), '[]'))
$$;
