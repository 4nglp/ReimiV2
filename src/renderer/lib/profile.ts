import { useEffect } from 'react';
import { AniListError, askAniList } from './anilist';
import { load, useLoad } from './load';
import { account, sent } from './store';
import { Title } from '../types';

export type { Title };

export type Going = Title & { progress: number };
export type Person = {
  id: number;
  name: string;
  pictureURL: string;
  url: string;
};
export type Numbers = {
  count: number;
  /** Episodes or chapters */
  parts: number;
  minutes: number;
  /** "8.1 / 10"; empty without any */
  score: string;
  statuses: { status: string; count: number }[];
  genres: { genre: string; count: number }[];
};
export type Activity = {
  id: number;
  /** "Watched episode 5" */
  text: string;
  at: number;
  title: Title;
};
export type Profile = {
  name: string;
  avatarURL: string;
  bannerURL: string;
  bio: string;
  url: string;
  since: number;
  anime: Numbers;
  manga: Numbers;
  watching: Going[];
  reading: Going[];
  favorites: {
    anime: Title[];
    manga: Title[];
    characters: Person[];
    staff: Person[];
    studios: { id: number; name: string; url: string }[];
  };
  activity: Activity[];
};

export type Media = {
  id: number;
  type: 'ANIME' | 'MANGA';
  format: string | null;
  title: { romaji: string; english: string | null };
  synonyms: string[];
  coverImage: { large: string; extraLarge: string };
  startDate: { year: number | null };
  episodes: number | null;
  chapters: number | null;
  isAdult: boolean;
};
type Page<T> = { pageInfo: { hasNextPage: boolean }; nodes: T[] };
type Human = {
  id: number;
  name: { full: string };
  image: { large: string };
  siteUrl: string;
};
type Favorites = {
  anime: Page<Media>;
  manga: Page<Media>;
  characters: Page<Human>;
  staff: Page<Human>;
  studios: Page<{ id: number; name: string; siteUrl: string }>;
};
type Statistics = {
  count: number;
  episodesWatched?: number;
  chaptersRead?: number;
  minutesWatched?: number;
  meanScore: number;
  statuses: { status: string; count: number }[];
  genres: { genre: string; count: number }[];
};
type User = {
  name: string;
  about: string | null;
  avatar: { large: string };
  bannerImage: string | null;
  siteUrl: string;
  createdAt: number | null;
  statistics: { anime: Statistics; manga: Statistics };
  favourites: Favorites;
};
type Lists = {
  lists: {
    isCustomList: boolean;
    entries: { progress: number; updatedAt: number; media: Media }[];
  }[];
};
type Activities = {
  activities: {
    id?: number;
    status: string;
    progress: string | null;
    createdAt: number;
    media: Media | null;
  }[];
};

export const MEDIA = `id type format title { romaji english } synonyms coverImage { large extraLarge }
  startDate { year } episodes chapters isAdult`;
const HUMAN = 'id name { full } image { large } siteUrl';
const MORE = 'pageInfo { hasNextPage }';
/** AniList's most for one page */
const FAVORITES = `favourites(page: $page) {
  anime(perPage: 25) { ${MORE} nodes { ${MEDIA} } }
  manga(perPage: 25) { ${MORE} nodes { ${MEDIA} } }
  characters(perPage: 25) { ${MORE} nodes { ${HUMAN} } }
  staff(perPage: 25) { ${MORE} nodes { ${HUMAN} } }
  studios(perPage: 25) { ${MORE} nodes { id name siteUrl } }
}`;
const COUNTS = `count meanScore statuses { status count }
  genres(limit: 6, sort: COUNT_DESC) { genre count }`;
const USER = `query ($id: Int, $page: Int) { User(id: $id) {
  name about(asHtml: false) avatar { large } bannerImage siteUrl createdAt
  statistics {
    anime { ${COUNTS} episodesWatched minutesWatched }
    manga { ${COUNTS} chaptersRead }
  }
  ${FAVORITES}
} }`;
const listOf = (type: string) =>
  `MediaListCollection(userId: $id, type: ${type}, status_in: [CURRENT, REPEATING], sort: UPDATED_TIME_DESC) {
    lists { isCustomList entries { progress updatedAt media { ${MEDIA} } } }
  }`;
const NOW = `query ($id: Int) {
  anime: ${listOf('ANIME')}
  manga: ${listOf('MANGA')}
  Page(perPage: 12) { activities(userId: $id, type: MEDIA_LIST, sort: ID_DESC) {
    ... on ListActivity { id status progress createdAt media { ${MEDIA} } }
  } }
}`;

/** Pages of favorites after the first; more than this is a list, not a row */
const MAX_PAGES = 4;
const MAX_GOING = 40;

const formats: Record<string, string> = {
  TV_SHORT: 'TV short',
  MOVIE: 'Movie',
  SPECIAL: 'Special',
  MUSIC: 'Music',
  MANGA: 'Manga',
  NOVEL: 'Novel',
  ONE_SHOT: 'One-shot',
};

export const toTitle = (media: Media): Title => ({
  id: media.id,
  type: media.type,
  romaji: media.title.romaji,
  name: media.title.english || media.title.romaji,
  synonyms: media.synonyms,
  coverURL: media.coverImage.extraLarge || media.coverImage.large,
  note: [formats[media.format ?? ''] ?? media.format, media.startDate.year]
    .filter(Boolean)
    .join(', '),
  total: media.episodes ?? media.chapters ?? 0,
});

/** People without a picture get AniList's placeholder, which is a white box. */
const toPerson = ({ id, name, image, siteUrl }: Human): Person => ({
  id,
  name: name.full,
  pictureURL: /default\.jpg$/.test(image.large) ? '' : image.large,
  url: siteUrl,
});

const toNumbers = (stats: Statistics): Numbers => ({
  count: stats.count,
  parts: stats.episodesWatched ?? stats.chaptersRead ?? 0,
  minutes: stats.minutesWatched ?? 0,
  score: stats.meanScore ? `${(stats.meanScore / 10).toFixed(1)} / 10` : '',
  statuses: stats.statuses,
  genres: stats.genres,
});

/** A title that is also on a list of their own is there twice. */
const toGoing = (
  { lists }: Lists,
  isFine: (media: Media) => boolean,
): Going[] =>
  lists
    .filter(({ isCustomList }) => !isCustomList)
    .flatMap(({ entries }) => entries)
    .filter(({ media }) => isFine(media))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_GOING)
    .map(({ media, progress }) => ({ ...toTitle(media), progress }));

/** Only the words: bios are written in AniList's own Markdown, with pictures */
export const plainBio = (about: string | null) =>
  (about ?? '')
    .replace(/~!.*?!~/gs, '')
    .replace(/<[^>]*>/g, '')
    .replace(/(?:img\d*%?|youtube|webm)\([^\n]*\)/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/~~~|~~|__|\*\*|`/g, '')
    .replace(/^\s*(?:#+|>|[-*_]{3,}\s*$)\s*/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** "watched episode" and "3 - 5" -> "Watched episodes 3 to 5" */
export function activityText(status: string, progress: string | null) {
  const words = status[0].toUpperCase() + status.slice(1);
  if (!progress) return words;
  const [from, to] = progress.split(' - ');
  return to ? `${words}s ${from} to ${to}` : `${words} ${from}`;
}

/**
 * Without a token it is what everyone may see there, and what is for adults is
 * left out: whoever looks may be young.
 */
async function getProfile(id: number, token?: string): Promise<Profile> {
  const isFine = (media: Media) => !!token || !media.isAdult;
  const [{ User: user }, now] = await Promise.all([
    askAniList<{ User: User }>(USER, { id, page: 1 }, token),
    askAniList<{ anime: Lists; manga: Lists; Page: Activities }>(
      NOW,
      { id },
      token,
    ),
  ]);
  const pages = [user.favourites];
  while (
    pages.length < MAX_PAGES &&
    Object.values(pages[pages.length - 1]).some(
      ({ pageInfo }) => pageInfo.hasNextPage,
    )
  ) {
    // Whether there is another one is only known now.
    // eslint-disable-next-line no-await-in-loop
    const more = await askAniList<{ User: { favourites: Favorites } }>(
      `query ($id: Int, $page: Int) { User(id: $id) { ${FAVORITES} } }`,
      { id, page: pages.length + 1 },
      token,
    ).catch((error) => {
      console.error(error);
      return null;
    });
    // The first ones are worth showing without the rest.
    if (!more) break;
    pages.push(more.User.favourites);
  }
  /** Past its end a list starts to repeat itself. */
  const all = <T extends { id: number }>(of: (page: Favorites) => Page<T>) => [
    ...new Map(
      pages.flatMap((page) => of(page).nodes).map((node) => [node.id, node]),
    ).values(),
  ];
  return {
    name: user.name,
    avatarURL: user.avatar.large,
    bannerURL: user.bannerImage ?? '',
    bio: plainBio(user.about),
    url: user.siteUrl,
    since: user.createdAt ? new Date(user.createdAt * 1000).getFullYear() : 0,
    anime: toNumbers(user.statistics.anime),
    manga: toNumbers(user.statistics.manga),
    watching: toGoing(now.anime, isFine),
    reading: toGoing(now.manga, isFine),
    favorites: {
      anime: all(({ anime }) => anime)
        .filter(isFine)
        .map(toTitle),
      manga: all(({ manga }) => manga)
        .filter(isFine)
        .map(toTitle),
      characters: all(({ characters }) => characters).map(toPerson),
      staff: all(({ staff }) => staff).map(toPerson),
      studios: all(({ studios }) => studios).map(
        ({ id: studio, name, siteUrl }) => ({ id: studio, name, url: siteUrl }),
      ),
    },
    activity: now.Page.activities.flatMap(
      ({ id: activity, status, progress, createdAt, media }) =>
        activity && media && isFine(media)
          ? {
              id: activity,
              text: activityText(status, progress),
              at: createdAt * 1000,
              title: toTitle(media),
            }
          : [],
    ),
  };
}

/** More would take too many of AniList's requests a minute. */
const MAX_FAVORITE_PAGES = 10;

/**
 * Only the anime, manga and novels. When not all can be had, those known from
 * the last time (`before`) stay.
 */
export async function getFavorites(
  id: number,
  token: string,
  before: Title[],
): Promise<Title[]> {
  const found = new Map<number, Title>();
  const list = (type: string) =>
    `${type}(perPage: 25) { ${MORE} nodes { ${MEDIA} } }`;
  for (let page = 1; page <= MAX_FAVORITE_PAGES; page += 1) {
    let part: Pick<Favorites, 'anime' | 'manga'>;
    try {
      // Whether there is another one is only known now.
      // eslint-disable-next-line no-await-in-loop
      const { User: user } = await askAniList<{
        User: { favourites: Favorites };
      }>(
        `query ($id: Int, $page: Int) { User(id: $id) { favourites(page: $page) { ${list('anime')} ${list('manga')} } } }`,
        { id, page },
        token,
      );
      part = user.favourites;
    } catch (error) {
      if (page === 1) throw error;
      console.error(error);
      break;
    }
    [...part.anime.nodes, ...part.manga.nodes].forEach((media) =>
      found.set(media.id, toTitle(media)),
    );
    if (!part.anime.pageInfo.hasNextPage && !part.manga.pageInfo.hasNextPage) {
      return [...found.values()];
    }
  }
  return [...found.values(), ...before.filter((title) => !found.has(title.id))];
}

/** Notices when the login has ended, as `tracking` does when it sends */
export async function asUser<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AniListError && /invalid token/i.test(error.message)) {
      account.update((user) => user && { ...user, expired: true });
    }
    throw error;
  }
}

/** Only the numbers, for a public profile */
export async function getNumbers() {
  const user = account.get();
  if (!user || user.expired) return undefined;
  const { id, token } = user;
  const { User } = await load(`anilist numbers:${id}`, () =>
    asUser(() =>
      askAniList<{ User: { statistics: User['statistics'] } }>(
        `query ($id: Int) { User(id: $id) { statistics {
          anime { count meanScore statuses { status count } episodesWatched minutesWatched }
          manga { count meanScore statuses { status count } chaptersRead }
        } } }`,
        { id },
        token,
      ),
    ),
  );
  const { anime, manga } = User.statistics;
  const of = (stats: Statistics) => ({
    titles: stats.count,
    completed:
      stats.statuses.find(({ status }) => status === 'COMPLETED')?.count ?? 0,
    parts: stats.episodesWatched ?? stats.chaptersRead ?? 0,
    score: stats.meanScore,
  });
  return {
    minutes: anime.minutesWatched ?? 0,
    anime: of(anime),
    manga: of(manga),
  };
}

export function useProfile() {
  const user = account.use();
  const [last] = sent.use();
  const active = !!user && !user.expired;
  // Another key once something was sent, so that it shows here
  const result = useLoad(
    active ? `profile:${user.id}:${last?.at ?? 0}` : null,
    () => asUser(() => getProfile(user!.id, user!.token)),
  );
  const { data } = result;
  useEffect(() => {
    if (!data) return;
    const { name, avatarURL: avatar } = data;
    const current = account.get();
    if (current && (current.name !== name || current.avatar !== avatar)) {
      account.set({ ...current, name, avatar });
    }
  }, [data]);
  return { ...result, user, active };
}

/** Someone else's, as everyone can see it there */
export const useProfileOf = (id: number) =>
  useLoad(`profile of:${id}`, () => getProfile(id));

/** For those who logged in before it was kept */
export function useAvatar() {
  const user = account.use();
  const missing = user && !user.expired && user.avatar === undefined;
  const id = missing ? user.id : 0;
  useEffect(() => {
    if (!id) return;
    load(`avatar:${id}`, () =>
      asUser(() =>
        askAniList<{ Viewer: { avatar: { large: string } } }>(
          '{ Viewer { avatar { large } } }',
          {},
          account.get()!.token,
        ),
      ),
    )
      .then(({ Viewer }) =>
        account.update((now) =>
          now?.id === id ? { ...now, avatar: Viewer.avatar.large } : now,
        ),
      )
      .catch(console.error);
  }, [id]);
  return user;
}

/**
 * What to look a title up by on a site: its first words, without the season,
 * as every word has to be spelled the site's way.
 */
export const searchTermOf = (romaji: string) =>
  romaji
    .replace(/\s+(?:\d+(?:st|nd|rd|th) season|(?:season|part) \d+)\b.*$/i, '')
    .split(/:\s+|\s+[-–—]\s+/)[0]
    .replace(/\s+(?:II|III|IV|V|VI|[2-9])$/, '')
    .split(/\s+/)
    .slice(0, 4)
    .join(' ')
    .replace(/[\s.,!?~"”]+$/, '') || romaji;
