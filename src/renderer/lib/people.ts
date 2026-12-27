import { useEffect } from 'react';
import { picturesOf } from './art';
import { CloudError, askCloud, hasCloud } from './cloud';
import { goingNow } from './continue';
import { entryAt } from './entryLink';
import { forget, load } from './load';
import { MAX_BIO, MAX_NAME } from './me';
import { online } from './online';
import { statsOf } from './stats';
import { safeDecode } from './text';
import {
  Me,
  Part,
  PublicPage,
  cloudUser,
  favorites,
  me,
  publicPage,
} from './store';
import { syncing } from './sync';
import { suitable } from '../ext/atsumaru';

/** `setup.sql` has the same rule. */
const USERNAME = /^[a-z0-9_]{3,20}$/;
export const MAX_USERNAME = 20;
const MOST = 12;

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
export type Found = {
  username: string;
  name: string;
  bio: string;
  picture?: string;
};
export type Person = Found & {
  banner?: string;
  since: string;
  favorites: Entry[];
  watched: Entry[];
  read: Entry[];
  stats?: PublicStats;
};

/* Pictures. A link of someone's own would tell them the address of everyone
   who sees it, and could show anything, so only these places will do. */

const CHARACTERS = [
  /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/character\/[\w/.-]+$/,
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
  /^https:\/\/(?:[\w-]+\.)*(?:anizone\.to|xin-cdn\.xyz|shahiid-anime\.net|animerco\.org|atsu\.moe|despair-world\.com|3asq\.online|kolnovel\.com)\//,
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
export const publicBanner = (url?: string) => pictureFrom(ARTWORK, url);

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
  return value.slice(0, MOST).flatMap((one) => {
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

const foundOf = (value: unknown): Found => {
  const { username, name, bio, picture } = partsOf(value);
  const known = textOf(username, MAX_USERNAME);
  return {
    username: known,
    name: textOf(name, MAX_NAME) || known,
    bio: textOf(bio, MAX_BIO),
    picture: publicPicture(picture as string),
  };
};

export function readPerson(value: unknown): Person | null {
  const all = partsOf(value);
  const found = foundOf(all);
  if (!USERNAME.test(found.username)) return null;
  const last = partsOf(all.last);
  const stats = partsOf(all.stats);
  return {
    ...found,
    banner: publicBanner(all.banner as string),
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

/** Without a `person`, nobody public has this username. */
export const getPerson = async (username: string) => ({
  person: readPerson(
    await askCloud('/rest/v1/rpc/person', { wanted: username }),
  ),
});

export const REASONS = {
  name: 'Their name or username',
  words: 'What they wrote about themselves',
  pretends: 'They pretend to be someone else',
  other: 'Something else',
};
export type Reason = keyof typeof REASONS;

export const report = (username: string, reason: Reason) =>
  askCloud('/rest/v1/rpc/report_person', { wanted: username, reason });

/* One's own */

export const PARTS: Part[] = ['favorites', 'stats', 'last'];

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
      all.slice(0, MOST).map(({ title, path, coverURL, note = '' }) => ({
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
          .slice(-MOST)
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
  // As on one's own profile, but never of a title that others aren't shown
  const banner =
    mine.banner ??
    (await bannerFrom([
      ...[...watched, ...shownRead].sort((a, b) => at(b) - at(a)),
      ...shownHearts,
    ]));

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
  take(user, answer, JSON.stringify(page));
}

export async function closePage() {
  const user = userId();
  take(user, await askCloud<Answer>('/rest/v1/rpc/close_page', {}));
}

/** Sends what changed, if it is public */
export async function keepPage() {
  const mine = publicPage.get();
  if (!mine?.listed || mine.user !== cloudUser.get()?.id) return;
  const page = await pageOf(mine.username, mine.shows);
  const sent = JSON.stringify(page);
  // Made private, or changed, meanwhile
  if (sent === mine.sent || publicPage.get() !== mine) return;
  const answer = await askCloud<Answer>('/rest/v1/rpc/update_page', { page });
  if (publicPage.get() === mine) take(mine.user, answer, sent);
}

export type Problem = 'taken' | 'missing' | 'other';

/** `missing`: the database hasn't been told of public profiles yet. */
export function problemOf(error: unknown): Problem {
  if (!(error instanceof CloudError)) return 'other';
  if (error.message.includes('23505')) return 'taken';
  return error.status === 404 ? 'missing' : 'other';
}

/** Mounted once. It follows each time the account was saved. */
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
    let { at } = syncing.get();
    return syncing.subscribe(() => {
      const now = syncing.get().at;
      if (now === at) return;
      at = now;
      quietly(keepPage());
    });
  }, [id, isOnline]);
}
