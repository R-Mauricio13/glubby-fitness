-- Glubby Fitness: a photo on a post. Run once in the Supabase SQL editor, after 0005 (docs/SUPABASE.md).
-- Unlike profile photos, these only load for people who can see the post: the storage rules below ask that every time.

create table public.post_photos (
  owner_id uuid not null, session_id text not null, -- the post
  path text not null unique, -- in the `post-photos` bucket: <user id>/<random>.jpg
  width int not null check (width between 1 and 10000), height int not null check (height between 1 and 10000),
  primary key (owner_id, session_id),
  foreign key (owner_id, session_id) references public.sessions (user_id, id) on delete cascade);
alter table public.post_photos enable row level security;
revoke all on public.post_photos from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('post-photos', 'post-photos', false, 2097152, array['image/jpeg']);

-- May the signed-in person load this photo? Follows the post: private accounts, blocks, removed posts and ones they reported.
create function public.can_see_photo(photo text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post_photos f where f.path = photo and public.can_see_post(auth.uid(), f.owner_id, f.session_id)
    and not exists (select 1 from public.reports r where r.reporter = auth.uid() and r.kind = 'post' and r.owner_id = f.owner_id and r.session_id = f.session_id))
$$;

create policy "post photo: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "post photo: see" on storage.objects for select to authenticated
  using (bucket_id = 'post-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.can_see_photo(name) or public.is_admin()));
create policy "post photo: remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));

-- Put an uploaded photo on your own post, or take it off (`photo` null). Returns the file it replaced, for the app to delete.
create function public.set_post_photo(post_id text, photo text, width int, height int) returns text language plpgsql security definer set search_path = '' as $$
declare old text;
begin
  if photo is not null and photo !~ ('^' || auth.uid() || '/[a-z0-9-]+[.]jpg$') then raise exception 'Not your photo' using errcode = '22023'; end if;
  if not exists (select 1 from public.posts p where p.user_id = auth.uid() and p.id = post_id) then raise exception 'No such post' using errcode = 'P0002'; end if;
  select f.path into old from public.post_photos f where f.owner_id = auth.uid() and f.session_id = post_id for update;
  if photo is null then
    delete from public.post_photos f where f.owner_id = auth.uid() and f.session_id = post_id;
  else
    insert into public.post_photos as f (owner_id, session_id, path, width, height) values (auth.uid(), post_id, photo, set_post_photo.width, set_post_photo.height)
      on conflict (owner_id, session_id) do update set path = excluded.path, width = excluded.width, height = excluded.height;
  end if;
  return case when old is distinct from photo then old end;
end $$;

-- Your photo files nobody sees any more: the workout was deleted or taken off the feed, or the upload never got finished.
create function public.unused_photos() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.name), '[]') from (
    select o.name from storage.objects o left join public.post_photos f on f.path = o.name
    where o.bucket_id = 'post-photos' and starts_with(o.name, auth.uid() || '/') and case
      when f.path is null then o.created_at < now() - interval '1 hour'
      else exists (select 1 from public.sessions s where s.user_id = f.owner_id and s.id = f.session_id and (s.deleted = 1 or s.share = 0)) end
    limit 100) x
$$;

/* ---------- the same functions as in 0005, now with the photo ---------- */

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
    select jsonb_build_object('avatar', p.avatar, 'bio', p.bio) into seen from public.profiles p
      where p.id = person_id and not public.is_blocked(me, person_id) and (p.avatar is not null or p.bio is not null);
  end if;
  if seen is null or whose = me then raise exception 'Nothing to report' using errcode = 'P0002'; end if;
  insert into public.reports as r (reporter, kind, owner_id, session_id, comment_id, reason, shown)
    values (me, report.kind, whose, case when report.kind = 'post' then report.post_id end, case when report.kind = 'comment' then report.comment_id end, trim(report.reason), seen)
    on conflict on constraint one_report do update set reason = excluded.reason, shown = excluded.shown, created_at = now(), decided = null;
end $$;

-- Removing a post also removes its photo: the returned file.
create or replace function public.review(kind text, person_id uuid, post_id text, comment_id uuid, remove boolean) returns text language plpgsql security definer set search_path = '' as $$
declare file text; bios text[]; files text[];
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if remove and kind = 'post' then
    insert into public.post_flags (owner_id, session_id, removed) values (person_id, post_id, true)
      on conflict (owner_id, session_id) do update set removed = true;
    delete from public.post_photos f where f.owner_id = review.person_id and f.session_id = review.post_id returning f.path into file;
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

revoke execute on function public.can_see_photo(text), public.set_post_photo(text, text, int, int), public.unused_photos() from public, anon, authenticated;
grant execute on function public.can_see_photo(text), public.set_post_photo(text, text, int, int), public.unused_photos() to authenticated;
