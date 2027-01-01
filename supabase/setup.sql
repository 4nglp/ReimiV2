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
-- The one they made themselves, see `name_title`
alter table public.people
  add column if not exists own_title text;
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

-- Whether someone has the title "Day One": one of the first ten, or by hand
create or replace function public.is_day_one(who uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.first_members m where m.user_id = who
  ) or exists (
    select 1 from public.people p
    where p.user_id = who and 'Day One' = any (p.titles)
  );
$$;

-- "3rd member" and "Day One" for the first ten accounts, then the titles given
-- by hand, and last their own; used by `my_page` and `person`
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
    end || p.titles || case
      when p.own_title <> all (p.titles) and public.is_day_one(who)
      then array[p.own_title]
      else '{}'
    end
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
    'dayOne', public.is_day_one(p.user_id),
    'ownTitle', p.own_title,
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

-- What is left of a title when only its letters and numbers count, so that
-- "Night Reader" and "night-reader!" are the same
create or replace function public.title_key(title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(normalize(title, NFKD)),
    E'[\u0300-\u036f\u0653-\u0655\\s.,!?''&+-]', '', 'g');
$$;

-- Those with "Day One" make a title of their own, or change it; empty takes it
-- away. It can't be one that says who someone is here, nor one that is there
-- already, given or made.
create or replace function public.name_title(wanted text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  new_title text := btrim(regexp_replace(
    left(coalesce(wanted, ''), 200), '\s+', ' ', 'g'));
  plain text;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if not public.is_day_one(me) then
    raise exception 'title:day one' using errcode = '42501';
  end if;
  if new_title <> '' then
    if length(new_title) not between 2 and 24 then
      raise exception 'title:length' using errcode = '22023';
    end if;
    -- Latin, Arabic, Japanese and Chinese; letters of others look like these.
    if new_title !~ E'^[A-Za-z0-9\u00c0-\u024f\u0621-\u064a\u0660-\u0669\u3041-\u30fe\u4e00-\u9fff .,!?''&+-]+$'
      or new_title !~ E'[A-Za-z\u00c0-\u024f\u0621-\u064a\u3041-\u30fe\u4e00-\u9fff]'
    then
      raise exception 'title:letters' using errcode = '22023';
    end if;
    -- Without accents, spaces and numbers that stand for letters
    plain := regexp_replace(
      translate(lower(normalize(new_title, NFKD)), '013457', 'oieast'),
      '[^a-z]', '', 'g');
    if plain ~ '^(the|a|co|real|head|lead|chief|main|super|reimi|app)*(creator|maker|developer|dev|founder|owner|boss|admin|administrator|mod|moderator|staff|support|team|official|tester|dayone|modwithoutpower|system|bot)s?(of|for|at|the|reimi|app)*$'
      or lower(new_title) ~ '[0-9] *(st|nd|rd|th)? *member'
    then
      raise exception 'title:taken' using errcode = '22023';
    end if;
    -- One at a time, or two could get the same
    perform pg_advisory_xact_lock(hashtext('public.name_title'));
    if exists (
      select 1 from public.people p
      where (p.user_id <> me
          and public.title_key(p.own_title) = public.title_key(new_title)
          and public.is_day_one(p.user_id))
        or exists (
          select 1 from unnest(p.titles) t
          where public.title_key(t) = public.title_key(new_title)
        )
    ) then
      raise exception 'title:used' using errcode = '22023';
    end if;
  end if;
  update public.people p
  set own_title = nullif(new_title, ''), changed_at = now()
  where p.user_id = me;
  return public.my_page();
end;
$$;

-- Makes it private, and forgets everything but the username. What they wrote
-- to friends stays, but nobody sees it until they are public again.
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
    own_title = null,
    changed_at = now()
  where p.user_id = auth.uid();
  -- What they said to everyone goes too.
  perform public.lock_room('');
  update public.messages m
  set words = '', gone = 'sender', rev = nextval('public.message_rev')
  where m.sender = auth.uid() and m.room = ''
    and m.gone is distinct from 'mod' and m.gone is distinct from 'sender';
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
    'ownTitle', case when public.is_day_one(p.user_id) then p.own_title end,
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
-- recommended something, or no longer does; `chat` when somebody wrote one or
-- meant one in the room of everyone, or a moderator has something to look at.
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
  )), 'chat', md5(concat_ws(' ',
    (
      select max(m.id) from public.messages m
      where m.receiver = me and m.gone is null
    ),
    (select sum(c.up_to) from public.chat_seen c where c.user_id = me),
    (
      select max(n.message) from public.mentions n
      join public.messages m on m.id = n.message
      where n.person = me and m.gone is null
    ),
    (select p.mentions_seen from public.people p where p.user_id = me),
    (
      select max(r.reported_at) from public.message_reports r
      where r.settled_at is null and public.is_mod(me)
    )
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
revoke all on function public.is_day_one(uuid) from public, anon, authenticated;
revoke all on function public.title_key(text) from public, anon, authenticated;
revoke all on function public.name_title(text) from public, anon;
grant execute on function public.name_title(text) to authenticated;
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

-- Chat: one room for everyone, and one for every two friends. Everything goes
-- through the functions below, as with the profiles.
alter table public.people
  -- Only given by hand, with `make_mod`
  add column if not exists mod boolean not null default false;

-- Another one with every change to a message, so that the app only has to ask
-- for what came after the last
create sequence if not exists public.message_rev;
revoke all on sequence public.message_rev from public, anon, authenticated;

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  rev bigint not null default nextval('public.message_rev'),
  -- Empty for the room of everyone, otherwise see `room_of`
  room text not null,
  sender uuid not null references public.people (user_id) on delete cascade,
  receiver uuid references public.people (user_id) on delete cascade,
  words text not null,
  sent_at timestamptz not null default now(),
  -- Taken away by whoever sent it, a moderator, or for now by three reports.
  -- It stays for a week without its words, so that open chats hear of it.
  gone text check (gone in ('sender', 'mod', 'reports')),
  gone_by uuid
);
create index if not exists messages_rev on public.messages (room, rev);
create index if not exists messages_id on public.messages (room, id);
create index if not exists messages_sender on public.messages (sender, sent_at);
create index if not exists messages_receiver on public.messages (receiver, id);
create index if not exists messages_gone on public.messages (sent_at)
  where gone is not null;
alter table public.messages enable row level security;
revoke all on public.messages from public, anon, authenticated;

-- Which message of the same room one answers. It may be gone.
alter table public.messages
  add column if not exists reply_to bigint;

-- Who is meant by a message there: named with @, or answered
create table if not exists public.mentions (
  message bigint not null references public.messages (id) on delete cascade,
  person uuid not null references public.people (user_id) on delete cascade,
  -- Only answered, not named
  answered boolean not null default false,
  primary key (message, person)
);
create index if not exists mentions_person
  on public.mentions (person, message);
alter table public.mentions enable row level security;
revoke all on public.mentions from public, anon, authenticated;
-- Up to which message they saw those
alter table public.people
  add column if not exists mentions_seen bigint not null default 0;

-- Up to which message someone read what another wrote them
create table if not exists public.chat_seen (
  user_id uuid not null references public.people (user_id) on delete cascade,
  other uuid not null references public.people (user_id) on delete cascade,
  up_to bigint not null,
  primary key (user_id, other)
);
create index if not exists chat_seen_other on public.chat_seen (other);
alter table public.chat_seen enable row level security;
revoke all on public.chat_seen from public, anon, authenticated;

-- Those who can't write in the room of everyone for a while
create table if not exists public.mutes (
  user_id uuid primary key references public.people (user_id) on delete cascade,
  until timestamptz not null,
  muted_by uuid,
  muted_at timestamptz not null default now()
);
alter table public.mutes enable row level security;
revoke all on public.mutes from public, anon, authenticated;

-- With a copy of the words, as the message may be deleted
create table if not exists public.message_reports (
  message bigint not null,
  reporter uuid not null references public.people (user_id) on delete cascade,
  person uuid not null references public.people (user_id) on delete cascade,
  everyone boolean not null,
  words text not null,
  reason text not null,
  reported_at timestamptz not null default now(),
  settled_at timestamptz,
  primary key (message, reporter)
);
create index if not exists message_reports_open
  on public.message_reports (reported_at) where settled_at is null;
create index if not exists message_reports_reporter
  on public.message_reports (reporter, reported_at);
create index if not exists message_reports_person
  on public.message_reports (person);
alter table public.message_reports enable row level security;
revoke all on public.message_reports from public, anon, authenticated;

create or replace function public.room_of(one uuid, other uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when other is null then ''
    else least(one, other)::text || ' ' || greatest(one, other)::text
  end;
$$;

-- One change to a room at a time. Otherwise a later `rev` could be there
-- before an earlier one, which nobody would ask for any more.
create or replace function public.lock_room(room text)
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('public.messages'), hashtext(room));
$$;

create or replace function public.is_mod(who uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.people p
    where p.user_id = who and p.mod and not p.hidden
  );
$$;

-- Both follow each other, and both are public
create or replace function public.are_friends(one uuid, other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.follows f
    join public.follows back
      on back.follower = f.person and back.person = f.follower
    join public.people a on a.user_id = f.follower
    join public.people b on b.user_id = f.person
    where f.follower = one and f.person = other
      and a.listed and not a.hidden and b.listed and not b.hidden
  );
$$;

-- Why someone can't write there, or nothing
create or replace function public.chat_refusal(who uuid, other uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not exists (
      select 1 from public.people p
      where p.user_id = who and p.listed and not p.hidden
    ) then 'private'
    when other is not null and not public.are_friends(who, other)
      then 'friends'
    when other is null and exists (
      select 1 from public.mutes m where m.user_id = who and m.until > now()
    ) then 'muted'
  end;
$$;

-- What is said beside a message: of their titles, the most special one
create or replace function public.chat_person(who uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username', p.username,
    'name', p.name,
    'picture', case when p.picture like 'https:%' then p.picture end,
    'face', p.face,
    'mod', p.mod,
    'title', best.title,
    'ownTitle', best.title = p.own_title
  )
  from public.people p
  left join lateral (
    select t.title
    from unnest(public.titles_of(who)) with ordinality t (title, place)
    where t.title <> 'Day One'
    order by t.title like '% member', t.place
    limit 1
  ) best on true
  where p.user_id = who;
$$;

-- What is kept no longer: a week of the room of everyone, and what was deleted
create or replace function public.chat_tidy()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.messages m
  where m.room = '' and m.id <= (
    select max(o.id) from public.messages o
    where o.room = '' and o.sent_at < now() - interval '7 days'
  );
  delete from public.messages m
  where m.gone is not null and m.sent_at < now() - interval '7 days';
  delete from public.message_reports r
  where r.settled_at < now() - interval '30 days';
$$;

-- A room, the one of everyone without a name: its newest 50 messages, those
-- before one of them, or with `after` what changed since that `rev`. Nothing if
-- there is nobody of that name.
create or replace function public.chat(
  with_whom text, after bigint, before bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
  this_room text;
  newest bigint;
  found_rows jsonb;
  found_people jsonb;
  last_rev bigint;
  amount int;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if with_whom is not null then
    select p.user_id into other from public.people p
    where p.username = lower(with_whom) and p.user_id <> me
      and p.listed and not p.hidden and not public.apart(p.user_id, me);
    if other is null then
      return null;
    end if;
  end if;
  this_room := public.room_of(me, other);
  select coalesce(max(m.rev), 0) into newest
  from public.messages m where m.room = this_room;

  with picked as (
    select m.*, p.username
    from public.messages m
    join public.people p on p.user_id = m.sender
    where m.room = this_room
      and (
        m.sender = me
        or (p.listed and not p.hidden and not public.apart(p.user_id, me))
      )
      and (other is not null or m.sent_at > now() - interval '7 days')
      and case
        when after > 0 then m.rev > after
        else m.gone is null and (coalesce(before, 0) = 0 or m.id < before)
      end
    order by
      case when after > 0 then m.rev end,
      m.id desc
    limit case when after > 0 then 200 else 50 end
  )
  select
    coalesce(jsonb_agg(
      case
        when k.gone is not null
        then jsonb_build_object('id', k.id, 'gone', true)
        else jsonb_build_object(
          'id', k.id,
          'username', k.username,
          'words', k.words,
          'at', round(extract(epoch from k.sent_at) * 1000)
        ) || jsonb_build_object(
          'reply', case when k.reply_to is not null then coalesce(
            (
              select jsonb_build_object(
                'id', t.id,
                'username', p.username,
                'name', p.name,
                'words', left(t.words, 200)
              )
              from public.messages t
              join public.people p on p.user_id = t.sender
              where t.id = k.reply_to and t.room = this_room
                and t.gone is null
                and (
                  t.sender = me or (
                    p.listed and not p.hidden
                    and not public.apart(p.user_id, me)
                  )
                )
            ),
            jsonb_build_object('id', k.reply_to)
          ) end
        ) || case when other is not null then '{}' else jsonb_build_object(
          'mentions', (
            select coalesce(jsonb_agg(p.username), '[]')
            from public.mentions n
            join public.people p on p.user_id = n.person
            where n.message = k.id and not n.answered
              and p.listed and not p.hidden
          ),
          'forMe', exists (
            select 1 from public.mentions n
            where n.message = k.id and n.person = me
          )
        ) end
      end
      order by k.id
    ), '[]'),
    max(k.rev),
    count(*),
    (
      select coalesce(jsonb_agg(public.chat_person(s.sender)), '[]')
      from (
        select distinct d.sender from picked d where d.gone is null
      ) s
    )
  into found_rows, last_rev, amount, found_people
  from picked k;

  return jsonb_build_object(
    'messages', found_rows,
    'people', found_people,
    'rev', case
      when after > 0 and amount = 200 then last_rev
      else greatest(newest, coalesce(after, 0))
    end,
    'more', case when after > 0 then null else amount = 50 end,
    'with', case when other is not null then public.chat_person(other) end,
    'refusal', public.chat_refusal(me, other),
    'until', (
      select round(extract(epoch from
        least(m.until, now() + interval '10 years')) * 1000)
      from public.mutes m
      where other is null and m.user_id = me and m.until > now()
    ),
    'mod', public.is_mod(me)
  );
end;
$$;

-- Says something there, also as an answer to another message. What it returns is the number of the message.
drop function if exists public.chat_send(text, text);
create or replace function public.chat_send(
  with_whom text, words text, answers bigint default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
  this_room text;
  why text;
  said text := coalesce(words, '');
  made bigint;
  answered public.messages;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if length(said) > 4000 then
    raise exception 'chat:long' using errcode = '22023';
  end if;
  -- Without what isn't seen or turns the text of others around
  said := regexp_replace(said, E'\r\n?', E'\n', 'g');
  said := regexp_replace(
    said, E'[\u0001-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]',
    '', 'g');
  said := regexp_replace(said, E'\n[ \t]*\n([ \t]*\n)+', E'\n\n', 'g');
  said := regexp_replace(said, E'^\\s+|\\s+$', '', 'g');
  if length(said) > 500 then
    raise exception 'chat:long' using errcode = '22023';
  end if;
  if regexp_replace(
    said, E'[\\s\u00ad\u115f\u1160\u200b-\u200f\u2060-\u2064\u3164\ufeff\uffa0]',
    '', 'g') = ''
  then
    raise exception 'chat:empty' using errcode = '22023';
  end if;
  if with_whom is not null then
    select p.user_id into other from public.people p
    where p.username = lower(with_whom) and p.user_id <> me
      and not public.apart(p.user_id, me);
    if other is null then
      raise exception 'chat:friends' using errcode = '22023';
    end if;
  end if;
  why := public.chat_refusal(me, other);
  if why is not null then
    raise exception 'chat:%', why using errcode = '22023';
  end if;

  -- One at a time, or many at once would all be within the limits
  perform pg_advisory_xact_lock(hashtext('public.chat_send'), hashtext(me::text));
  if other is null and (
    (
      select count(*) from public.messages m
      where m.sender = me and m.room = ''
        and m.sent_at > now() - interval '15 seconds'
    ) >= 5
    or (
      select count(*) from public.messages m
      where m.sender = me and m.room = ''
        and m.sent_at > now() - interval '5 minutes'
    ) >= 40
  ) or (
    select count(*) from public.messages m
    where m.sender = me and m.sent_at > now() - interval '1 minute'
  ) >= 40
  or (
    select count(*) from public.messages m
    where m.sender = me and m.sent_at > now() - interval '1 day'
  ) >= 2000
  then
    raise exception 'chat:fast' using errcode = '54000';
  end if;
  if other is null and exists (
    select 1 from public.messages m
    where m.sender = me and m.room = '' and m.words = said
      and m.sent_at > now() - interval '1 minute'
  ) then
    raise exception 'chat:same' using errcode = '22023';
  end if;

  this_room := public.room_of(me, other);
  perform public.lock_room(this_room);
  if answers is not null then
    select m.* into answered from public.messages m
    where m.id = answers and m.room = this_room and m.gone is null
      and not public.apart(m.sender, me);
  end if;
  insert into public.messages (room, sender, receiver, words, reply_to)
  values (this_room, me, other, said, answered.id)
  returning id into made;
  if other is null then
    -- At most five of those named with @, the first ones
    insert into public.mentions (message, person)
    select made, p.user_id
    from (
      select lower(f.found[1]) as username, min(f.place) as place
      from regexp_matches(
        said, '(?<![A-Za-z0-9_.@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])', 'g'
      ) with ordinality f (found, place)
      group by 1
    ) named
    join public.people p on p.username = named.username
    where p.user_id <> me and p.listed and not p.hidden
      and not public.apart(p.user_id, me)
    order by named.place
    limit 5;
    if answered.sender <> me then
      insert into public.mentions (message, person, answered)
      values (made, answered.sender, true)
      on conflict do nothing;
    end if;
  end if;
  -- The newest 1000 of a private one are kept, and 5000 of everyone's.
  if made % 20 = 0 then
    delete from public.messages m
    where m.room = this_room and m.id < (
      select o.id from public.messages o
      where o.room = this_room
      order by o.id desc
      offset case when other is null then 4999 else 999 end
      limit 1
    );
    perform public.chat_tidy();
  end if;
  return made;
end;
$$;

-- Takes away a message of one's own or, in the room of everyone, as a
-- moderator that of anyone.
create or replace function public.chat_remove(message bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  it public.messages;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  select * into it from public.messages m where m.id = message;
  if it.id is null then
    return;
  end if;
  if it.sender <> me and not (it.room = '' and public.is_mod(me)) then
    raise exception 'Not yours' using errcode = '42501';
  end if;
  perform public.lock_room(it.room);
  update public.messages m
  set words = '',
    gone = case when it.sender = me then 'sender' else 'mod' end,
    gone_by = me,
    rev = nextval('public.message_rev')
  where m.id = message and m.gone is distinct from 'mod';
  if it.sender <> me then
    update public.message_reports r set settled_at = now()
    where r.message = chat_remove.message and r.settled_at is null;
  end if;
end;
$$;

-- Up to where one read what someone wrote
create or replace function public.chat_read(with_whom text, up_to bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.chat_seen as s (user_id, other, up_to)
  select me.user_id, p.user_id, least(chat_read.up_to, (
    select max(m.id) from public.messages m
    where m.room = public.room_of(me.user_id, p.user_id)
  ))
  from public.people p, public.people me
  where p.username = lower(with_whom) and p.user_id <> me.user_id
    and me.user_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
      where m.room = public.room_of(me.user_id, p.user_id)
    )
  on conflict (user_id, other) do update
  set up_to = greatest(s.up_to, excluded.up_to);
$$;

-- Up to where one saw who meant them in the room of everyone
create or replace function public.mentions_read(up_to bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.people p
  set mentions_seen = greatest(p.mentions_seen, least(mentions_read.up_to, (
    select coalesce(max(n.message), 0)
    from public.mentions n where n.person = p.user_id
  )))
  where p.user_id = (select auth.uid());
$$;

-- With whom one wrote, the last message of each and how many are new, and who
-- meant one in the room of everyone since one last looked
create or replace function public.my_chats()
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
  perform public.chat_tidy();
  return jsonb_build_object(
    'mod', public.is_mod(me),
    'reports', case when public.is_mod(me) then (
      select count(distinct r.message) from public.message_reports r
      where r.settled_at is null
    ) else 0 end,
    'seen', (
      select p.mentions_seen from public.people p where p.user_id = me
    ),
    'mentions', (
      select coalesce(jsonb_agg(c.line order by c.id desc), '[]')
      from (
        select m.id, public.chat_person(m.sender) || jsonb_build_object(
          'last', m.id,
          'words', left(m.words, 120),
          'answered', n.answered,
          'at', round(extract(epoch from m.sent_at) * 1000)
        ) as line
        from public.mentions n
        join public.messages m on m.id = n.message
        join public.people p on p.user_id = m.sender
        join public.people mine on mine.user_id = me
        where n.person = me and n.message > mine.mentions_seen
          and mine.listed and not mine.hidden
          and m.gone is null and m.sent_at > now() - interval '7 days'
          and p.listed and not p.hidden and not public.apart(m.sender, me)
        order by m.id desc
        limit 50
      ) c
    ),
    'chats', (
      with rooms as (
        select
          case when m.sender = me then m.receiver else m.sender end as other,
          max(m.id) as last
        from public.messages m
        where m.receiver is not null and m.gone is null
          and (m.sender = me or m.receiver = me)
        group by 1
      )
      select coalesce(jsonb_agg(c.line order by c.last desc), '[]')
      from (
        select r.last, public.chat_person(r.other) || jsonb_build_object(
          'last', r.last,
          'words', left(m.words, 120),
          'mine', m.sender = me,
          'at', round(extract(epoch from m.sent_at) * 1000),
          'friend', public.are_friends(me, r.other),
          'unread', (
            select count(*) from public.messages n
            where n.room = m.room and n.receiver = me and n.gone is null
              and n.id > coalesce((
                select s.up_to from public.chat_seen s
                where s.user_id = me and s.other = r.other
              ), 0)
          )
        ) as line
        from rooms r
        join public.messages m on m.id = r.last
        join public.people p on p.user_id = r.other
        where p.listed and not p.hidden and not public.apart(r.other, me)
        order by r.last desc
        limit 100
      ) c
    )
  );
end;
$$;

-- Tells the moderators of a message. Three who do hide one in the room of
-- everyone until a moderator looked at it.
create or replace function public.chat_report(message bigint, reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  it public.messages;
begin
  if me is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;
  if reason is null
    or reason not in ('spam', 'insults', 'adult', 'spoilers', 'other')
  then
    raise exception 'Not a reason' using errcode = '22023';
  end if;
  -- Only those with a profile of their own, so that three are three people
  if public.chat_refusal(me, null) = 'private' then
    raise exception 'chat:private' using errcode = '22023';
  end if;
  select * into it from public.messages m
  where m.id = message and m.gone is null and m.sender <> me
    and (m.room = '' or m.receiver = me);
  if it.id is null then
    return;
  end if;
  if (
    select count(*) from public.message_reports r
    where r.reporter = me and r.reported_at > now() - interval '1 day'
  ) >= 20 then
    raise exception 'Too many' using errcode = '54000';
  end if;
  insert into public.message_reports
    (message, reporter, person, everyone, words, reason)
  values (it.id, me, it.sender, it.room = '', it.words, reason)
  on conflict do nothing;
  if it.room = '' and not public.is_mod(it.sender) then
    perform public.lock_room('');
    update public.messages m
    set gone = 'reports', rev = nextval('public.message_rev')
    where m.id = it.id and m.gone is null and 3 <= (
      select count(*) from public.message_reports r
      where r.message = it.id and r.settled_at is null
    );
  end if;
end;
$$;

-- For moderators: what was reported and not looked at yet
create or replace function public.chat_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_mod(auth.uid()) then
    raise exception 'Not a moderator' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(g.line order by g.newest desc), '[]')
    from (
      select max(r.reported_at) as newest, public.chat_person(r.person)
        || jsonb_build_object(
          'id', r.message,
          'words', min(r.words),
          'everyone', bool_or(r.everyone),
          'reasons', jsonb_agg(distinct r.reason),
          'count', count(*),
          'at', round(extract(epoch from max(r.reported_at)) * 1000),
          'muted', exists (
            select 1 from public.mutes m
            where m.user_id = r.person and m.until > now()
          )
        ) as line
      from public.message_reports r
      where r.settled_at is null
      group by r.message, r.person
      order by newest desc
      limit 50
    ) g
  );
end;
$$;

-- A moderator looked at it and it is fine. One that reports hid is back.
create or replace function public.chat_settle(message bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_mod(auth.uid()) then
    raise exception 'Not a moderator' using errcode = '42501';
  end if;
  update public.message_reports r set settled_at = now()
  where r.message = chat_settle.message and r.settled_at is null;
  perform public.lock_room('');
  update public.messages m
  set gone = null, rev = nextval('public.message_rev')
  where m.id = chat_settle.message and m.gone = 'reports';
end;
$$;

-- A moderator keeps someone from writing in the room of everyone: for so many
-- hours, without a number for good, and with 0 no longer.
create or replace function public.chat_mute(wanted text, hours int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  them uuid;
begin
  if not public.is_mod(me) then
    raise exception 'Not a moderator' using errcode = '42501';
  end if;
  select p.user_id into them from public.people p
  where p.username = lower(wanted) and not p.mod;
  if them is null then
    raise exception 'chat:mod' using errcode = '22023';
  end if;
  if hours <= 0 then
    delete from public.mutes m where m.user_id = them;
    return;
  end if;
  insert into public.mutes as m (user_id, until, muted_by)
  values (
    them,
    coalesce(now() + least(hours, 87600) * interval '1 hour', 'infinity'),
    me
  )
  on conflict (user_id) do update
  set until = excluded.until, muted_by = me, muted_at = now();
end;
$$;

-- Makes someone a moderator, or no longer:
--   select public.make_mod('someone', true);
-- Only from the SQL Editor; the app can't.
create or replace function public.make_mod(wanted text, is_one boolean)
returns text
language plpgsql
set search_path = ''
as $$
begin
  update public.people p set mod = coalesce(is_one, false)
  where p.username = lower(wanted);
  if not found then
    raise exception 'Nobody is called %', wanted using errcode = 'P0002';
  end if;
  return lower(wanted) || case when is_one then ' is a moderator' else ' is no moderator' end;
end;
$$;

revoke all on function public.room_of(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.lock_room(text) from public, anon, authenticated;
revoke all on function public.is_mod(uuid) from public, anon, authenticated;
revoke all on function public.are_friends(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.chat_refusal(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.chat_person(uuid)
  from public, anon, authenticated;
revoke all on function public.chat_tidy() from public, anon, authenticated;
revoke all on function public.make_mod(text, boolean)
  from public, anon, authenticated;
revoke all on function public.chat(text, bigint, bigint) from public, anon;
revoke all on function public.chat_send(text, text, bigint) from public, anon;
revoke all on function public.chat_remove(bigint) from public, anon;
revoke all on function public.chat_read(text, bigint) from public, anon;
revoke all on function public.my_chats() from public, anon;
revoke all on function public.mentions_read(bigint) from public, anon;
grant execute on function public.mentions_read(bigint) to authenticated;
revoke all on function public.chat_report(bigint, text) from public, anon;
revoke all on function public.chat_reports() from public, anon;
revoke all on function public.chat_settle(bigint) from public, anon;
revoke all on function public.chat_mute(text, int) from public, anon;
grant execute on function public.chat(text, bigint, bigint) to authenticated;
grant execute on function public.chat_send(text, text, bigint) to authenticated;
grant execute on function public.chat_remove(bigint) to authenticated;
grant execute on function public.chat_read(text, bigint) to authenticated;
grant execute on function public.my_chats() to authenticated;
grant execute on function public.chat_report(bigint, text) to authenticated;
grant execute on function public.chat_reports() to authenticated;
grant execute on function public.chat_settle(bigint) to authenticated;
grant execute on function public.chat_mute(text, int) to authenticated;
