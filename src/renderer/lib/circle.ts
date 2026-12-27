import { useEffect, useMemo } from 'react';
import { say } from '../components/ui/Toast';
import { normalize } from './anilist';
import { CloudError, askCloud, hasCloud } from './cloud';
import { entryAt } from './entryLink';
import { forget } from './load';
import { online } from './online';
import { Entry, Found, facesOf, problemOf, readCircle } from './people';
import createSignal from './signal';
import { cloudUser, publicPage } from './store';
import { isAnimeSource } from '../sources/anime';
import { isNovel } from '../sources/manga';

/** Someone one follows, or who follows back */
export type Known = Found & {
  /** One follows them */
  follows: boolean;
  /** They follow back */
  followed: boolean;
  /** Follows since one last looked who does */
  fresh: boolean;
  /** What is on the profile of those one follows */
  titles: Entry[];
};

/** `null` while it isn't known; it is never kept on the computer */
export const circle = createSignal<{ user: string; people: Known[] } | null>(
  null,
);

/** Another one when someone was blocked, or no longer is */
export const blockChanges = createSignal(0);

export const isFriend = ({ follows, followed }: Known) => follows && followed;

/** What someone is to whoever uses the app */
export function relationOf(known?: Known) {
  if (!known) return '';
  if (isFriend(known)) return 'Friend';
  return known.follows ? 'Following' : 'Follows you';
}

export const inCircle = (all: Known[] | undefined, username: string) =>
  all?.find((one) => one.username === username);

const userId = () => {
  const user = cloudUser.get();
  return hasCloud && user && !user.expired && online.get() ? user.id : '';
};

let askedAt = 0;
/** Raised with every change here, as an answer from before it is out of date */
let changes = 0;
let asking: Promise<void> | undefined;

async function ask() {
  const user = userId();
  if (!user) return;
  const before = changes;
  askedAt = Date.now();
  const rows = await askCloud<unknown>('/rest/v1/rpc/my_circle', {});
  const people = await facesOf(readCircle(rows));
  if (before !== changes || cloudUser.get()?.id !== user) return;
  circle.set({ user, people });
}

/** Looks again, unless it did less than `age` ago */
export function lookAround(age = 0) {
  if (Date.now() - askedAt < age) return asking ?? Promise.resolve();
  asking ??= ask()
    .catch((error) => {
      // The database may not know of it yet.
      if (problemOf(error) !== 'missing') console.error(error);
    })
    .finally(() => {
      asking = undefined;
    });
  return asking;
}

const withPerson = (all: Known[], person: Found, follows: boolean) => {
  const known = inCircle(all, person.username);
  if (known) {
    return all
      .map((one) => (one === known ? { ...one, follows } : one))
      .filter((one) => one.follows || one.followed);
  }
  return follows
    ? [
        ...all,
        { ...person, follows, followed: false, fresh: false, titles: [] },
      ]
    : all;
};

/** Shown at once; it goes back if the database refuses. */
export async function follow(person: Found, follows: boolean) {
  const before = circle.get();
  if (!before) return;
  changes += 1;
  const change = changes;
  circle.set({
    ...before,
    people: withPerson(before.people, person, follows),
  });
  try {
    await askCloud('/rest/v1/rpc/follow', {
      wanted: person.username,
      follows,
    });
  } catch (error) {
    console.error(error);
    const now = circle.get();
    if (now?.user === before.user && change === changes) {
      circle.set({ ...now, people: withPerson(now.people, person, !follows) });
    }
    const full = error instanceof CloudError && error.message.includes('54000');
    say(
      full
        ? 'You follow 200 people already, which is the most'
        : "That didn't work. Try again in a minute.",
    );
  }
  // One that began before this has an older answer.
  await asking;
  if (change === changes) await lookAround();
}

/** Nobody is new any more. */
export function setSeen() {
  const now = circle.get();
  if (!now?.people.some(({ fresh }) => fresh)) return;
  circle.set({
    ...now,
    people: now.people.map((one) => ({ ...one, fresh: false })),
  });
}

/** Ends following both ways, and hides each from the other. False if it failed */
export async function block(username: string, blocks: boolean) {
  changes += 1;
  try {
    await askCloud('/rest/v1/rpc/block', { wanted: username, blocks });
  } catch (error) {
    console.error(error);
    say("That didn't work. Try again in a minute.");
    return false;
  }
  const now = circle.get();
  if (now && blocks) {
    circle.set({
      ...now,
      people: now.people.filter((one) => one.username !== username),
    });
  }
  blockChanges.set(blockChanges.get() + 1);
  // What was loaded before isn't so any more.
  [`person:${username}`, 'blocks'].forEach((key) => forget(key));
  await asking;
  await lookAround();
  return true;
}

const LOOK_EVERY = 5 * 60_000;
/** On coming back to the window, and on opening a page that shows it */
export const RECENT = 30_000;

/** Mounted once: whom one follows, and what is on their profiles */
export function useCircle() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const isOnline = online.use();
  const listed = !!publicPage.use()?.listed;
  useEffect(() => {
    if (!hasCloud) return undefined;
    if (circle.get()?.user !== id) circle.set(null);
    if (!id || !isOnline) return undefined;
    lookAround();
    const timer = setInterval(() => {
      if (!document.hidden) lookAround();
    }, LOOK_EVERY);
    const onFocus = () => lookAround(RECENT);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
    // Only those who are public themselves are told who follows them.
  }, [id, isOnline, listed]);
}

/* Whose profile a title is on */

export type Fan = {
  username: string;
  name: string;
  picture?: string;
  friend: boolean;
  /** "Episode 5", or nothing where it is only a favorite */
  note: string;
  /** The page of it that they have */
  path: string;
};

type Kind = 'anime' | 'novel' | 'manga';

export const kindAt = (path: string): Kind => {
  const source = path.split('/')[1];
  if (isAnimeSource(source)) return 'anime';
  return isNovel(source) ? 'novel' : 'manga';
};
export const nameKey = (kind: Kind, title: string) => {
  const name = normalize(title);
  return name && `${kind}|${name}`;
};

/** By the address of its page, and by its name, as other sites have it too */
export function fansByTitle(people: Known[]) {
  const all = new Map<string, Fan[]>();
  [...people]
    .filter(({ follows }) => follows)
    .sort((a, b) => Number(isFriend(b)) - Number(isFriend(a)))
    .forEach((person) => {
      const { username, name, picture, titles } = person;
      titles.forEach(({ path, title, note }) => {
        const fan = {
          username,
          name,
          picture,
          friend: isFriend(person),
          note,
          path,
        };
        [path, nameKey(kindAt(path), title)].filter(Boolean).forEach((key) => {
          const there = all.get(key) ?? [];
          // The first says how far they are, a favorite after it doesn't.
          if (!there.some((one) => one.username === username)) {
            all.set(key, [...there, fan]);
          }
        });
      });
    });
  return all;
}

/** For a list: who among those one follows has a title on their profile */
export function useFans() {
  const people = circle.use()?.people;
  const all = useMemo(() => fansByTitle(people ?? []), [people]);
  return (path: string, ...titles: (string | undefined)[]) => {
    if (!all.size) return [];
    const kind = kindAt(path);
    const page = entryAt(path);
    const keys = [
      page,
      ...titles.map((title) => title && nameKey(kind, title)),
    ];
    const found = new Map<string, Fan>();
    keys.forEach((key) => {
      const fans = key ? all.get(key) : undefined;
      fans?.forEach((fan) => {
        if (!found.has(fan.username)) found.set(fan.username, fan);
      });
    });
    return [...found.values()].sort(
      (a, b) => Number(b.friend) - Number(a.friend),
    );
  };
}

/** "Chapter 07" and "Chapter 7: Home" are the same one, on any site. */
export function partKey(label: string) {
  const number = label.match(/^(?:chapter|episode)\s+(\d+(?:\.\d+)?)/i)?.[1];
  return number ? String(Number(number)) : label.trim().toLowerCase();
}

/** By the chapter or episode that they are on */
export function fansByPart(fans: Fan[], path: string) {
  const all = new Map<string, Fan[]>();
  const page = entryAt(path);
  fans.forEach((fan) => {
    // Of a series in seasons, theirs isn't known.
    const inSeasons = fan.path.startsWith('/animerco/animes/');
    if (!fan.note || (inSeasons && fan.path !== page)) return;
    const key = partKey(fan.note);
    all.set(key, [...(all.get(key) ?? []), fan]);
  });
  return all;
}

/** On the page of a title: who is on a chapter or episode of it */
export function usePartFans(path: string, ...titles: (string | undefined)[]) {
  const parts = fansByPart(useFans()(path, ...titles), path);
  return (label: string) => parts.get(partKey(label)) ?? [];
}
