-- Glubby Fitness: comments, reports with a review list for the admin, and activity. Run once in the Supabase SQL editor,
-- after 0004 (docs/SUPABASE.md). Afterwards make yourself the admin, with your own username:
--   update public.profiles set admin = true where handle = 'your_username';

alter table public.profiles
  add column admin boolean not null default false, -- can't be changed from the app
  add column activity_seen timestamptz not null default now();

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, session_id text not null, -- the post
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500), created_at timestamptz not null default clock_timestamp(),
  foreign key (owner_id, session_id) references public.sessions (user_id, id) on delete cascade);
create index on public.comments (owner_id, session_id, created_at);
create index on public.comments (user_id, created_at);

-- What's decided about a post besides the workout itself: comments off (by its owner), removed (by the admin).
create table public.post_flags (
  owner_id uuid not null, session_id text not null,
  comments_off boolean not null default false, removed boolean not null default false,
  primary key (owner_id, session_id),
  foreign key (owner_id, session_id) references public.sessions (user_id, id) on delete cascade);

-- `owner_id`: whose comment, post or profile it is. `shown`: what it said when it was reported. `decided` is null until reviewed.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('comment', 'post', 'profile')),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  session_id text, comment_id uuid references public.comments (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 200), shown jsonb not null,
  created_at timestamptz not null default now(), decided text check (decided in ('kept', 'removed')),
  constraint one_report unique nulls not distinct (reporter, kind, owner_id, session_id, comment_id));
create index on public.reports (owner_id);

alter table public.comments enable row level security;
alter table public.post_flags enable row level security;
alter table public.reports enable row level security;
revoke all on public.comments, public.post_flags, public.reports from public, anon, authenticated;

-- As before, minus posts the admin removed.
create or replace view public.posts as
  select s.user_id, s.id, p.handle, s.name, s.block, s.week, s.program_id, s.finished_at, s.caption
  from public.sessions s join public.profiles p on p.id = s.user_id
  where s.deleted = 0 and s.share = 1 and s.finished_at > s.started_at and s.finished_at >= p.posts_from
    and not exists (select 1 from public.post_flags f where f.owner_id = s.user_id and f.session_id = s.id and f.removed);

/* ---------- helpers, not callable from the app (except is_admin) ---------- */

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and admin)
$$;

-- Did `viewer` report this photo or bio? A new one shows again.
create function public.hid(viewer uuid, person_id uuid, what text, now_is text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.reports r where r.reporter = viewer and r.kind = 'profile' and r.owner_id = person_id and r.shown ->> what = now_is)
$$;

create function public.comments_are_off(post_owner uuid, post_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post_flags f where f.owner_id = post_owner and f.session_id = post_id and f.comments_off)
$$;

-- The comments `viewer` gets to see on a post they can see: not from people either of them blocked, nor ones they reported.
create function public.comments_for(viewer uuid, post_owner uuid, post_id text) returns setof public.comments language sql stable security definer set search_path = '' as $$
  select c.* from public.comments c
  where c.owner_id = post_owner and c.session_id = post_id and not public.comments_are_off(post_owner, post_id)
    and not public.is_blocked(viewer, c.user_id)
    and not exists (select 1 from public.reports r where r.reporter = viewer and r.comment_id = c.id)
$$;

create function public.can_see_post(viewer uuid, post_owner uuid, post_id text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_see(viewer, post_owner) and exists (select 1 from public.posts p where p.user_id = post_owner and p.id = post_id)
$$;

/* ---------- comments ---------- */

-- Newest first: [{"id", "body", "at", "by": person}]
create function public.comments_on(post_owner uuid, post_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'at', (extract(epoch from c.created_at) * 1000)::bigint,
    'by', public.person_row(auth.uid(), c.user_id)) order by c.created_at desc), '[]')
  from (select * from public.comments_for(auth.uid(), post_owner, post_id) x where public.can_see_post(auth.uid(), post_owner, post_id)
    order by x.created_at desc limit 200) c
$$;

create function public.add_comment(post_owner uuid, post_id text, body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see_post(auth.uid(), post_owner, post_id) or public.comments_are_off(post_owner, post_id) then
    raise exception 'No such post' using errcode = 'P0002';
  end if;
  if (select count(*) from public.comments c where c.user_id = auth.uid() and c.created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'Too many comments' using errcode = '54000';
  end if;
  insert into public.comments (owner_id, session_id, user_id, body) values (post_owner, post_id, auth.uid(), trim(add_comment.body));
end $$;

-- Your own comment, or any comment on your own post.
create function public.delete_comment(comment_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.comments c where c.id = delete_comment.comment_id and auth.uid() in (c.user_id, c.owner_id)
$$;

create function public.set_comments_off(post_id text, is_off boolean) returns void language sql security definer set search_path = '' as $$
  insert into public.post_flags (owner_id, session_id, comments_off) select p.user_id, p.id, is_off from public.posts p where p.user_id = auth.uid() and p.id = post_id
  on conflict (owner_id, session_id) do update set comments_off = excluded.comments_off
$$;

/* ---------- activity ---------- */

-- What others did: kudos and comments on your posts, comments after yours on someone else's, new followers and requests.
create function public.activity_rows(me uuid) returns table (kind text, at timestamptz, who uuid, post_owner uuid, post_id text, post_name text, body text)
language sql stable security definer set search_path = '' as $$
  select x.* from (
    select 'kudos'::text, k.created_at, k.user_id, p.user_id, p.id, p.name, null::text
      from public.kudos k join public.posts p on p.user_id = k.owner_id and p.id = k.session_id where k.owner_id = me
    union all
    select case when c.owner_id = me then 'comment' else 'reply' end, c.created_at, c.user_id, p.user_id, p.id, p.name, c.body
      from public.comments c join public.posts p on p.user_id = c.owner_id and p.id = c.session_id
      where c.user_id <> me and (c.owner_id = me or (
          (c.owner_id, c.session_id) in (select m.owner_id, m.session_id from public.comments m where m.user_id = me)
          and c.created_at > (select min(m.created_at) from public.comments m where m.user_id = me and m.owner_id = c.owner_id and m.session_id = c.session_id)
          and public.can_see(me, c.owner_id)))
        and not public.comments_are_off(c.owner_id, c.session_id)
        and not exists (select 1 from public.reports r where r.reporter = me and r.comment_id = c.id)
    union all
    select case when f.accepted then 'follow' else 'request' end, f.created_at, f.follower, null, null, null, null from public.follows f where f.followee = me
  ) x (kind, at, who, post_owner, post_id, post_name, body) where not public.is_blocked(me, x.who)
$$;

create function public.activity() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', a.kind, 'at', (extract(epoch from a.at) * 1000)::bigint, 'who', public.person_row(auth.uid(), a.who),
    'post_owner', a.post_owner, 'post_id', a.post_id, 'post_name', a.post_name, 'body', a.body, 'new', a.at > p.activity_seen) order by a.at desc), '[]')
  from (select * from public.activity_rows(auth.uid()) r order by r.at desc limit 50) a join public.profiles p on p.id = auth.uid()
$$;

create function public.activity_count() returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.activity_rows(auth.uid()) a join public.profiles p on p.id = auth.uid() where a.at > p.activity_seen
$$;

create function public.activity_saw() returns void language sql security definer set search_path = '' as $$
  update public.profiles set activity_seen = clock_timestamp() where id = auth.uid()
$$;

/* ---------- reports ---------- */

-- Report a comment, a post, or someone's photo and bio. Whoever reports it stops seeing it; everyone else does until it's reviewed.
create function public.report(kind text, person_id uuid, post_id text, comment_id uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); seen jsonb; whose uuid := person_id;
begin
  if kind = 'comment' then
    select jsonb_build_object('body', c.body, 'post', p.name), c.user_id into seen, whose
      from public.comments c join public.posts p on p.user_id = c.owner_id and p.id = c.session_id
      where c.id = report.comment_id and public.can_see(me, c.owner_id) and not public.comments_are_off(c.owner_id, c.session_id);
  elsif kind = 'post' then
    select jsonb_build_object('name', p.name, 'caption', p.caption) into seen from public.posts p
      where p.user_id = person_id and p.id = report.post_id and public.can_see(me, person_id);
  elsif kind = 'profile' then
    select jsonb_build_object('avatar', p.avatar, 'bio', p.bio) into seen from public.profiles p
      where p.id = person_id and not public.is_blocked(me, person_id) and (p.avatar is not null or p.bio is not null);
  end if;
  if seen is null or whose = me then raise exception 'Nothing to report' using errcode = 'P0002'; end if;
  insert into public.reports as r (reporter, kind, owner_id, session_id, comment_id, reason, shown)
    values (me, report.kind, whose, case when report.kind = 'post' then report.post_id end, case when report.kind = 'comment' then report.comment_id end, trim(report.reason), seen)
    on conflict on constraint one_report do update set reason = excluded.reason, shown = excluded.shown, created_at = now(), decided = null;
end $$;

-- For the admin: everything reported and not decided yet, longest waiting first.
create function public.review_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.at), '[]') from (
    select r.kind, r.owner_id as person_id, p.handle, r.session_id as post_id, r.comment_id, count(*) as n, jsonb_agg(distinct r.reason) as reasons,
      (array_agg(r.shown order by r.created_at desc))[1] as shown, (extract(epoch from min(r.created_at)) * 1000)::bigint as at
    from public.reports r join public.profiles p on p.id = r.owner_id where r.decided is null
    group by r.kind, r.owner_id, p.handle, r.session_id, r.comment_id) x);
end $$;

-- Remove what was reported, or keep it. Returns the photo file to delete, if any (files can only be deleted by the app).
create function public.review(kind text, person_id uuid, post_id text, comment_id uuid, remove boolean) returns text language plpgsql security definer set search_path = '' as $$
declare file text; bios text[]; files text[];
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if remove and kind = 'post' then
    insert into public.post_flags (owner_id, session_id, removed) values (person_id, post_id, true)
      on conflict (owner_id, session_id) do update set removed = true;
  elsif remove and kind = 'profile' then
    -- Only what was reported: something they changed since stays.
    select array_agg(r.shown ->> 'avatar'), array_agg(r.shown ->> 'bio') into files, bios
      from public.reports r where r.kind = 'profile' and r.owner_id = person_id and r.decided is null;
    select p.avatar into file from public.profiles p where p.id = person_id and p.avatar = any (files);
    update public.profiles p set avatar = case when p.avatar = any (files) then null else p.avatar end,
      bio = case when p.bio = any (bios) then null else p.bio end where p.id = person_id;
  end if;
  update public.reports r set decided = case when remove then 'removed' else 'kept' end
    where r.decided is null and r.kind = review.kind and r.owner_id = review.person_id
      and r.session_id is not distinct from review.post_id and r.comment_id is not distinct from review.comment_id;
  if remove and kind = 'comment' then delete from public.comments c where c.id = review.comment_id; end if; -- takes its reports along
  return file;
end $$;

create policy "admin: see photos" on storage.objects for select to authenticated using (bucket_id = 'avatars' and public.is_admin());
create policy "admin: remove photos" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and public.is_admin());

/* ---------- the same functions as before, now with comments and without what you reported ---------- */

create or replace function public.person_row(viewer uuid, person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'private', p.private,
    'avatar', case when not public.hid(viewer, p.id, 'avatar', p.avatar) then p.avatar end, 'state', case
    when p.id = viewer then 'me'
    when exists (select 1 from public.blocks b where b.blocker = viewer and b.blocked = p.id) then 'blocked'
    else coalesce((select case when f.accepted then 'following' else 'requested' end from public.follows f where f.follower = viewer and f.followee = p.id), 'none')
  end) from public.profiles p where p.id = person_id
$$;

create or replace function public.person(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select public.person_row(auth.uid(), person_id) || jsonb_build_object(
    'bio', (select p.bio from public.profiles p where p.id = person_id and not public.hid(auth.uid(), p.id, 'bio', p.bio)),
    'followers', (select count(*) from public.follows f where f.followee = person_id and f.accepted),
    'following', (select count(*) from public.follows f where f.follower = person_id and f.accepted),
    'sees', public.can_see(auth.uid(), person_id),
    'weighins', case when person_id = auth.uid() then (select p.share_weighins from public.profiles p where p.id = person_id)
      else public.can_see_weighins(auth.uid(), person_id) end,
    'reviews', case when person_id = auth.uid() and public.is_admin() then jsonb_array_length(public.review_list()) end, -- for the admin: reports waiting
    'unit', coalesce((select trim(both '"' from u.value) from public.settings u where u.user_id = person_id and u.id = 'unit'), 'lb'),
    'follows_me', exists (select 1 from public.follows f where f.follower = person_id and f.followee = auth.uid() and f.accepted))
  where not exists (select 1 from public.blocks b where b.blocker = person_id and b.blocked = auth.uid())
$$;

-- whose: also 'post', for one post (`only_post`, of `person_id`).
drop function public.feed(bigint, text, uuid, int);
create function public.feed(older_than bigint default null, whose text default 'all', person_id uuid default null, how_many int default 20, only_post text default null)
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
      'comments_off', public.comments_are_off(x.user_id, x.id)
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

revoke execute on function public.is_admin(), public.hid(uuid, uuid, text, text), public.comments_are_off(uuid, text), public.comments_for(uuid, uuid, text),
  public.can_see_post(uuid, uuid, text), public.comments_on(uuid, text), public.add_comment(uuid, text, text), public.delete_comment(uuid),
  public.set_comments_off(text, boolean), public.activity_rows(uuid), public.activity(), public.activity_count(), public.activity_saw(),
  public.report(text, uuid, text, uuid, text), public.review_list(), public.review(text, uuid, text, uuid, boolean),
  public.feed(bigint, text, uuid, int, text) from public, anon, authenticated;
grant execute on function public.is_admin(), public.comments_on(uuid, text), public.add_comment(uuid, text, text), public.delete_comment(uuid),
  public.set_comments_off(text, boolean), public.activity(), public.activity_count(), public.activity_saw(), public.report(text, uuid, text, uuid, text),
  public.review_list(), public.review(text, uuid, text, uuid, boolean), public.feed(bigint, text, uuid, int, text) to authenticated;
