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
  -- Which of `parts` others may see: favorites, stats, last, anilist. With
  -- pictures, also a picture and banner of one's own; with online, when they
  -- are and what they watch or read, for those who follow them; with
  -- online_friends too, only for friends. With anilist_lists, everything that
  -- their AniList shows, of which only its number is kept.
  shows text[] not null default '{}',
  name text,
  bio text,
  picture text,
  banner text,
  parts jsonb not null default '{}',
  changed_at timestamptz not null default now()
);
-- What came after is new: who follows, and what friends recommend
alter table public.people
  add column if not exists news_seen_at timestamptz not null default now();
-- Only given by hand, with `give_titles`
alter table public.people
  add column if not exists titles text[] not null default '{}';
-- Set by hand, for those that the app suggests to everyone
alter table public.people
  add column if not exists suggested boolean not null default false;
-- What a picture of their own is asked for by, see `face`
alter table public.people
  add column if not exists face text generated always as (
    case when picture like 'data:%' then md5(picture) end
  ) stored;
create index if not exists people_face on public.people (face);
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

-- Two who follow each other are friends.
create table if not exists public.follows (
  follower uuid not null references auth.users (id) on delete cascade,
  person uuid not null references public.people (user_id) on delete cascade,
  followed_at timestamptz not null default now(),
  primary key (follower, person),
  check (follower <> person)
);
create index if not exists follows_person on public.follows (person);
alter table public.follows enable row level security;
revoke all on public.follows from public, anon, authenticated;

-- Two of whom one blocked the other see nothing of each other.
create table if not exists public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  person uuid not null references auth.users (id) on delete cascade,
  blocked_at timestamptz not null default now(),
  primary key (blocker, person)
);
create index if not exists blocks_person on public.blocks (person);
alter table public.blocks enable row level security;
revoke all on public.blocks from public, anon, authenticated;

-- What friends recommend each other. One that was put away stays here, so that
-- it can't be sent again and again.
create table if not exists public.tips (
  id bigint generated always as identity primary key,
  sender uuid not null references public.people (user_id) on delete cascade,
  receiver uuid not null references public.people (user_id) on delete cascade,
  title text not null,
  path text not null,
  cover text,
  sent_at timestamptz not null default now(),
  dropped boolean not null default false,
  unique (sender, receiver, path)
);
create index if not exists tips_receiver on public.tips (receiver);
alter table public.tips enable row level security;
revoke all on public.tips from public, anon, authenticated;

-- Used by the functions after it
create or replace function public.apart(one uuid, other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker = one and b.person = other)
      or (b.blocker = other and b.person = one)
  );
$$;

-- Who has the app open. Older than two minutes or so means that they don't.
create table if not exists public.presence (
  user_id uuid primary key references public.people (user_id) on delete cascade,
  seen_at timestamptz not null default now(),
  doing jsonb
);
alter table public.presence enable row level security;
revoke all on public.presence from public, anon, authenticated;

-- Who the first ten accounts were. A place stays taken when its account is
-- deleted, without saying whose it was, so nobody after it moves up.
create table if not exists public.first_members (
  place smallint primary key check (place between 1 and 10),
  user_id uuid unique references auth.users (id) on delete set null
);
alter table public.first_members enable row level security;
revoke all on public.first_members from public, anon, authenticated;

-- Gives a new account the next place. Whatever goes wrong here, signing up
-- must not fail for it.
create or replace function public.take_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.first_members) < 10 then
    -- One at a time, or two could be given the same
    perform pg_advisory_xact_lock(hashtext('public.first_members'));
    insert into public.first_members (place, user_id)
    select coalesce(max(m.place), 0) + 1, new.id
    from public.first_members m
    having coalesce(max(m.place), 0) < 10;
  end if;
  return null;
exception when others then
  raise warning 'No place for a new account: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.take_place() from public, anon, authenticated;

create or replace trigger take_place
  after insert on auth.users
  for each row execute function public.take_place();

-- Those who were there before this table was
insert into public.first_members (place, user_id)
select row_number() over (order by u.created_at, u.id), u.id
from auth.users u
where not exists (select 1 from public.first_members)
order by u.created_at, u.id
limit 10;

-- "3rd member" and "Day One" for the first ten accounts, then the titles given
-- by hand; used by `my_page` and `person`
create or replace function public.titles_of(who uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
      when m.place is not null
      then array[to_char(m.place, 'FM99th') || ' member']
        || case when 'Day One' = any (p.titles) then '{}' else array['Day One'] end
      else '{}'
    end || p.titles
  from public.people p
  left join public.first_members m on m.user_id = p.user_id
  where p.user_id = who;
$$;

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
    'shows', p.shows,
    'titles', public.titles_of(p.user_id),
    'face', p.face
  )
  from public.people p
  where p.user_id = (select auth.uid());
$$;

-- Used by the two after it. Addresses of pictures are only taken from where
-- nobody can upload their own, or they would tell who looks; one's own are kept
-- themselves. Parts that aren't to be shown are never kept.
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
  own constant text := '^data:image/(webp|jpeg|png|avif);base64,[A-Za-z0-9+/]+={0,2}$';
  own_allowed boolean := exists (
    select 1 from public.people p
    where p.user_id = owner and 'pictures' = any (p.shows)
  );
begin
  if jsonb_typeof(page) is distinct from 'object'
    or octet_length(page::text) > 340000
    or octet_length((page - 'picture' - 'banner')::text) > 60000
    or length(new_name) > 40
    or length(new_bio) > 300
  then
    raise exception 'Too large' using errcode = '22023';
  end if;
  if own_allowed and length(new_picture) <= 100040 and new_picture ~ own then
    null;
  elsif own_allowed and new_picture !~ '\.\.' and new_picture
    ~ '^https://s4\.anilist\.co/file/anilistcdn/user/avatar/[A-Za-z0-9_/.-]{1,200}$'
  then
    -- AniList's own copy of it, so nobody else learns who looks.
    null;
  elsif new_picture !~ '^https://s4\.anilist\.co/file/anilistcdn/character/[A-Za-z0-9_/.-]{1,200}$'
    or new_picture ~ '\.\.'
  then
    new_picture := null;
  end if;
  if own_allowed and length(new_banner) <= 173376 and new_banner ~ own then
    null;
  elsif new_banner !~ '^https://(s4\.anilist\.co/file/anilistcdn/media|artworks\.thetvdb\.com/banners|media\.kitsu\.(app|io)/(anime|manga))/[A-Za-z0-9_/.-]{1,200}$'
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
    ) || coalesce(
      -- Not every computer is logged in to AniList, so they stay without it.
      (
        select jsonb_object_agg(kept, p.parts -> kept)
        from unnest(array['anilist', 'anilist_lists']) kept
        where kept = any (p.shows) and not page ? kept and p.parts ? kept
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
    where s in ('pictures', 'favorites', 'stats', 'last', 'anilist',
      'anilist_lists', 'online', 'online_friends')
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

-- Gives someone titles, shown on their profile, instead of those they had:
--   select public.give_titles('someone', array['Day One', 'Tester']);
-- Only from the SQL Editor; the app can't. They stay when the username changes.
create or replace function public.give_titles(wanted text, given text[])
returns text[]
language plpgsql
set search_path = ''
as $$
begin
  if cardinality(given) > 6 or exists (
    select 1 from unnest(given) t
    where t is null or length(btrim(t)) not between 1 and 24
  ) then
    raise exception 'At most 6 titles of 24 letters' using errcode = '22023';
  end if;
  update public.people p
  set titles = coalesce(given, '{}'), changed_at = now()
  where p.username = lower(wanted);
  if not found then
    raise exception 'Nobody is called %', wanted using errcode = 'P0002';
  end if;
  return coalesce(given, '{}');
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
    and not public.apart(p.user_id, (select auth.uid()))
  order by
    p.username = w desc,
    lower(p.name) = w desc,
    starts_with(p.username, w) desc,
    starts_with(lower(p.name), w) desc,
    p.username
  limit 30;
$$;

-- Whom to follow at first, as set by hand
create or replace function public.suggested_people()
returns table (username text, name text, bio text, picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.name, p.bio, p.picture
  from public.people p
  join auth.users u on u.id = p.user_id
  where (select auth.uid()) is not null
    and p.suggested
    and p.listed
    and not p.hidden
    and p.user_id <> (select auth.uid())
    and not public.apart(p.user_id, (select auth.uid()))
  order by u.created_at
  limit 10;
$$;

-- How many follow someone and whom they follow, only counting those who are
-- public; used by the two after it
create or replace function public.follow_counts(who uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'followers', (
      select count(*) from public.follows f
      join public.people p on p.user_id = f.follower
      where f.person = who and p.listed and not p.hidden
    ),
    'following', (
      select count(*) from public.follows f
      join public.people p on p.user_id = f.person
      where f.follower = who and p.listed and not p.hidden
    )
  );
$$;

-- Whether a profile changed since, without all of it or when that was
create or replace function public.person_mark(wanted text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select md5(p.user_id::text || p.changed_at::text
    || public.follow_counts(p.user_id)::text)
  from public.people p
  where (select auth.uid()) is not null
    and p.username = lower(wanted)
    and p.listed
    and not p.hidden
    and not public.apart(p.user_id, (select auth.uid()));
$$;

create or replace function public.person(wanted text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select p.parts || public.follow_counts(p.user_id) || jsonb_build_object(
    'username', p.username,
    'name', p.name,
    'bio', p.bio,
    'picture', p.picture,
    'banner', p.banner,
    'mark', public.person_mark(p.username),
    'face', p.face,
    'titles', public.titles_of(p.user_id),
    -- The day is nobody's business.
    'since', to_char(u.created_at, 'YYYY-MM-"15"')
  )
  from public.people p
  join auth.users u on u.id = p.user_id
  where (select auth.uid()) is not null
    and p.username = lower(wanted)
    and p.listed
    and not p.hidden
    and not public.apart(p.user_id, (select auth.uid()));
$$;

-- Follows someone public, at most 200, or no longer
create or replace function public.follow(wanted text, follows boolean)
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
  if follows is not true then
    delete from public.follows f
    using public.people p
    where f.follower = me and f.person = p.user_id
      and p.username = lower(wanted);
    return;
  end if;
  -- One at a time, or several at once could get past the limit.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  if (select count(*) from public.follows f where f.follower = me) >= 200 then
    raise exception 'Too many' using errcode = '54000';
  end if;
  insert into public.follows (follower, person)
  select me, p.user_id
  from public.people p
  where p.username = lower(wanted) and p.listed and not p.hidden
    and p.user_id <> me and not public.apart(p.user_id, me)
  on conflict do nothing;
end;
$$;

-- Those one follows, with the titles they show, and who follows back. Nobody
-- private is among them, nor is a private one followed by anyone. Pictures of
-- their own are long, so there is only a mark of them: see `faces`.
create or replace function public.my_circle()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select f.person as id from public.follows f
    where f.follower = (select auth.uid())
  ),
  theirs as (
    select f.follower as id, f.followed_at from public.follows f
    join public.people p on p.user_id = f.follower
    where f.person = (select auth.uid())
      and p.listed and not p.hidden
      and exists (
        select 1 from public.people me
        where me.user_id = f.person and me.listed and not me.hidden
      )
    order by f.follower in (select id from mine) desc, f.followed_at desc
    limit 400
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'username', p.username,
      'name', p.name,
      'bio', p.bio,
      'picture', case when p.picture like 'https:%' then p.picture end,
      'face', case when p.picture like 'data:%' then md5(p.picture) end,
      'follows', mine.id is not null,
      'followed', theirs.id is not null,
      'new', coalesce(theirs.followed_at > (
        select me.news_seen_at from public.people me
        where me.user_id = (select auth.uid())
      ), false)
    ) || case
      when mine.id is null then '{}'
      else jsonb_build_object(
        'favorites', p.parts -> 'favorites',
        'last', p.parts -> 'last'
      )
    end
    order by p.username
  ), '[]')
  from public.people p
  left join mine on mine.id = p.user_id
  left join theirs on theirs.id = p.user_id
  where p.listed and not p.hidden
    and (mine.id is not null or theirs.id is not null);
$$;

-- Who follows someone, or whom they follow (`which` is followers or following):
-- the 200 newest, without the private ones. Pictures as in `my_circle`
create or replace function public.circle_of(wanted text, which text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with them as (
    select user_id from public.people
    where (select auth.uid()) is not null
      and username = lower(wanted) and listed and not hidden
      and not public.apart(user_id, (select auth.uid()))
  ),
  found as (
    select f.follower as id, f.followed_at from public.follows f
    join them on f.person = them.user_id
    where which = 'followers'
    union all
    select f.person, f.followed_at from public.follows f
    join them on f.follower = them.user_id
    where which = 'following'
  ),
  newest as (
    select p.*, found.followed_at
    from found join public.people p on p.user_id = found.id
    where p.listed and not p.hidden
      and not public.apart(p.user_id, (select auth.uid()))
    order by found.followed_at desc, p.username
    limit 200
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'username', n.username,
      'name', n.name,
      'bio', n.bio,
      'picture', case when n.picture like 'https:%' then n.picture end,
      'face', case when n.picture like 'data:%' then md5(n.picture) end
    )
    order by n.followed_at desc, n.username
  ), '[]')
  from newest n;
$$;

-- Asked about once a minute while the app is open. Says that one is online and
-- what one is doing, if one's profile shows that, and is told the same of
-- those one follows. `news` is another one when somebody followed one or
-- recommended something, or no longer does.
create or replace function public.here(doing jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  now_doing jsonb;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if jsonb_typeof(doing) = 'object' and octet_length(doing::text) <= 3000 then
    now_doing := jsonb_build_object(
      'kind', doing -> 'kind',
      'title', doing -> 'title',
      'path', doing -> 'path',
      'note', doing -> 'note'
    );
  end if;
  if exists (
    select 1 from public.people p
    where p.user_id = me and p.listed and not p.hidden
      and 'online' = any (p.shows)
  ) then
    insert into public.presence as o (user_id, seen_at, doing)
    values (me, now(), now_doing)
    on conflict (user_id) do update
    set seen_at = excluded.seen_at, doing = excluded.doing;
  else
    delete from public.presence o where o.user_id = me;
  end if;
  return jsonb_build_array(jsonb_build_object('news', md5(concat_ws(' ',
    (select count(*) from public.follows f where f.person = me),
    (select max(f.followed_at) from public.follows f where f.person = me),
    (
      select count(*) from public.tips t
      where t.receiver = me and not t.dropped
    ),
    (select max(t.id) from public.tips t where t.receiver = me)
  )))) || (
    select coalesce(jsonb_agg(
      jsonb_build_object('username', p.username, 'doing', o.doing)
    ), '[]')
    from public.follows f
    join public.people p on p.user_id = f.person
    join public.presence o on o.user_id = p.user_id
    where f.follower = me and p.listed and not p.hidden
      and 'online' = any (p.shows)
      and o.seen_at > now() - interval '130 seconds'
      and (
        not 'online_friends' = any (p.shows)
        or exists (
          select 1 from public.follows back
          where back.follower = f.person and back.person = me
        )
      )
  );
end;
$$;

-- When the app is closed
create or replace function public.gone()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.presence o where o.user_id = (select auth.uid());
$$;

-- Blocks someone, or no longer. Neither follows the other after it, and what
-- they recommended each other is gone.
create or replace function public.block(wanted text, blocks boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  select p.user_id into other from public.people p
  where p.username = lower(wanted) and p.user_id <> me;
  if other is null then
    return;
  end if;
  if blocks is not true then
    delete from public.blocks b where b.blocker = me and b.person = other;
    return;
  end if;
  if (select count(*) from public.blocks b where b.blocker = me) >= 1000 then
    raise exception 'Too many' using errcode = '54000';
  end if;
  insert into public.blocks (blocker, person) values (me, other)
  on conflict do nothing;
  delete from public.follows f
  where (f.follower = me and f.person = other)
    or (f.follower = other and f.person = me);
  delete from public.tips t
  where (t.sender = me and t.receiver = other)
    or (t.sender = other and t.receiver = me);
end;
$$;

-- Those one blocked, to take it back
create or replace function public.my_blocks()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('username', p.username, 'name', p.name)
    order by b.blocked_at desc
  ), '[]')
  from public.blocks b
  join public.people p on p.user_id = b.person
  where b.blocker = (select auth.uid());
$$;

-- Recommends a title to a friend: each one once, and at most 50 a day
create or replace function public.recommend(
  wanted text, title text, path text, cover text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  friend uuid;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if length(btrim(coalesce(title, ''))) not between 1 and 300
    or coalesce(path, '') !~ '^/[a-z0-9-]{1,40}/(manga|animes|seasons|movies)/[^/?#[:space:]]+$'
    or length(path) > 1000
  then
    raise exception 'Not a title' using errcode = '22023';
  end if;
  select p.user_id into friend
  from public.people p
  join public.follows mine on mine.follower = me and mine.person = p.user_id
  join public.follows theirs
    on theirs.follower = p.user_id and theirs.person = me
  join public.people own on own.user_id = me
  where p.username = lower(wanted) and p.listed and not p.hidden
    and own.listed and not own.hidden;
  if friend is null then
    raise exception 'Not a friend' using errcode = '22023';
  end if;
  if (
    select count(*) from public.tips t
    where t.sender = me and t.sent_at > now() - interval '1 day'
  ) >= 50 then
    raise exception 'Too many' using errcode = '54000';
  end if;
  insert into public.tips (sender, receiver, title, path, cover)
  values (
    me, friend, btrim(recommend.title), recommend.path,
    case
      when recommend.cover like 'https://%' and length(recommend.cover) <= 600
      then recommend.cover
    end
  )
  on conflict do nothing;
end;
$$;

-- What was recommended to someone, the newest 50
create or replace function public.my_tips()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', n.id,
      'title', n.title,
      'path', n.path,
      'coverURL', n.cover,
      'username', n.username,
      'name', n.name,
      'new', n.is_new
    )
    order by n.id desc
  ), '[]')
  from (
    select t.*, p.username, p.name, t.sent_at > me.news_seen_at as is_new
    from public.tips t
    join public.people p on p.user_id = t.sender
    join public.people me on me.user_id = t.receiver
    where t.receiver = (select auth.uid()) and not t.dropped
      and p.listed and not p.hidden
    order by t.id desc
    limit 50
  ) n;
$$;

-- Puts one away, or takes it back out
create or replace function public.drop_tip(tip bigint, away boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tips t set dropped = coalesce(away, true)
  where t.id = tip and t.receiver = (select auth.uid());
$$;

-- Nothing is new any more.
create or replace function public.news_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.people p set news_seen_at = now()
  where p.user_id = (select auth.uid());
$$;

-- The pictures of these, at most 50
create or replace function public.faces(names text[])
returns table (username text, picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.picture
  from public.people p
  where (select auth.uid()) is not null
    and p.username = any (names[1:50])
    and p.listed
    and not p.hidden
    and not public.apart(p.user_id, (select auth.uid()));
$$;

-- A picture of someone's own as a picture, for Discord, which only shows what
-- has an address. Anyone may ask, but only by its md5, which nobody can guess
-- and only those who see the profile are told. It ends with the picture.
do $$
begin
  create domain public."*/*" as bytea;
exception when duplicate_object then
  null;
end;
$$;
create or replace function public.face(of text)
returns public."*/*"
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_picture text;
begin
  select p.picture into found_picture
  from public.people p
  where p.face = face.of and p.listed and not p.hidden
  limit 1;
  if found_picture is null then
    raise sqlstate 'PT404' using message = 'No such picture';
  end if;
  perform set_config('response.headers', jsonb_build_array(
    jsonb_build_object('Content-Type', substring(found_picture from 6 for
      position(';' in found_picture) - 6)),
    jsonb_build_object('Cache-Control', 'public, max-age=86400'),
    jsonb_build_object('X-Content-Type-Options', 'nosniff')
  )::text, true);
  return decode(split_part(found_picture, ',', 2), 'base64');
end;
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
  if reason not in ('name', 'words', 'pictures', 'pretends', 'other') or reason is null then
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
revoke all on function public.give_titles(text, text[])
  from public, anon, authenticated;
revoke all on function public.titles_of(uuid) from public, anon, authenticated;
revoke all on function public.suggested_people() from public, anon;
revoke all on function public.my_page() from public, anon;
revoke all on function public.open_page(text, text[], jsonb) from public, anon;
revoke all on function public.update_page(jsonb) from public, anon;
revoke all on function public.close_page() from public, anon;
revoke all on function public.find_people(text) from public, anon;
revoke all on function public.person(text) from public, anon;
revoke all on function public.person_mark(text) from public, anon;
revoke all on function public.follow(text, boolean) from public, anon;
revoke all on function public.follow_counts(uuid)
  from public, anon, authenticated;
revoke all on function public.circle_of(text, text) from public, anon;
revoke all on function public.my_circle() from public, anon;
revoke all on function public.apart(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.block(text, boolean) from public, anon;
revoke all on function public.my_blocks() from public, anon;
revoke all on function public.recommend(text, text, text, text) from public, anon;
revoke all on function public.my_tips() from public, anon;
revoke all on function public.drop_tip(bigint, boolean) from public, anon;
revoke all on function public.news_seen() from public, anon;
revoke all on function public.here(jsonb) from public, anon;
revoke all on function public.gone() from public, anon;
revoke all on function public.faces(text[]) from public, anon;
revoke all on function public.face(text) from public;
revoke all on function public.report_person(text, text) from public, anon;
grant execute on function public.my_page() to authenticated;
grant execute on function public.suggested_people() to authenticated;
grant execute on function public.open_page(text, text[], jsonb) to authenticated;
grant execute on function public.update_page(jsonb) to authenticated;
grant execute on function public.close_page() to authenticated;
grant execute on function public.find_people(text) to authenticated;
grant execute on function public.person(text) to authenticated;
grant execute on function public.person_mark(text) to authenticated;
grant execute on function public.follow(text, boolean) to authenticated;
grant execute on function public.circle_of(text, text) to authenticated;
grant execute on function public.my_circle() to authenticated;
grant execute on function public.block(text, boolean) to authenticated;
grant execute on function public.my_blocks() to authenticated;
grant execute on function public.recommend(text, text, text, text) to authenticated;
grant execute on function public.my_tips() to authenticated;
grant execute on function public.drop_tip(bigint, boolean) to authenticated;
grant execute on function public.news_seen() to authenticated;
grant execute on function public.here(jsonb) to authenticated;
grant execute on function public.gone() to authenticated;
grant execute on function public.faces(text[]) to authenticated;
grant execute on function public.face(text) to anon, authenticated;
grant execute on function public.report_person(text, text) to authenticated;
