-- Glubby Fitness: accounts and sync. Run once in the Supabase SQL editor (docs/SUPABASE.md).
-- Each table mirrors the one on the phone (src/db/schema.ts), plus who owns the row and `seq`, a counter the server
-- raises on every change. A phone asks for "everything after the last seq I saw", so phone clocks don't matter there.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

create sequence public.sync_seq;

create table public.exercises (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  name text not null, muscle text not null, equipment text not null, is_custom int not null, uses_plates int not null,
  cue text, note text, plate_setup text, rest_seconds double precision,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.programs (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  name text not null, schedule text not null, weeks int not null, block int not null, active int not null, notes text,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.program_days (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  program_id text not null, name text not null, position int not null, weekday int,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.program_exercises (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  day_id text not null, exercise_id text not null, position int not null, scheme text not null, cue text,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.sessions (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  program_id text, day_id text, block int, week int, name text not null, started_at bigint not null, finished_at bigint,
  caption text, share int not null,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.session_exercises (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  session_id text not null, exercise_id text not null, position int not null, scheme text not null, program_exercise_id text,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.session_sets (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  session_exercise_id text not null, set_index int not null, kind text not null, weight double precision, reps double precision,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
create table public.weighins (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  ts bigint not null, weight double precision not null,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));
-- id = the setting's name: unit, theme, home
create table public.settings (
  user_id uuid not null references auth.users (id) on delete cascade, id text not null,
  value text not null,
  updated_at bigint not null, deleted int not null, seq bigint not null, primary key (user_id, id));

create function public.sync_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['exercises', 'programs', 'program_days', 'program_exercises', 'sessions', 'session_exercises', 'session_sets', 'weighins', 'settings']
$$;

-- Everyone can read only their own rows. Rows are written only by the functions below.
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
create policy "own profile: read" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own profile: create" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "own profile: change" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
do $$
declare t text;
begin
  foreach t in array public.sync_tables() loop
    execute format('create index on public.%I (user_id, seq)', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "own rows: read" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Save a phone's changes. `changes`: {"sessions": [row, ...], ...}. The latest edit of a row wins. Returns the rows where
-- the server already had a later edit, in the same shape, so the phone can take those.
create function public.sync_push(changes jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  latest bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint + 300000; -- a phone with its clock ahead can't win forever
  t text; cols text; sets text; rows jsonb; newer jsonb; result jsonb := '{}';
begin
  if me is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  -- One push at a time per person: otherwise a later seq could become visible before an earlier one and be skipped.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  foreach t in array public.sync_tables() loop
    rows := changes -> t;
    if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 then continue; end if;
    if jsonb_array_length(rows) > 1000 then raise exception 'Too many rows at once'; end if;
    select string_agg(quote_ident(attname), ', '), string_agg(format('%1$I = excluded.%1$I', attname), ', ') filter (where attname <> 'id')
      into cols, sets from pg_catalog.pg_attribute
      where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attname not in ('user_id', 'seq', 'updated_at');
    execute format(
      'insert into public.%1$I as old (user_id, seq, updated_at, %2$s)
         select $1, nextval(''public.sync_seq''), least(updated_at, $3), %2$s from jsonb_populate_recordset(null::public.%1$I, $2)
       on conflict (user_id, id) do update set seq = excluded.seq, updated_at = excluded.updated_at, %3$s
         where excluded.updated_at >= old.updated_at', t, cols, sets) using me, rows, latest;
    execute format(
      'select jsonb_agg(to_jsonb(s) - ''user_id'' - ''seq'') from public.%1$I s
         join jsonb_populate_recordset(null::public.%1$I, $2) c on c.id = s.id
       where s.user_id = $1 and s.updated_at > least(c.updated_at, $3)', t) into newer using me, rows, latest;
    if newer is not null then result := result || jsonb_build_object(t, newer); end if;
  end loop;
  return result;
end $$;

-- Everything that changed after `after`, oldest change first: {"rows": [{"t": table, "r": row}, ...], "cursor": n, "more": bool}
create function public.sync_pull(after bigint, page int default 1000) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); q text; result jsonb; n int := least(greatest(page, 1), 1000);
begin
  if me is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select string_agg(format(
    '(select %1$L as t, seq, to_jsonb(x) - ''user_id'' - ''seq'' as r from public.%1$I x where user_id = $1 and seq > $2 order by seq limit $3)', t), ' union all ')
    into q from unnest(public.sync_tables()) t;
  execute format(
    'select jsonb_build_object(''rows'', coalesce(jsonb_agg(jsonb_build_object(''t'', t, ''r'', r) order by seq), ''[]''),
       ''cursor'', coalesce(max(seq), $2), ''more'', count(*) = $3) from (select * from (%s) a order by seq limit $3) b', q)
    into result using me, after, n;
  return result;
end $$;

-- What an account holds, to ask "combine or replace?" when the phone has workouts too.
create function public.account_summary() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'programs', (select count(*) from public.programs where user_id = auth.uid() and deleted = 0),
    'workouts', (select count(*) from public.sessions where user_id = auth.uid() and deleted = 0 and finished_at is not null),
    'weighins', (select count(*) from public.weighins where user_id = auth.uid() and deleted = 0))
$$;

-- Deletes the login; everything else goes with it (on delete cascade).
create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.sync_tables(), public.sync_push(jsonb), public.sync_pull(bigint, int), public.account_summary(), public.delete_account() from public, anon;
grant execute on function public.sync_push(jsonb), public.sync_pull(bigint, int), public.account_summary(), public.delete_account() to authenticated;
