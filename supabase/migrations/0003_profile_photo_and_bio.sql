-- Glubby Fitness: profile photo and bio. Run once in the Supabase SQL editor, after 0002 (docs/SUPABASE.md).
-- Like the username, they're visible to anyone signed in, also on private accounts (not to people you blocked).

alter table public.profiles
  add column bio text check (char_length(bio) <= 160),
  add column avatar text; -- the photo's path in the `avatars` bucket: <user id>/<random>.jpg

-- Photos load by their address without signing in, like most apps; the address contains a random part.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 524288, array['image/jpeg']);
-- Everyone can add, list and remove files only in their own folder.
create policy "own photo: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photo: see" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photo: remove" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function public.set_profile(new_bio text, new_avatar text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if new_avatar is not null and new_avatar !~ ('^' || auth.uid() || '/[a-z0-9-]+[.]jpg$') then
    raise exception 'Not your photo' using errcode = '22023';
  end if;
  update public.profiles set bio = nullif(trim(new_bio), ''), avatar = new_avatar where id = auth.uid();
end $$;
revoke execute on function public.set_profile(text, text) from public, anon, authenticated;
grant execute on function public.set_profile(text, text) to authenticated;

-- The same functions as in 0002, now with the photo and bio.
create or replace function public.person_row(viewer uuid, person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'private', p.private, 'avatar', p.avatar, 'state', case
    when p.id = viewer then 'me'
    when exists (select 1 from public.blocks b where b.blocker = viewer and b.blocked = p.id) then 'blocked'
    else coalesce((select case when f.accepted then 'following' else 'requested' end from public.follows f where f.follower = viewer and f.followee = p.id), 'none')
  end) from public.profiles p where p.id = person_id
$$;

create or replace function public.person(person_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select public.person_row(auth.uid(), person_id) || jsonb_build_object(
    'bio', (select p.bio from public.profiles p where p.id = person_id),
    'followers', (select count(*) from public.follows f where f.followee = person_id and f.accepted),
    'following', (select count(*) from public.follows f where f.follower = person_id and f.accepted),
    'sees', public.can_see(auth.uid(), person_id),
    'follows_me', exists (select 1 from public.follows f where f.follower = person_id and f.followee = auth.uid() and f.accepted))
  where not exists (select 1 from public.blocks b where b.blocker = person_id and b.blocked = auth.uid())
$$;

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
