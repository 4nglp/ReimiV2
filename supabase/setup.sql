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
