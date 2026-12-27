-- What Reimi needs in its Supabase project. Paste all of it into the SQL
-- Editor there and run it; running it again changes nothing.

-- One row for each thing that is saved: a title in the library, how far a
-- series is, a setting. Without a value it was removed.
create table if not exists public.saved (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (length(kind) between 1 and 40),
  key text not null check (length(key) between 1 and 1000),
  value jsonb,
  -- Goes up with every change, so that nobody overwrites what they haven't seen
  rev bigint not null default 1,
  changed_at timestamptz not null default clock_timestamp(),
  -- The library is in the order in which titles were added
  added_at timestamptz not null default clock_timestamp(),
  primary key (user_id, kind, key)
);
create index if not exists saved_changed on public.saved (user_id, changed_at);

-- Everyone reads their own rows only, and writes them only through `save`.
alter table public.saved enable row level security;
revoke all on public.saved from anon, authenticated;
grant select on public.saved to authenticated;
drop policy if exists "Own rows" on public.saved;
create policy "Own rows" on public.saved
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Takes [{ kind, key, value, rev }], where `rev` is the one last seen, or 0.
-- Gives back those it saved; the others were changed by someone else since.
create or replace function public.save(changes jsonb)
returns table (kind text, key text, rev bigint)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  one jsonb;
  new_value jsonb;
  new_rev bigint;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 500 then
    raise exception 'Too much at once' using errcode = '22023';
  end if;
  if (select count(*) from public.saved s where s.user_id = me) > 50000 then
    raise exception 'The account is full' using errcode = '54000';
  end if;
  for one in select * from jsonb_array_elements(changes) loop
    new_value := nullif(one -> 'value', 'null'::jsonb);
    if octet_length(new_value::text) > 500000 then
      raise exception 'Too large' using errcode = '22023';
    end if;
    new_rev := null;
    if coalesce((one ->> 'rev')::bigint, 0) = 0 then
      insert into public.saved as s (user_id, kind, key, value)
      values (me, one ->> 'kind', one ->> 'key', new_value)
      on conflict do nothing
      returning s.rev into new_rev;
    else
      update public.saved s
      set value = new_value,
        rev = s.rev + 1,
        changed_at = clock_timestamp(),
        added_at =
          case when s.value is null then clock_timestamp() else s.added_at end
      where s.user_id = me
        and s.kind = one ->> 'kind'
        and s.key = one ->> 'key'
        and s.rev = (one ->> 'rev')::bigint
      returning s.rev into new_rev;
    end if;
    if new_rev is not null then
      kind := one ->> 'kind';
      key := one ->> 'key';
      rev := new_rev;
      return next;
    end if;
  end loop;
end;
$$;

-- Removes whoever calls it, and with them all that they saved.
create or replace function public.delete_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.save(jsonb) from public, anon;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.save(jsonb) to authenticated;
grant execute on function public.delete_account() to authenticated;

-- Public profiles. Nobody has one until they ask for it, and only those who
-- are logged in can find them. Nothing here can be read or written directly:
-- the functions below are the only way, and they show what is listed.
create table if not exists public.people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  -- Off again, only the username is kept, so that nobody else can take it.
  listed boolean not null default false,
  -- Set by hand in the Table Editor, for profiles that shouldn't be seen
  hidden boolean not null default false,
  -- Which of `parts` others may see: favorites, stats, last
  shows text[] not null default '{}',
  name text,
  bio text,
  picture text,
  banner text,
  parts jsonb not null default '{}',
  changed_at timestamptz not null default now()
);
alter table public.people enable row level security;
revoke all on public.people from public, anon, authenticated;

create table if not exists public.reports (
  person uuid not null references public.people (user_id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  reason text not null,
  reported_at timestamptz not null default now(),
  primary key (person, reporter)
);
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;

-- What someone is told of their own profile
create or replace function public.my_page()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username', p.username,
    'listed', p.listed,
    'hidden', p.hidden,
    'shows', p.shows
  )
  from public.people p
  where p.user_id = (select auth.uid());
$$;

-- Used by the two after it. Pictures are only taken from where nobody can
-- upload their own, and parts that aren't to be shown are never kept.
create or replace function public.write_page(owner uuid, page jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_name text := btrim(regexp_replace(
    coalesce(page ->> 'name', ''), '[[:cntrl:]]', ' ', 'g'));
  new_bio text := btrim(coalesce(page ->> 'bio', ''));
  new_picture text := page ->> 'picture';
  new_banner text := page ->> 'banner';
begin
  if jsonb_typeof(page) is distinct from 'object'
    or octet_length(page::text) > 60000
    or length(new_name) > 40
    or length(new_bio) > 300
  then
    raise exception 'Too large' using errcode = '22023';
  end if;
  if new_picture !~ '^https://s4\.anilist\.co/file/anilistcdn/character/[A-Za-z0-9_/.-]{1,200}$'
    or new_picture ~ '\.\.'
  then
    new_picture := null;
  end if;
  if new_banner !~ '^https://(s4\.anilist\.co/file/anilistcdn/media|artworks\.thetvdb\.com/banners|media\.kitsu\.(app|io)/(anime|manga))/[A-Za-z0-9_/.-]{1,200}$'
    or new_banner ~ '\.\.'
  then
    new_banner := null;
  end if;
  update public.people p
  set name = coalesce(nullif(new_name, ''), p.username),
    bio = new_bio,
    picture = new_picture,
    banner = new_banner,
    parts = coalesce(
      (
        select jsonb_object_agg(part.key, part.value)
        from jsonb_each(page) part
        where part.key = any (p.shows)
      ),
      '{}'
    ),
    changed_at = now()
  where p.user_id = owner;
end;
$$;

-- Makes a profile public, or changes its username or what it shows.
create or replace function public.open_page(wanted text, shown text[], page jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  new_username text := lower(btrim(coalesce(wanted, '')));
  allowed text[] := array(
    select distinct s from unnest(shown) s
    where s in ('favorites', 'stats', 'last')
  );
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if new_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Not a username' using errcode = '22023';
  end if;
  if new_username ~ '^_*(reimi|admin|administrator|moderator|mod|support|staff|official|system|anilist|discord)[_0-9]*$'
    and not exists (
      select 1 from public.people p
      where p.user_id = me and p.username = new_username
    )
  then
    raise exception 'Taken' using errcode = '23505';
  end if;
  insert into public.people as p (user_id, username, listed, shows)
  values (me, new_username, true, allowed)
  on conflict (user_id) do update
  set username = excluded.username, listed = true, shows = excluded.shows;
  perform public.write_page(me, page);
  return public.my_page();
end;
$$;

-- Keeps a public profile up to date. It does nothing to one that isn't, so
-- a computer that doesn't know yet can't make it public again.
create or replace function public.update_page(page jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.people p where p.user_id = me and p.listed
  ) then
    perform public.write_page(me, page);
  end if;
  return public.my_page();
end;
$$;

-- Makes it private, and forgets everything but the username.
create or replace function public.close_page()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.people p
  set listed = false,
    name = null,
    bio = null,
    picture = null,
    banner = null,
    parts = '{}',
    changed_at = now()
  where p.user_id = auth.uid();
  return public.my_page();
end;
$$;

-- By username or name, at most 30, the closest first
create or replace function public.find_people(words text)
returns table (username text, name text, bio text, picture text)
language sql
stable
security definer
set search_path = ''
as $$
  with asked as (
    select lower(btrim(ltrim(btrim(coalesce(words, '')), '@'))) as w
  )
  select p.username, p.name, p.bio, p.picture
  from public.people p, asked
  where (select auth.uid()) is not null
    and p.listed
    and not p.hidden
    and length(w) between 2 and 40
    and (strpos(p.username, w) > 0 or strpos(lower(p.name), w) > 0)
  order by
    p.username = w desc,
    lower(p.name) = w desc,
    starts_with(p.username, w) desc,
    starts_with(lower(p.name), w) desc,
    p.username
  limit 30;
$$;

create or replace function public.person(wanted text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select p.parts || jsonb_build_object(
    'username', p.username,
    'name', p.name,
    'bio', p.bio,
    'picture', p.picture,
    'banner', p.banner,
    -- The day is nobody's business.
    'since', to_char(u.created_at, 'YYYY-MM-"15"')
  )
  from public.people p
  join auth.users u on u.id = p.user_id
  where (select auth.uid()) is not null
    and p.username = lower(wanted)
    and p.listed
    and not p.hidden;
$$;

-- Reports are read in the Table Editor.
create or replace function public.report_person(wanted text, reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if reason not in ('name', 'words', 'pretends', 'other') or reason is null then
    raise exception 'Not a reason' using errcode = '22023';
  end if;
  if (
    select count(*) from public.reports r
    where r.reporter = me and r.reported_at > now() - interval '1 day'
  ) >= 20 then
    raise exception 'Too many' using errcode = '54000';
  end if;
  insert into public.reports as r (person, reporter, reason)
  select p.user_id, me, report_person.reason
  from public.people p
  where p.username = lower(wanted) and p.listed and p.user_id <> me
  on conflict (person, reporter) do update
  set reason = excluded.reason, reported_at = now();
end;
$$;

revoke all on function public.write_page(uuid, jsonb)
  from public, anon, authenticated;
revoke all on function public.my_page() from public, anon;
revoke all on function public.open_page(text, text[], jsonb) from public, anon;
revoke all on function public.update_page(jsonb) from public, anon;
revoke all on function public.close_page() from public, anon;
revoke all on function public.find_people(text) from public, anon;
revoke all on function public.person(text) from public, anon;
revoke all on function public.report_person(text, text) from public, anon;
grant execute on function public.my_page() to authenticated;
grant execute on function public.open_page(text, text[], jsonb) to authenticated;
grant execute on function public.update_page(jsonb) to authenticated;
grant execute on function public.close_page() to authenticated;
grant execute on function public.find_people(text) to authenticated;
grant execute on function public.person(text) to authenticated;
grant execute on function public.report_person(text, text) to authenticated;
