import { useEffect, useRef } from 'react';
import { picturesOf } from './art';
import { CloudError, askCloud, faceURL, hasCloud } from './cloud';
import { goingNow } from './continue';
import { entryAt } from './entryLink';
import { forget, load, peek, useLoad } from './load';
import { MAX_BIO, MAX_NAME, MOST, embed } from './me';
import { online } from './online';
import { getNumbers } from './profile';
import { statsOf } from './stats';
import { safeDecode } from './text';
import {
  Me,
  Part,
  PublicPage,
  account,
  cloudUser,
  favorites,
  me,
  progress,
  publicPage,
  watching,
} from './store';
import { syncing } from './sync';
import { suitable } from '../ext/atsumaru';

/** `setup.sql` has the same rule. */
const USERNAME = /^[a-z0-9_]{3,20}$/;
export const MAX_USERNAME = 20;
const MAX_ENTRIES = 12;

export type Entry = {
  title: string;
  path: string;
  coverURL: string;
  /** "Episode 5" */
  note: string;
};
type Counts = { titles: number; completed: number; parts: number };
export type PublicStats = {
  minutes: number;
  anime: Counts;
  manga: Counts;
  novels: Counts;
};
/** `score` is their average, out of 100 */
type Scored = Counts & { score: number };
export type AniListStats = { minutes: number; anime: Scored; manga: Scored };
export type Found = {
  username: string;
  name: string;
  bio: string;
  picture?: string;
};
export type Person = Found & {
  /** Another one each time that it changes */
  mark: string;
  /** Not known by a database that wasn't told of them yet */
  followers?: number;
  following?: number;
  /** Of a picture that was sent itself */
  pictureURL?: string;
  banner?: string;
  since: string;
  favorites: Entry[];
  watched: Entry[];
  read: Entry[];
  stats?: PublicStats;
  anilist?: AniListStats;
  /** Their number there, if they show everything from there */
  anilistId?: number;
  /** Given by whoever runs Reimi, and at the end their own */
  titles: string[];
  ownTitle?: string;
};

/* Pictures. A link of someone's own would tell them the address of everyone
   who sees it, so only these places will do. Any other picture is sent itself,
   small, instead of where it is. */

const CHARACTERS = [
  /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/character\/[\w/.-]+$/,
];
/** Someone's own, but kept by AniList: only for who shows their own picture */
const AVATARS = [
  /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/user\/avatar\/[\w/.-]+$/,
];
const ARTWORK = [
  /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/[\w/.-]+$/,
  /^https:\/\/artworks\.thetvdb\.com\/banners\/[\w/.-]+$/,
  /^https:\/\/media\.kitsu\.(?:app|io)\/(?:anime|manga)\/[\w/.-]+$/,
];
/** Where the sources keep their covers */
const COVERS = [
  ...ARTWORK,
  /^https:\/\/image\.tmdb\.org\/t\/p\//,
  /^https:\/\/cdn\.myanimelist\.net\/images\/(?:anime|manga)\//,
  /^https:\/\/book-pic\.webnovel\.com\/bookcover\//,
  /^https:\/\/cdn\.wuxiaworld\.com\/images\//,
  // AniZone's pictures are at xin-cdn.
  /^https:\/\/(?:[\w-]+\.)*(?:anizone\.(?:to|st)|xin-cdn\.xyz|shahiid-anime\.net|animerco\.org|atsu\.moe|despair-world\.com|3asq\.online|kolnovel\.com)\//,
];

/** The first address of it that is from one of these places */
function pictureFrom(places: RegExp[], picture: unknown) {
  if (typeof picture !== 'string') return undefined;
  return picture
    .split('#')
    .map((url) => (places === COVERS ? url : url.split('?')[0]))
    .find(
      (url) =>
        url.length <= 600 &&
        !/\.\.|%2e/i.test(url) &&
        places.some((place) => place.test(url)),
    );
}

export const publicPicture = (url?: string) => pictureFrom(CHARACTERS, url);
const avatarFrom = (url?: string) => pictureFrom(AVATARS, url);
/** Of a title, if it is where the sources keep theirs */
export const coverFrom = (url?: string) => pictureFrom(COVERS, url);
export const publicBanner = (url?: string) => pictureFrom(ARTWORK, url);

/** In letters, a third more than bytes; `setup.sql` has the same. */
const lettersOf = (bytes: number) => Math.ceil(bytes / 3) * 4 + 40;

/** One that was sent itself */
const sentPicture = (value: unknown, bytes: number) =>
  typeof value === 'string' &&
  value.length <= lettersOf(bytes) &&
  /^data:image\/(?:webp|jpeg|png|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value
    : undefined;

/* What comes from others is read as if anything could be in it. */

const textOf = (value: unknown, most: number) =>
  typeof value === 'string' ? value.slice(0, most) : '';
const numberOf = (value: unknown) =>
  typeof value === 'number' && value > 0 && Number.isFinite(value) ? value : 0;
const partsOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function entriesOf(value: unknown): Entry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(0, MAX_ENTRIES).flatMap((one) => {
    const { title, path, coverURL, note } = partsOf(one);
    const page = typeof path === 'string' && entryAt(path);
    if (!page || !title || seen.has(page)) return [];
    seen.add(page);
    return {
      title: textOf(title, 200),
      path: page,
      coverURL: pictureFrom(COVERS, coverURL) ?? '',
      note: textOf(note, 60),
    };
  });
}

const countsOf = (value: unknown): Counts => {
  const { titles, completed, parts } = partsOf(value);
  return {
    titles: numberOf(titles),
    completed: numberOf(completed),
    parts: numberOf(parts),
  };
};

const scoredOf = (value: unknown): Scored => ({
  ...countsOf(value),
  score: Math.min(100, numberOf(partsOf(value).score)),
});

export const foundOf = (value: unknown): Found => {
  const { username, name, bio, picture } = partsOf(value);
  const known = textOf(username, MAX_USERNAME);
  return {
    username: known,
    name: textOf(name, MAX_NAME) || known,
    bio: textOf(bio, MAX_BIO),
    picture:
      publicPicture(picture as string) ??
      avatarFrom(picture as string) ??
      sentPicture(picture, MOST.picture),
  };
};

/** Two that the first members have, at most six given ones, and their own */
export const titlesOf = (value: unknown) =>
  (Array.isArray(value) ? value : [])
    .map((title) => textOf(title, 24).trim())
    .filter((title, i, all) => title && all.indexOf(title) === i)
    .slice(0, 9);

export function readPerson(value: unknown): Person | null {
  const all = partsOf(value);
  const found = foundOf(all);
  if (!USERNAME.test(found.username)) return null;
  const last = partsOf(all.last);
  const stats = partsOf(all.stats);
  const anilist = partsOf(all.anilist);
  const { id: anilistId } = partsOf(all.anilist_lists);
  return {
    ...found,
    mark: textOf(all.mark, 40),
    pictureURL: faceURL(all.face),
    ...('followers' in all && {
      followers: numberOf(all.followers),
      following: numberOf(all.following),
    }),
    banner:
      publicBanner(all.banner as string) ??
      sentPicture(all.banner, MOST.banner),
    since: textOf(all.since, 30),
    favorites: entriesOf(all.favorites),
    watched: entriesOf(last.watched),
    read: entriesOf(last.read),
    stats: all.stats
      ? {
          minutes: numberOf(stats.minutes),
          anime: countsOf(stats.anime),
          manga: countsOf(stats.manga),
          novels: countsOf(stats.novels),
        }
      : undefined,
    anilist: all.anilist
      ? {
          minutes: numberOf(anilist.minutes),
          anime: scoredOf(anilist.anime),
          manga: scoredOf(anilist.manga),
        }
      : undefined,
    anilistId:
      Number.isSafeInteger(anilistId) && numberOf(anilistId)
        ? (anilistId as number)
        : undefined,
    titles: titlesOf(all.titles),
    ownTitle: textOf(all.ownTitle, 24).trim() || undefined,
  };
}

/** By username or name; two letters are the least the database looks for */
export const canFind = (words: string) =>
  words.trim().replace(/^@/, '').trim().length >= 2;

export async function findPeople(words: string): Promise<Found[]> {
  const rows = await askCloud<unknown[]>('/rest/v1/rpc/find_people', {
    words: words.slice(0, MAX_NAME),
  });
  return rows.map(foundOf).filter(({ username }) => USERNAME.test(username));
}

/** Pictures that were sent themselves, by their mark */
const faces = new Map<string, string>();
/** The most that the database gives at once */
const FACES = 50;

/** Puts them in where only their mark is known */
export async function facesOf<T extends Found & { face: string }>(all: T[]) {
  const wanted = all.filter(({ face }) => face && !faces.has(face));
  const byName = new Map(wanted.map((one) => [one.username, one.face]));
  const names = [...byName.keys()];
  for (let i = 0; i < names.length; i += FACES) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const rows = await askCloud<unknown[]>('/rest/v1/rpc/faces', {
        names: names.slice(i, i + FACES),
      });
      rows.map(foundOf).forEach(({ username, picture }) => {
        const face = byName.get(username);
        if (face && picture) faces.set(face, picture);
      });
    } catch (error) {
      // Their first letter will do until the next time.
      console.error(error);
    }
  }
  return all.map(({ face, ...one }) => ({
    ...one,
    picture: one.picture ?? faces.get(face),
  }));
}

/** Those one follows and who follows back, as the database has them */
export const readCircle = (rows: unknown) =>
  (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const found = foundOf(row);
    if (!USERNAME.test(found.username)) return [];
    const all = partsOf(row);
    const last = partsOf(all.last);
    return {
      ...found,
      face: textOf(all.face, 40),
      follows: all.follows === true,
      followed: all.followed === true,
      fresh: all.new === true,
      // How far they are goes before a heart.
      titles: [
        ...entriesOf(last.watched),
        ...entriesOf(last.read),
        ...entriesOf(all.favorites).map((one) => ({ ...one, note: '' })),
      ],
    };
  });

/** Letters that can go with a recommendation; `setup.sql` has the same */
export const MOST_NOTE = 200;

/** What friends recommend, as they sent it */
export const readTips = (rows: unknown) =>
  (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const [entry] = entriesOf([row]);
    const { username, name } = foundOf(row);
    const all = partsOf(row);
    return entry && USERNAME.test(username) && typeof all.id === 'number'
      ? {
          id: all.id,
          title: entry.title,
          path: entry.path,
          coverURL: entry.coverURL,
          username,
          name,
          fresh: all.new === true,
          note: textOf(all.note, MOST_NOTE),
        }
      : [];
  });

/** Whom to follow at first */
export const useSuggested = () =>
  useLoad('suggested', async () => {
    try {
      const rows = await askCloud<unknown[]>(
        '/rest/v1/rpc/suggested_people',
        {},
      );
      return rows
        .map(foundOf)
        .filter(({ username }) => USERNAME.test(username));
    } catch (error) {
      if (error instanceof CloudError && error.status === 404) return [];
      throw error;
    }
  });

/** Those one blocked, the newest first */
export async function getBlocks(): Promise<Found[]> {
  try {
    const rows = await askCloud<unknown[]>('/rest/v1/rpc/my_blocks', {});
    return rows.map(foundOf).filter(({ username }) => USERNAME.test(username));
  } catch (error) {
    if (error instanceof CloudError && error.status === 404) return [];
    throw error;
  }
}

/** Without a `person`, nobody public has this username. */
const getPerson = async (username: string) => ({
  person: readPerson(
    await askCloud('/rest/v1/rpc/person', { wanted: username }),
  ),
});

export const REASONS = {
  name: 'Their name or username',
  words: 'What they wrote about themselves',
  pictures: 'Their picture or banner',
  pretends: 'They pretend to be someone else',
  other: 'Something else',
};
export type Reason = keyof typeof REASONS;

export const report = (username: string, reason: Reason) =>
  askCloud('/rest/v1/rpc/report_person', { wanted: username, reason });

/* One's own */

export const PARTS: Part[] = [
  'pictures',
  'favorites',
  'stats',
  'last',
  'online',
  'online_friends',
  'anilist',
  'anilist_lists',
];

/** "4ngel ( Hamid Jr )." -> "4ngel_hamid_jr" */
export const usernameFrom = (name = '') =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_USERNAME)
    .replace(/_+$/, '');

/** What is wrong with it, if anything */
export function usernameProblem(username: string) {
  if (USERNAME.test(username)) return '';
  if (/[^a-z0-9_]/.test(username)) return 'Only a to z, numbers and _ work.';
  return 'It needs 3 to 20 letters.';
}

/** The one of Google's account isn't among them: it is often a real name. */
export const shownToOthers = (
  { name, bio = '', picture, banner }: Me,
  username: string,
) => ({
  name: name ?? username,
  bio,
  picture: publicPicture(picture),
  banner: publicBanner(banner),
});

/**
 * One's own picture and banner that aren't picked in the app: a file, a link,
 * or AniList's picture. Never Google's.
 */
export function ownPictures({ picture, banner }: Me) {
  const usable = (url?: string) =>
    url && !/\.googleusercontent\.com\//.test(url) ? url : undefined;
  return {
    picture: usable(picture) ?? usable(account.get()?.avatar ?? undefined),
    banner: usable(banner),
  };
}

/** How many titles are asked for artwork before it goes without */
const TRIES = 3;

/** Artwork of the first of these that has some */
async function bannerFrom(titles: Entry[]) {
  for (let i = 0; i < Math.min(titles.length, TRIES); i += 1) {
    const { title, path, coverURL } = titles[i];
    try {
      // eslint-disable-next-line no-await-in-loop
      const pictures = await picturesOf({
        title,
        path: safeDecode(path),
        posterURL: coverURL,
      });
      const found = pictures.map(publicBanner).find(Boolean);
      if (found) return found;
    } catch (error) {
      console.error(error);
    }
  }
  return undefined;
}

/** All that others get to see. Posters of one's own choice aren't in it. */
export async function pageOf(username: string, shows: Part[]) {
  const { reading, seen, history } = goingNow();
  const entries = (
    all: { title: string; path: string; coverURL: string; note?: string }[],
  ) =>
    entriesOf(
      all.slice(0, MAX_ENTRIES).map(({ title, path, coverURL, note = '' }) => ({
        title,
        path,
        coverURL,
        note,
      })),
    );
  const going = (all: typeof reading) =>
    entries(
      all.map(({ title, about, coverURL, label }) => ({
        title,
        path: about,
        coverURL,
        note: label,
      })),
    );
  const hearts = shows.includes('favorites')
    ? entries(
        favorites
          .get()
          .slice(-MAX_ENTRIES)
          .reverse()
          .map(({ title, path, posterURL }) => ({
            title,
            path,
            coverURL: posterURL,
          })),
      )
    : [];
  const watched = shows.includes('last') ? going(seen) : [];
  const read = shows.includes('last') ? going(reading) : [];

  // Whoever looks may be young, whatever this account's own settings are.
  const ATSUMARU = /^\/atsumaru\/manga\//;
  const idOf = ({ path }: Entry) => path.replace(ATSUMARU, '');
  const asked = [...hearts, ...read].filter(({ path }) => ATSUMARU.test(path));
  const ids = [...new Set(asked.map(idOf))].sort();
  const fine = await load(`suitable:${ids}`, () => suitable(ids));
  const forAll = (all: Entry[]) =>
    all.filter((one) => !ATSUMARU.test(one.path) || fine.has(idOf(one)));

  const opened = new Map(
    [...seen, ...reading].map((one) => [safeDecode(one.about), one.updatedAt]),
  );
  const at = ({ path }: Entry) => opened.get(safeDecode(path)) ?? 0;
  const shownHearts = forAll(hearts);
  const shownRead = forAll(read);
  const mine = shownToOthers(me.get(), username);
  if (shows.includes('pictures')) {
    const own = ownPictures(me.get());
    [mine.picture, mine.banner] = await Promise.all([
      mine.picture ??
        // Discord can show it from there.
        avatarFrom(own.picture) ??
        (own.picture && embed(own.picture, 'picture')),
      mine.banner ?? (own.banner && embed(own.banner, 'banner')),
    ]);
  }
  // As on one's own profile, but never of a title that others aren't shown
  const banner =
    mine.banner ??
    (await bannerFrom([
      ...[...watched, ...shownRead].sort((a, b) => at(b) - at(a)),
      ...shownHearts,
    ]));

  // Without an answer the database keeps those it has.
  const anilist = shows.includes('anilist')
    ? await getNumbers().catch((error) => {
        console.error(error);
        return undefined;
      })
    : undefined;

  const onAniList = account.get();
  const lists =
    shows.includes('anilist') &&
    shows.includes('anilist_lists') &&
    onAniList &&
    !onAniList.expired;

  const stats = statsOf(history);
  const counts = ({ titles, completed, parts }: Counts) => ({
    titles,
    completed,
    parts,
  });
  return {
    ...mine,
    banner,
    ...(shows.includes('favorites') && { favorites: shownHearts }),
    ...(shows.includes('last') && { last: { watched, read: shownRead } }),
    ...(shows.includes('stats') && {
      stats: {
        minutes: Math.round(stats.minutes),
        anime: counts(stats.anime),
        manga: counts(stats.manga),
        novels: counts(stats.novels),
      },
    }),
    ...(anilist && { anilist }),
    // Whoever looks asks AniList itself, so it is what is public there.
    ...(lists && { anilist_lists: { id: onAniList.id } }),
  };
}

type Answer = Omit<PublicPage, 'user' | 'sent'> | null;

/** What the database says is so, here too */
function take(user: string, answer: Answer, sent?: string) {
  if (cloudUser.get()?.id !== user) return;
  const before = publicPage.get()?.username;
  publicPage.set(answer && { ...answer, user, sent });
  [before, answer?.username].forEach(
    (name) => name && forget(`person:${name}`),
  );
}

/** Pictures are long, and nothing has to be known of them but a change. */
const markOf = (page: object) =>
  JSON.stringify(page, (_, value) => {
    if (typeof value !== 'string' || !value.startsWith('data:')) return value;
    let sum = 0;
    for (let i = 0; i < value.length; i += 1) {
      sum = (sum * 31 + value.charCodeAt(i)) % 4294967291;
    }
    return `data:${value.length}:${sum}`;
  });

const userId = () => {
  const user = cloudUser.get();
  if (!user || user.expired) throw new CloudError(401, 'Not logged in');
  return user.id;
};

export async function checkPage() {
  const user = userId();
  const answer = await askCloud<Answer>('/rest/v1/rpc/my_page', {});
  const before = publicPage.get();
  take(user, answer, before?.user === user ? before.sent : undefined);
}

/** Makes it public, or changes the username or what is shown */
export async function openPage(username: string, shows: Part[]) {
  const user = userId();
  const page = await pageOf(username, shows);
  const answer = await askCloud<Answer>('/rest/v1/rpc/open_page', {
    wanted: username,
    shown: shows,
    page,
  });
  take(user, answer, markOf(page));
}

export async function closePage() {
  const user = userId();
  take(user, await askCloud<Answer>('/rest/v1/rpc/close_page', {}));
}

/** Empty takes it away */
export async function nameTitle(wanted: string) {
  const user = userId();
  const answer = await askCloud<Answer>('/rest/v1/rpc/name_title', { wanted });
  take(user, answer, publicPage.get()?.sent);
}

async function sendPage() {
  const mine = publicPage.get();
  if (!mine?.listed || mine.user !== cloudUser.get()?.id) return;
  const page = await pageOf(mine.username, mine.shows);
  const sent = markOf(page);
  // Made private, or changed, meanwhile
  if (sent === mine.sent || publicPage.get() !== mine) return;
  const answer = await askCloud<Answer>('/rest/v1/rpc/update_page', { page });
  if (publicPage.get() === mine) take(mine.user, answer, sent);
}

let keeping: Promise<void> | undefined;
let again = false;

/** Sends what changed, if it is public. Never two at once: the older may win. */
export function keepPage() {
  again = !!keeping;
  keeping ??= (async () => {
    try {
      do {
        again = false;
        // eslint-disable-next-line no-await-in-loop
        await sendPage();
      } while (again);
    } finally {
      keeping = undefined;
    }
  })();
  return keeping;
}

/** So that several changes go together: what is edited, and what goes on */
const SOON = 1_500;
const LATER = 8_000;

export type Problem = 'taken' | 'missing' | 'other';

/** `missing`: the database hasn't been told of public profiles yet. */
export function problemOf(error: unknown): Problem {
  if (!(error instanceof CloudError)) return 'other';
  if (error.message.includes('23505')) return 'taken';
  return error.status === 404 ? 'missing' : 'other';
}

/** Mounted once: what others see follows what is changed here. */
export function usePublicPage() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const isOnline = online.use();
  useEffect(() => {
    if (!hasCloud) return undefined;
    if (!id) {
      if (!cloudUser.get()) publicPage.set(null);
      return undefined;
    }
    if (!isOnline) return undefined;
    const quietly = (work: Promise<void>) =>
      work.catch((error) => {
        if (problemOf(error) !== 'missing') console.error(error);
      });
    quietly(checkPage());
    let timer: ReturnType<typeof setTimeout> | undefined;
    let due = 0;
    const within = (ms: number) => () => {
      const time = Date.now() + ms;
      // The player saves all the time, so the first one counts.
      if (timer && due <= time) return;
      clearTimeout(timer);
      due = time;
      timer = setTimeout(() => {
        timer = undefined;
        quietly(keepPage());
      }, ms);
    };
    // Also what couldn't be sent the last time
    let { at } = syncing.get();
    const onSync = () => {
      const now = syncing.get().at;
      if (now === at) return;
      at = now;
      quietly(keepPage());
    };
    const stops = [
      syncing.subscribe(onSync),
      ...[me, account, favorites].map((store) => store.subscribe(within(SOON))),
      ...[progress, watching].map((store) => store.subscribe(within(LATER))),
    ];
    return () => {
      stops.forEach((stop) => stop());
      clearTimeout(timer);
    };
  }, [id, isOnline]);
}

/** How often an open profile is looked at for changes */
const LOOK_EVERY = 15_000;

/** Calls it again and again while the window is in sight, and on return */
function useLooks(look: () => void, active: boolean) {
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    if (!active) return undefined;
    const now = () => {
      if (!document.hidden && online.get()) latest.current();
    };
    const timer = setInterval(now, LOOK_EVERY);
    window.addEventListener('focus', now);
    // One's own was sent just now.
    const stop = publicPage.subscribe(now);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', now);
      stop();
    };
  }, [active]);
}

/**
 * Someone's profile, which follows what they change while it is open. Only
 * its mark is asked for then, as the pictures in it can be large.
 */
export function usePerson(username: string, active: boolean) {
  const name = username.toLowerCase();
  const key = active ? `person:${name}` : null;
  // Shown at once, but it may have changed since.
  const wasKnown = useRef({ key: '', known: false });
  if (key && wasKnown.current.key !== key) {
    wasKnown.current = { key, known: peek(key) !== undefined };
  }
  const result = useLoad(key, () => getPerson(name));
  const { data, refresh } = result;
  const looking = useRef(false);

  const look = async () => {
    if (!data || looking.current) return;
    looking.current = true;
    try {
      const mark = await askCloud<string | null>('/rest/v1/rpc/person_mark', {
        wanted: name,
      });
      if ((mark ?? '') !== (data.person?.mark ?? '')) await refresh();
    } catch (error) {
      if (problemOf(error) !== 'missing') console.error(error);
    } finally {
      looking.current = false;
    }
  };
  useLooks(look, active);
  useEffect(() => {
    if (!key) return;
    if (wasKnown.current.known) refresh();
    // What isn't sent yet of one's own
    if (publicPage.get()?.username === name) keepPage().catch(console.error);
  }, [key, name, refresh]);
  return { ...result, look };
}

export type Side = 'followers' | 'following';

/** Who follows someone, or whom they follow, the newest first */
export function useCircleOf(username: string, side: Side) {
  const known = useRef(peek(`circle:${username}:${side}`) !== undefined);
  const result = useLoad(`circle:${username}:${side}`, async () =>
    facesOf(
      readCircle(
        await askCloud('/rest/v1/rpc/circle_of', {
          wanted: username,
          which: side,
        }),
      ),
    ),
  );
  const { refresh } = result;
  useEffect(() => {
    if (known.current) refresh();
  }, [refresh]);
  return result;
}

/** `null` when the database doesn't know of public profiles yet */
export function usePeople(words: string, active: boolean) {
  const key = active ? `people:${words.toLowerCase()}` : null;
  const known = useRef<string | null>(null);
  const isKnown = !!key && peek(key) !== undefined;
  const result = useLoad(key, () =>
    findPeople(words)
      .then((people) => ({ people }))
      .catch((problem) => {
        if (problemOf(problem) === 'missing') return { people: null };
        throw problem;
      }),
  );
  const { refresh } = result;
  useEffect(() => {
    if (!key || known.current === key) return;
    known.current = key;
    if (isKnown) refresh();
  }, [key, isKnown, refresh]);
  return result;
}
