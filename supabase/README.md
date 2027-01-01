# Accounts

Reimi's accounts and what they save are in a Supabase project. Until the app
knows of one, there is no Account in Settings and nothing leaves the computer.

1. Make a project on [supabase.com](https://supabase.com/dashboard).
2. In its **SQL Editor**, paste all of `setup.sql` and run it.
3. In **Authentication > URL Configuration**, add `http://127.0.0.1:47823/` to
   the redirect URLs. The app waits there for the browser.
4. In **Authentication > Providers > Google**, copy the callback URL.
5. In the [Google Cloud console](https://console.cloud.google.com/auth/clients),
   make an OAuth client of the type **Web application**, with that callback URL
   among its authorized redirect URIs. Paste its client ID and secret into the
   Google page in Supabase, and turn it on. The secret goes nowhere else.
6. In Google's **Audience**, add who may log in as test users, up to 100.
   Publishing the app opens it to everyone, but Google asks for the addresses
   of a homepage and a privacy policy first (under **Branding**).
7. Put the project's URL and its **publishable** key (`sb_publishable_...`) into
   `PROJECT` and `KEY` in `src/renderer/lib/cloud.ts`. Both may be public. The
   secret key (`sb_secret_...`) must never be in the app.

A free project is paused after a week in which nobody uses it, and is started
again from its dashboard. The app goes on without it meanwhile.

## Public profiles

`setup.sql` has them too; a project made before them needs all of it run once
more, which changes nothing else. Until then the app says that they aren't
available yet.

Reports are in the table `reports`, in the **Table Editor**. This lists them in
the **SQL Editor**, those reported by the most people first:

```sql
select p.username, p.name, p.bio, count(*), array_agg(distinct r.reason)
from reports r join people p on p.user_id = r.person
where not p.hidden
group by p.user_id order by count(*) desc;
```

To hide a profile, set its `hidden` in the table `people` to true. Whoever it
belongs to is told so in the app, and can't undo it.

## Titles

Titles such as "Tester" are shown on someone's profile. Only you can give them,
in the **SQL Editor**, to anyone who has a username:

```sql
select give_titles('someone', array['Developer', 'Tester']);
```

They take the place of those they had, so name all of them; `'{}'` takes them
away. At most six, of up to 24 letters each. They stay when the username changes.

The first ten accounts have "1st member" to "10th member" and "Day One" before
those by themselves, by when they were made. Nobody after them gets either: the
places are kept in the table `first_members`, and one whose account is deleted
stays taken. Someone later can still be given both by hand, which also lets them
make a title of their own:

```sql
select give_titles('someone', array['14th member', 'Day One']);
```

Everyone with "Day One" can also make one title of their own in the app, which
offers it once. `name_title` refuses those that say who someone is here, such as
"Developer", and those somebody has already, but it knows no bad words. This
takes one away:

```sql
update people set own_title = null where username = 'someone';
```

## Chat

`setup.sql` has it too. Its limits are in `chat_send`, and how long messages are
kept in `chat_tidy`.

Moderators can delete messages in the chat of everyone, mute people there and
see what was reported, all in the app. Only you can make someone one, in the
**SQL Editor**, and with `false` no longer:

```sql
select make_mod('someone', true);
```

They never see private messages, apart from one that was reported. They can't
mute each other. A mute belongs to the account, so it is gone if someone deletes
theirs and makes another.

## Suggested people

The People page suggests the profiles whose `suggested` is true in the table
`people`, to everyone who doesn't follow them yet.
