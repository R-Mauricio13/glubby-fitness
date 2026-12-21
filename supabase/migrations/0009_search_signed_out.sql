-- Glubby Fitness: run once in the Supabase SQL editor, after 0008 (docs/SUPABASE.md).
-- Username search works without an account too: the profile link page and the app signed out.
-- It returns what it did before: usernames, photos and whether the account is private. Nothing else about anyone.

create or replace function public.find_people(q text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.person_row(auth.uid(), x.id) order by x.handle), '[]') from (
    select p.id, p.handle from public.profiles p
    where trim(q) <> '' and starts_with(p.handle, lower(trim(q))) and p.id is distinct from auth.uid()
      and (auth.uid() is null or not public.is_blocked(auth.uid(), p.id))
    order by p.handle limit 20) x
$$;

grant execute on function public.find_people(text) to anon;
