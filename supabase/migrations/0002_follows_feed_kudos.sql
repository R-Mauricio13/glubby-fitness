-- Glubby Fitness: follows, the feed, kudos and blocking. Run once in the Supabase SQL editor, after 0001 (docs/SUPABASE.md).
-- A post is simply a finished, shared workout read from the synced tables: edit it or stop sharing it and the post follows.
-- The tables here can't be read or written directly; everything goes through the functions at the bottom, which decide who
-- may see what.

alter table public.profiles
  add column private boolean not null default false,
  -- Only workouts finished after this are posts: from joining, or for existing accounts from when this ran.
  add column posts_from bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint;
revoke insert, update on public.profiles from authenticated;
grant insert (id, handle) on public.profiles to authenticated;

create table public.follows (
  follower uuid not null references public.profiles (id) on delete cascade,
  followee uuid not null references public.profiles (id) on delete cascade,
  accepted boolean not null, created_at timestamptz not null default now(),
  primary key (follower, followee), check (follower <> followee));
create index on public.follows (followee);

create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked), check (blocker <> blocked));
create index on public.blocks (blocked);

create table public.kudos (
  user_id uuid not null references public.profiles (id) on delete cascade,
  owner_id uuid not null, session_id text not null, created_at timestamptz not null default now(),
  primary key (owner_id, session_id, user_id),
  foreign key (owner_id, session_id) references public.sessions (user_id, id) on delete cascade);
create index on public.kudos (user_id);

alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.kudos enable row level security;

create index on public.sessions (user_id, finished_at desc);
create index on public.session_exercises (user_id, session_id);
create index on public.session_sets (user_id, session_exercise_id);

-- Imported workouts start and end at the same moment: those are history, not posts.
create view public.posts as
  select s.user_id, s.id, p.handle, s.name, s.block, s.week, s.program_id, s.finished_at, s.caption
  from public.sessions s join public.profiles p on p.id = s.user_id
  where s.deleted = 0 and s.share = 1 and s.finished_at > s.started_at and s.finished_at >= p.posts_from;

revoke all on public.follows, public.blocks, public.kudos, public.posts from public, anon, authenticated;

/* ---------- helpers, not callable from the app ---------- */

create function public.is_blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
$$;

-- May `viewer` see the posts of `person_id`?
create function public.can_see(viewer uuid, person_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select viewer = person_id or (
    not public.is_blocked(viewer, person_id)
    and exists (select 1 from public.profiles p where p.id = person_id and (
      not p.private or exists (select 1 from public.follows f where f.follower = viewer and f.followee = person_id and f.accepted))))
$$;

-- One person as the app lists them, with how `viewer` relates to them.
create function public.person_row(viewer uuid, person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'private', p.private, 'state', case
    when p.id = viewer then 'me'
    when exists (select 1 from public.blocks b where b.blocker = viewer and b.blocked = p.id) then 'blocked'
    else coalesce((select case when f.accepted then 'following' else 'requested' end from public.follows f where f.follower = viewer and f.followee = p.id), 'none')
  end) from public.profiles p where p.id = person_id
$$;

/* ---------- people ---------- */

create function public.find_people(q text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.person_row(auth.uid(), x.id) order by x.handle), '[]') from (
    select p.id, p.handle from public.profiles p
    where q <> '' and starts_with(p.handle, lower(q)) and p.id <> auth.uid() and not public.is_blocked(auth.uid(), p.id)
    order by p.handle limit 20) x
$$;

-- Null when there's no such person, or they blocked you.
create function public.person(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select public.person_row(auth.uid(), person_id) || jsonb_build_object(
    'followers', (select count(*) from public.follows f where f.followee = person_id and f.accepted),
    'following', (select count(*) from public.follows f where f.follower = person_id and f.accepted),
    'sees', public.can_see(auth.uid(), person_id),
    'follows_me', exists (select 1 from public.follows f where f.follower = person_id and f.followee = auth.uid() and f.accepted))
  where not exists (select 1 from public.blocks b where b.blocker = person_id and b.blocked = auth.uid())
$$;

-- Your own lists: {"requests": [...], "following": [...], "followers": [...], "blocked": [...]}
create function public.my_people() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'me', public.person_row(auth.uid(), auth.uid()),
    'requests', (select coalesce(jsonb_agg(public.person_row(auth.uid(), f.follower) order by f.created_at desc), '[]') from public.follows f where f.followee = auth.uid() and not f.accepted),
    'following', (select coalesce(jsonb_agg(public.person_row(auth.uid(), f.followee) order by p.handle), '[]') from public.follows f join public.profiles p on p.id = f.followee where f.follower = auth.uid()),
    'followers', (select coalesce(jsonb_agg(public.person_row(auth.uid(), f.follower) order by p.handle), '[]') from public.follows f join public.profiles p on p.id = f.follower where f.followee = auth.uid() and f.accepted),
    'blocked', (select coalesce(jsonb_agg(public.person_row(auth.uid(), b.blocked) order by b.created_at desc), '[]') from public.blocks b where b.blocker = auth.uid()))
$$;

-- Follow, or ask to when the account is private.
create function public.follow(person_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if person_id = auth.uid() or public.is_blocked(auth.uid(), person_id) or not exists (select 1 from public.profiles where id = person_id) then
    raise exception 'No such person' using errcode = 'P0002';
  end if;
  insert into public.follows (follower, followee, accepted)
    select auth.uid(), person_id, not p.private from public.profiles p where p.id = person_id
    on conflict do nothing;
end $$;

create function public.unfollow(person_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.follows where follower = auth.uid() and followee = person_id
$$;

create function public.accept_follower(person_id uuid) returns void language sql security definer set search_path = '' as $$
  update public.follows set accepted = true where follower = person_id and followee = auth.uid()
$$;

-- Also declines a request.
create function public.remove_follower(person_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.follows where follower = person_id and followee = auth.uid()
$$;

-- Ends following both ways and takes back kudos between you.
create function public.block(person_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.blocks (blocker, blocked) values (auth.uid(), person_id) on conflict do nothing;
  delete from public.follows where (follower = auth.uid() and followee = person_id) or (follower = person_id and followee = auth.uid());
  delete from public.kudos where (user_id = auth.uid() and owner_id = person_id) or (user_id = person_id and owner_id = auth.uid());
end $$;

create function public.unblock(person_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker = auth.uid() and blocked = person_id
$$;

-- Going public lets in everyone who was waiting. Going private keeps the followers you have.
create function public.set_private(is_private boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set private = is_private where id = auth.uid();
  if not is_private then update public.follows set accepted = true where followee = auth.uid(); end if;
end $$;

/* ---------- feed ---------- */

-- Posts finished before `older_than` (ms), newest first: {"posts": [...], "more": bool, "requests": n}
-- whose: 'all' = you and the people you follow, 'friends' = only the people you follow, 'person' = only `person_id`.
-- An exercise's name is null when it's a built-in one nobody edited: the phone knows those by id.
create function public.feed(older_than bigint default null, whose text default 'all', person_id uuid default null, how_many int default 20)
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
      'user_id', x.user_id, 'id', x.id, 'handle', x.handle, 'name', x.name, 'block', x.block, 'week', x.week,
      'finished_at', x.finished_at, 'caption', x.caption,
      'program', (select nullif(g.name, '') from public.programs g where g.user_id = x.user_id and g.id = x.program_id),
      'unit', coalesce((select trim(both '"' from u.value) from public.settings u where u.user_id = x.user_id and u.id = 'unit'), 'lb'),
      'sets', coalesce(t.sets, 0), 'volume', coalesce(t.volume, 0), 'exercises', coalesce(t.exercises, '[]'),
      'kudos', (select count(*) from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id),
      'kudos_by_me', exists (select 1 from public.kudos k where k.owner_id = x.user_id and k.session_id = x.id and k.user_id = auth.uid())
    ) order by x.finished_at desc, x.id)
    from page x left join lateral (
      select sum(d.sets) as sets, sum(d.volume) as volume,
        jsonb_agg(jsonb_build_object('id', se.exercise_id, 'name', nullif(e.name, ''), 'weight', d.best -> 0, 'reps', d.best -> 1) order by se.position, se.id) as exercises
      from public.session_exercises se
      left join public.exercises e on e.user_id = se.user_id and e.id = se.exercise_id
      join lateral (
        select count(*) as sets, sum(coalesce(ss.weight, 0) * ss.reps) as volume,
          (array_agg(jsonb_build_array(ss.weight, ss.reps) order by coalesce(ss.weight, 0) * (1 + ss.reps / 30) desc, ss.reps desc))[1] as best
        from public.session_sets ss where ss.user_id = se.user_id and ss.session_exercise_id = se.id and ss.deleted = 0 and ss.reps > 0
      ) d on d.sets > 0
      where se.user_id = x.user_id and se.session_id = x.id and se.deleted = 0
    ) t on true), '[]'))
$$;

-- Give or take back kudos. Returns how many the post has now.
create function public.set_kudos(post_owner uuid, post_id text, give boolean) returns int language plpgsql security definer set search_path = '' as $$
begin
  if post_owner = auth.uid() or not public.can_see(auth.uid(), post_owner)
    or not exists (select 1 from public.posts p where p.user_id = post_owner and p.id = post_id) then
    raise exception 'No such post' using errcode = 'P0002';
  end if;
  if give then insert into public.kudos (user_id, owner_id, session_id) values (auth.uid(), post_owner, post_id) on conflict do nothing;
  else delete from public.kudos k where k.user_id = auth.uid() and k.owner_id = post_owner and k.session_id = post_id; end if;
  return (select count(*) from public.kudos k where k.owner_id = post_owner and k.session_id = post_id);
end $$;

create function public.kudos_from(post_owner uuid, post_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.person_row(auth.uid(), k.user_id) order by k.created_at), '[]') from public.kudos k
  where k.owner_id = post_owner and k.session_id = post_id and public.can_see(auth.uid(), post_owner)
    and exists (select 1 from public.posts p where p.user_id = post_owner and p.id = post_id)
    and not public.is_blocked(auth.uid(), k.user_id)
$$;

revoke execute on function public.is_blocked(uuid, uuid), public.can_see(uuid, uuid), public.person_row(uuid, uuid), public.find_people(text),
  public.person(uuid), public.my_people(), public.follow(uuid), public.unfollow(uuid), public.accept_follower(uuid), public.remove_follower(uuid),
  public.block(uuid), public.unblock(uuid), public.set_private(boolean), public.feed(bigint, text, uuid, int),
  public.set_kudos(uuid, text, boolean), public.kudos_from(uuid, text) from public, anon, authenticated;
grant execute on function public.find_people(text), public.person(uuid), public.my_people(), public.follow(uuid), public.unfollow(uuid),
  public.accept_follower(uuid), public.remove_follower(uuid), public.block(uuid), public.unblock(uuid), public.set_private(boolean),
  public.feed(bigint, text, uuid, int), public.set_kudos(uuid, text, boolean), public.kudos_from(uuid, text) to authenticated;
