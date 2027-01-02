import { useSyncExternalStore } from 'react';
import type { AniListMedia } from './anilist';
import type { AniListAnime } from './anilistAnime';
import type { WithRelated } from './related';
import type { Wanted } from './subtitles';
import type { Kept } from './year';
import type { Title } from '../types';

/** A localStorage key that components can subscribe to. */
function createStore<T>(key: string, parse: (value: unknown) => T) {
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let value: T;

  // Re-reads when the stored string changed, because the anime screens write
  // to the same keys directly.
  const get = () => {
    const current = localStorage.getItem(key);
    if (current !== raw) {
      raw = current;
      try {
        value = parse(JSON.parse(current ?? 'null'));
      } catch {
        value = parse(null);
      }
    }
    return value;
  };

  const set = (next: T) => {
    localStorage.setItem(key, JSON.stringify(next));
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    get,
    set,
    update: (change: (current: T) => T) => set(change(get())),
    use: () => useSyncExternalStore(subscribe, get),
    subscribe,
  };
}

export type SeriesItem = {
  title: string;
  posterURL: string;
  /** Full in-app route, e.g. /3asq/manga/one-piece */
  path: string;
  categories?: string[];
};

export const library = createStore<SeriesItem[]>('all series', (value) =>
  Array.isArray(value) ? value : [],
);

export type Favorite = SeriesItem & {
  /** Its page there, once that is known */
  anilistURL?: string;
};

/** Titles with a heart, the newest last; not all are in the library */
export const favorites = createStore<Favorite[]>('favorites', (value) =>
  Array.isArray(value) ? value : [],
);

/** The favorites on AniList, whether they have a page here or not */
export const given = createStore<Title[]>('anilist favorites', (value) =>
  Array.isArray(value) ? value : [],
);

export const categories = createStore<string[]>('categories', (value) =>
  Array.isArray(value) ? value.filter(Boolean) : [],
);

/** Artwork chosen for a category's page, and the title it is from */
export type Banner = { path: string; picture: string };

/** By the name of the category; without one it is picked automatically */
export const banners = createStore<Record<string, Banner>>(
  'category banners',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Banner>)
      : {},
);

/** Posters chosen over the sources' own, by the path of the title */
export const posters = createStore<Record<string, string>>(
  'posters',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, string>)
      : {},
);

/** The wide pictures of titles in the library, by their path */
export const art = createStore<
  Record<string, { at: number; version?: number; pictures: string[] }>
>('art', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<
        string,
        { at: number; version?: number; pictures: string[] }
      >)
    : {},
);

/**
 * The pages of long episode lists on Shahiid that are full, by season. Each
 * episode is its number and its slug.
 */
export const longLists = createStore<
  Record<string, { at: number; pages: [string, string][][] }>
>('long lists', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, { at: number; pages: [string, string][][] }>)
    : {},
);

/** A chapter of a novel: its number on the site, its own number, title and date */
export type ChapterRow = [number, string, string, string];

/** The pages of long chapter lists that are full, by novel (`lib/longLists.ts`) */
export const chapterLists = createStore<
  Record<string, { at: number; pages: ChapterRow[][] }>
>('chapter lists', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, { at: number; pages: ChapterRow[][] }>)
    : {},
);

/** Which novels on Novel Phoenix are for everyone, as their pages said */
export const phoenixForAll = createStore<Record<string, boolean>>(
  'novel phoenix for all',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, boolean>)
      : {},
);

/** Pictures of episodes whose site has none, by path; empty when there is none */
export const stills = createStore<Record<string, { at: number; url: string }>>(
  'stills',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, { at: number; url: string }>)
      : {},
);

export type Progress = {
  title: string;
  posterURL: string;
  /** "Manhwa", which decides how it opens */
  type?: string;
  chapterPath: string;
  chapterTitle: string;
  page: number;
  total: number;
  updatedAt: number;
  /** The chapter after it, if it is out */
  next?: { path: string; title: string };
  /** The number of the newest chapter */
  newest?: string;
  /** How many chapters there are, once no more are coming */
  ended?: number;
  /** Paths of finished chapters */
  read: string[];
  /** Not in the Continue lists, until it is read again */
  hidden?: boolean;
  /** When it was taken out of the history; 0 when it only left the lists */
  removed?: number;
};

/**
 * Whether the last chapter opened is finished. Its last page alone doesn't
 * say so: it is read once one goes on from there.
 */
export const isRead = ({ page, total, read, chapterPath }: Progress) =>
  total > 0 && page >= total && read.includes(chapterPath);

/** Keyed by `<source>/<manga>` */
export const progress = createStore<Record<string, Progress>>(
  'reading progress',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Progress>)
      : {},
);

export type Watching = {
  title: string;
  /** The picture of the episode; `coverURL` is the anime's */
  posterURL: string;
  coverURL?: string;
  /** The last episode or movie opened */
  path: string;
  /** Where it was left, in seconds; 0 in players that aren't ours */
  time: number;
  duration: number;
  /** The episode after it, if it is out */
  next?: string;
  /** The number of the newest episode of its season */
  newest?: string;
  /** How many episodes its season has, once no more are coming */
  ended?: number;
  updatedAt: number;
  /** Paths of finished episodes */
  watched: string[];
  hidden?: boolean;
  removed?: number;
};

/**
 * Keyed `animes/<series>` or `movies/<movie>` for Animerco, and
 * `shahiid/seasons/<season>` or `shahiid/movies/<movie>`
 */
export const watching = createStore<Record<string, Watching>>(
  'watch progress',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Watching>)
      : {},
);

/** A chapter that can be read offline */
export type SavedChapter = {
  title: string;
  /** Where it comes in the series, counted from the first */
  place: number;
  bytes: number;
  at: number;
};

export type SavedSeries = {
  title: string;
  posterURL: string;
  /** By path */
  chapters: Record<string, SavedChapter>;
};

/** Keyed by `<source>/<manga>`. The files are in the app's data folder. */
export const downloads = createStore<Record<string, SavedSeries>>(
  'downloads',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, SavedSeries>)
      : {},
);

/** The addresses here of pictures that are kept, by their own */
export const pictures = createStore<Record<string, string>>(
  'saved pictures',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, string>)
      : {},
);

export type Queued = {
  key: string;
  path: string;
  title: string;
  /** The title of its series */
  series: string;
  posterURL: string;
  /** Why it couldn't be saved; it waits to be tried again */
  error?: string;
};

/** Chapters still to be saved, the next one first */
export const downloadQueue = createStore<Queued[]>('download queue', (value) =>
  Array.isArray(value) ? value : [],
);

/** Files that aren't needed any more, by series and chapter */
export const discarded = createStore<[string, string][]>(
  'downloads discarded',
  (value) => (Array.isArray(value) ? value : []),
);

/** How a title is read, where that was chosen for it alone */
export type ReaderView = Partial<Pick<Prefs, 'mode' | 'fit' | 'forward'>>;

/** Keyed as in `progress` */
export const views = createStore<Record<string, ReaderView>>(
  'reader views',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, ReaderView>)
      : {},
);

export type Prefs = {
  /** Whether manhwa open as a strip and manga from right to left */
  fitToType: boolean;
  mode: 'paged' | 'strip';
  fit: 'screen' | 'width';
  /** Which arrow key and which side of the page moves forward */
  forward: 'right' | 'left';
  /** 1 is a comfortable width for reading */
  stripZoom: number;
  /* Novels: 1 is 20 pixels, then the line's height and the column's width */
  textZoom: number;
  textSpacing: number;
  textWidth: number;
  /** Of the wheel and the keys, in both readers */
  scrollSpeed: 'slow' | 'medium' | 'fast';
  /** Where the progress bar of both readers is, and which way it fills there */
  barAt: 'bottom' | 'top' | 'left' | 'right' | 'hidden';
  /** `auto` is the way the pages go */
  barAcross: 'auto' | 'right' | 'left';
  barDown: 'down' | 'up';
  /** The shortcuts that were changed, see `keys.ts` */
  keys: Record<string, string>;
  fullscreen: boolean;
  /** Whether a downloaded chapter goes once it was read to its end */
  deleteRead: boolean;
  /** Whether what was read last is shown after a long time away */
  recap: boolean;
  /** How chapter lists are sorted */
  chapterOrder: 'newest' | 'oldest';
  episodeOrder: 'newest' | 'oldest';
  libraryOrder: 'opened' | 'added' | 'title';
  /** Which groups of the sidebar were closed (`true`) or opened */
  folded: Record<string, boolean>;
  /** Sources and sections of their pages that aren't shown, by id */
  sourcesOff: string[];
  sectionsOff: string[];
  /** Whether Atsumaru and Novel Phoenix leave out what is for adults */
  hideAdult: boolean;
  /** Whether names and pictures of what is still to come are blurred */
  hideSpoilers: boolean;
  /** Whether episodes open in fullscreen */
  playerFullscreen: boolean;
  /** 0 to 1 */
  volume: number;
  speed: number;
  /** The language chosen last, and what the track was called */
  audio: Wanted;
  subtitles: Wanted;
  subtitlesOn: boolean;
  /** Whether these are passed over without being asked */
  skipIntro: boolean;
  skipCredits: boolean;
  /** Whether the Discord profile shows what is watched and read */
  discord: boolean;
  /** Whether AniList is told what is finished */
  track: boolean;
  /** Whether what is finished there is marked here */
  catchUp: boolean;
  /** Whether it is said when friends come online */
  notifyOnline: boolean;
  /** Whether it is said when friends write */
  notifyMessages: boolean;
  /** Whether it is said when someone means one in the chat of everyone */
  notifyMentions: boolean;
  /** When a friend asks one to watch or read with them */
  notifyTogether: boolean;
  /** Whether the library is checked for new chapters and episodes */
  notifyReleases: boolean;
  /** Whether Windows shows them while another app is in front */
  notifySystem: boolean;
  /** Whether it was said that one can have a title of one's own */
  titleOffered: boolean;
};

export const defaultPrefs: Prefs = {
  fitToType: true,
  mode: 'paged',
  fit: 'screen',
  forward: 'right',
  stripZoom: 1,
  textZoom: 1,
  textSpacing: 2.1,
  textWidth: 760,
  scrollSpeed: 'medium',
  barAt: 'bottom',
  barAcross: 'auto',
  barDown: 'down',
  keys: {},
  fullscreen: true,
  deleteRead: false,
  recap: true,
  chapterOrder: 'newest',
  episodeOrder: 'oldest',
  libraryOrder: 'opened',
  folded: {},
  sourcesOff: [],
  sectionsOff: [],
  hideAdult: true,
  hideSpoilers: false,
  playerFullscreen: true,
  volume: 1,
  speed: 1,
  audio: { language: 'ja', name: '' },
  subtitles: { language: 'en', name: '' },
  subtitlesOn: true,
  skipIntro: false,
  skipCredits: false,
  discord: true,
  track: true,
  catchUp: true,
  notifyOnline: true,
  notifyMessages: true,
  notifyMentions: true,
  notifyTogether: true,
  notifyReleases: true,
  notifySystem: true,
  titleOffered: false,
};

export const prefs = createStore<Prefs>('reader settings', (value) => ({
  ...defaultPrefs,
  ...(value as Partial<Prefs> | null),
}));

/** Whether the first launch was gone through (`lib/welcome.ts`) */
export const greeted = createStore<'started' | 'done' | null>(
  'welcome',
  (value) => (value === 'started' || value === 'done' ? value : null),
);

/** The version whose news were read last (`lib/whatsNew.ts`) */
export const newsSeen = createStore<string | null>('news seen', (value) =>
  typeof value === 'string' ? value : null,
);

/** Whether the card that offers the guide is there (`components/guide`) */
export const invited = createStore<boolean>(
  'guide offered',
  (value) => value === true,
);

/** What the bell lists */
export type Notice = {
  id: string;
  kind:
    | 'online'
    | 'follow'
    | 'tip'
    | 'release'
    | 'message'
    | 'mention'
    | 'together'
    | 'report'
    | 'update'
    | 'year';
  at: number;
  seen: boolean;
  title: string;
  /** Said quietly beside the title */
  note?: string;
  text: string;
  /** Where it leads */
  path: string;
  coverURL?: string;
  /** Whose picture it shows */
  username?: string;
  /** The account that it was for */
  user?: string;
};

/** Where the sites are now, as the website last said (`lib/addresses.ts`) */
export const addresses = createStore<Record<string, string>>(
  'source addresses',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, string>)
      : {},
);

/** The newest first */
export const notices = createStore<Notice[]>('notifications', (value) =>
  Array.isArray(value) ? value : [],
);

/** The newest chapter or episode of a title in the library */
export type Release = {
  /** When it was looked for */
  at: number;
  newest?: number;
  /** "Chapter 41" */
  label?: string;
  /** The season it is in, where a page has several */
  of?: string;
  /** How many came out since the title was opened */
  fresh: number;
  /** No more are coming */
  done?: boolean;
  /** When it was opened since, so what the next look finds was seen */
  opened?: number;
  /** What an anime is looked up by on AniList; `null` if its page didn't say */
  about?: {
    title: string;
    also?: string[];
    year?: number;
    malId: number | null;
    /** Of its episodes */
    count: number;
  } | null;
};

/** By path */
export const releases = createStore<Record<string, Release>>(
  'releases',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Release>)
      : {},
);

/** Until it is watched, read or marked again, on any computer */
export const isRemoved = (item: { removed?: number; updatedAt: number }) =>
  !!item.removed && item.removed >= item.updatedAt;

/** What the Continue lists show, most recent first */
export const inProgress = <
  T extends { hidden?: boolean; removed?: number; updatedAt: number },
>(
  all: Record<string, T>,
) =>
  Object.entries(all)
    .filter(([, item]) => !item.hidden && !isRemoved(item))
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt);

/** Only off the Continue lists: it stays in the history (`lib/past.ts`) */
export const hideProgress = (key: string) =>
  progress.update((all) => ({
    ...all,
    [key]: { ...all[key], hidden: true, removed: 0 },
  }));

export const hideWatching = (key: string) =>
  watching.update((all) => ({
    ...all,
    [key]: { ...all[key], hidden: true, removed: 0 },
  }));

/** Who is logged in to AniList. The token opens the account: never show it. */
export const account = createStore<{
  token: string;
  id: number;
  name: string;
  avatar?: string;
  /** AniList doesn't accept the token any more; they last a year */
  expired?: boolean;
} | null>('anilist account', (value) =>
  value && typeof value === 'object' && 'token' in value
    ? (value as { token: string; id: number; name: string })
    : null,
);

/**
 * What someone made of their profile. The pictures are addresses, or the
 * picture itself, so that it is the same on every computer.
 */
export type Me = {
  name?: string;
  bio?: string;
  picture?: string;
  banner?: string;
};

export const me = createStore<Me>('profile', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Me)
    : {},
);

/** What a public profile may show besides the name and words */
export type Part =
  | 'pictures'
  | 'favorites'
  | 'stats'
  | 'last'
  | 'anilist'
  /** Everything there, not only numbers */
  | 'anilist_lists'
  | 'online'
  /** Only friends see that */
  | 'online_friends';

/** The public profile of this account, as the database last said it is */
export type PublicPage = {
  user: string;
  username: string;
  /** Others can find it */
  listed: boolean;
  /** Taken out of sight by whoever runs Reimi */
  hidden: boolean;
  shows: Part[];
  /** Given by whoever runs Reimi, and the own one at the end */
  titles?: string[];
  /** Has "Day One", and so may have a title of their own */
  dayOne?: boolean;
  ownTitle?: string | null;
  /** By what the picture is asked for, if it is one of their own */
  face?: string | null;
  /** What others see, as it was last sent; pictures only by their mark */
  sent?: string;
};

export const publicPage = createStore<PublicPage | null>(
  'public profile',
  (value) =>
    value && typeof value === 'object' && 'username' in value
      ? (value as PublicPage)
      : null,
);

/** Who is logged in to Reimi's own account. Never show the tokens. */
export const cloudUser = createStore<{
  token: string;
  refresh: string;
  until: number;
  id: string;
  email: string;
  name: string;
  picture?: string;
  /** When the account was made */
  since?: string;
  /** It can't be renewed any more */
  expired?: boolean;
} | null>('reimi account', (value) =>
  value && typeof value === 'object' && 'refresh' in value
    ? (value as {
        token: string;
        refresh: string;
        until: number;
        id: string;
        email: string;
        name: string;
      })
    : null,
);

/** How everything was when this computer and the account last agreed */
export type Synced = {
  user: string;
  since: string;
  /** `KINDS` at the time */
  kinds: number;
  /** Without a value it was removed */
  items: Record<string, { value?: unknown; rev: number }>;
};

export const synced = createStore<Synced | null>('reimi synced', (value) =>
  value && typeof value === 'object' && 'items' in value
    ? (value as Synced)
    : null,
);

export type Waiting = {
  /** Not before this time */
  at: number;
  /** For anime: an episode of each season that changed */
  paths: string[];
  /** It was opened, which puts it on the list */
  start?: boolean;
  /** From before logging in */
  old?: boolean;
  tries?: number;
  /** A heart that was given or taken away, as it was at the time */
  favorite?: { title: string; anilistURL?: string };
};

/**
 * What AniList still has to be told, keyed as in `progress` and `watching`, or
 * `favorite:<path>`
 */
export const waiting = createStore<Record<string, Waiting>>(
  'anilist waiting',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Waiting>)
      : {},
);

/**
 * How far AniList was when that was last marked here, by key and the number of
 * the title there
 */
export const caught = createStore<Record<string, number>>(
  'anilist caught',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, number>)
      : {},
);

/** Titles that came from AniList, to be marked up to where one is there */
export const catchingUp = createStore<
  { path: string; at: number; dropped?: boolean }[]
>('catching up', (value) => (Array.isArray(value) ? value : []));

/** The last updates, newest first */
export const sent = createStore<{ at: number; title: string; text: string }[]>(
  'anilist sent',
  (value) => (Array.isArray(value) ? value : []),
);

type Match = {
  at: number;
  media: AniListMedia | null;
  /** Also looked for by its first words */
  words?: boolean;
};

/** What AniList answered for each title; null when it doesn't have it */
export const anilistMatches = createStore<Record<string, Match>>(
  'anilist',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Match>)
      : {},
);

/** How everything was when the year ended (`lib/year.ts`) */
export const yearKept = createStore<{ year: number; items: Kept[] } | null>(
  'year',
  (value) =>
    value && typeof value === 'object' && 'items' in value
      ? (value as { year: number; items: Kept[] })
      : null,
);

/** What each title belongs with, by its number on AniList */
export const related = createStore<
  Record<string, { at: number; work: WithRelated | null }>
>('related', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, { at: number; work: WithRelated | null }>)
    : {},
);

/** Which chapters the anime of a manga end at, as MangaUpdates words it */
export const leftOff = createStore<
  Record<string, { at: number; text: string }>
>('left off', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, { at: number; text: string }>)
    : {},
);

type Ranked = Record<
  string,
  {
    at: number;
    /** An `AnimeResult` */
    result: {
      to: string;
      title: string;
      posterURL: string;
      note: string;
    } | null;
  }
>;

/** Where the titles that AniList ranks are on a site, `null` if nowhere */
export const ranked = createStore<Ranked>('ranked anime', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Ranked)
    : {},
);

/** The same for anime, by MyAnimeList number or movie title */
export const animeMatches = createStore<
  Record<string, { at: number; media: AniListAnime | null }>
>('anilist anime', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, { at: number; media: AniListAnime | null }>)
    : {},
);

/** Pictures and facts for the library's Continue banner */
export type Scene = {
  at: number;
  /** Older ones are looked up again when what is kept changes */
  version: number;
  /** Best first */
  pictures: string[];
  /** The cover as large as it comes, for when there are none */
  coverURL?: string;
  /** The title as it is drawn */
  logo?: string;
  description: string;
  facts: string[];
  genres: string[];
};

/**
 * What the sources' pages showed last, by the names they load it by, so that
 * they have something to show the moment the app opens
 */
export const homes = createStore<Record<string, unknown>>('homes', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {},
);

export const scenes = createStore<Record<string, Scene>>('scenes', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, Scene>)
    : {},
);
