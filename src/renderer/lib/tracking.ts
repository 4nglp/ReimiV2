import { useEffect } from 'react';
import { say } from '../components/ui/Toast';
import {
  getMovie,
  getSeasonOf,
  getTitle,
  isSeasonSource,
} from '../sources/anime';
import { isNovel, mangaSources } from '../sources/manga';
import { AniListError, askAniList } from './anilist';
import { about } from './art';
import { chapterItems, episodeItems, learn, setCaught } from './catchUp';
import { online } from './online';
import { HEART, givenThere } from './given';
import { isIncomplete, load } from './load';
import {
  Favorite,
  Progress,
  Waiting,
  Watching,
  account,
  favorites,
  given,
  prefs,
  progress,
  sent,
  waiting,
  watching,
} from './store';

/**
 * Keeps the AniList account up to date with what is read and watched here.
 * Whatever adds to `read` or `watched` puts the title in a queue, which is
 * kept, so being offline or closing the app loses nothing. How far one is, is
 * only looked up when it is sent. It never goes down there.
 */

/** Long enough to undo a mark */
const SETTLES = 9000;
const LOOK_EVERY = 3000;
/** AniList allows 30 requests a minute, and the pages need some of them. */
const BETWEEN = 5000;
const REFUSED_FOR = 65000;
const MINUTE = 60000;
const MAX_TRIES = 8;
/** For a title from before, whose page may be long gone */
const MAX_TRIES_OLD = 3;
const KEEP_SENT = 30;
/** Watched for this many seconds, it was started */
const STARTED = 60;

type Status =
  | 'CURRENT'
  | 'PLANNING'
  | 'COMPLETED'
  | 'DROPPED'
  | 'PAUSED'
  | 'REPEATING';

export type ListMedia = {
  id: number;
  idMal?: number | null;
  title: { romaji: string; english?: string | null };
  episodes?: number | null;
  chapters?: number | null;
  status: string;
  mediaListEntry: {
    status: Status;
    progress: number;
    startedAt: { year: number | null };
    completedAt: { year: number | null };
  } | null;
};

type Numbered = { number: number; done: boolean };

/**
 * The number of the last one before the first that isn't finished. Specials
 * have no number and don't count; of two with the same number, one is enough.
 */
export function reached(items: Numbered[]) {
  const byNumber = new Map<number, boolean>();
  items.forEach(({ number, done }) => {
    if (Number.isNaN(number)) return;
    byNumber.set(number, done || !!byNumber.get(number));
  });
  let last = 0;
  const all = [...byNumber].sort(([a], [b]) => a - b);
  const stop = all.findIndex(([, done]) => !done);
  if (stop !== 0 && all.length) last = all.at(stop === -1 ? -1 : stop - 1)![0];
  return { last, first: all[0]?.[0] ?? 0, newest: all.at(-1)?.[0] ?? 0 };
}

/**
 * How far one is in each of the entries AniList has for a season. Some sites
 * number a season on from the one before it, and AniList splits some in parts.
 */
export function divide(
  items: Numbered[],
  totals: (number | null)[],
  manga = false,
) {
  const { last, first, newest } = reached(items);
  // Its early chapters may just be missing from the site.
  if (manga) return totals.map(() => Math.floor(last));
  const total = totals.reduce<number>((sum, n) => sum + (n ?? Infinity), 0);
  const numberedOn = first > 1 && newest > total;
  const unknown = first > 1 && total === Infinity;
  let left = Math.floor(
    last && (numberedOn || unknown) ? last - first + 1 : last,
  );
  return totals.map((size, i) => {
    const here = i === totals.length - 1 ? left : Math.min(left, size ?? left);
    left -= here;
    return here;
  });
}

const today = () => {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
};

type Change = {
  mediaId: number;
  progress: number;
  status?: Status;
  startedAt?: ReturnType<typeof today>;
  completedAt?: ReturnType<typeof today>;
};

/** What to change on AniList, or null when it is as far already */
export function changeFor(
  media: ListMedia,
  done: number,
  { old = false, start = false }: Pick<Waiting, 'old' | 'start'>,
): Change | null {
  const entry = media.mediaListEntry;
  // Finished there already; going through it again is up to them.
  if (entry?.status === 'COMPLETED') return null;
  const total = media.episodes ?? media.chapters ?? 0;
  const before = entry?.progress ?? 0;
  const now = Math.max(before, total ? Math.min(done, total) : done);
  if (entry?.status === 'REPEATING') {
    return now > before ? { mediaId: media.id, progress: now } : null;
  }
  const complete =
    total > 0 && done === total && now === total && media.status === 'FINISHED';
  const waits = !entry || entry.status === 'PLANNING';
  if (now === before && !complete && !(start && waits)) return null;

  let status: Status = 'CURRENT';
  if (complete) status = 'COMPLETED';
  // Sent long after it was put aside
  else if (old && entry && !waits) status = entry.status;
  return {
    mediaId: media.id,
    progress: now,
    status,
    // What was finished before today has no date here.
    ...(!old && waits && now <= 1 && !entry?.startedAt.year
      ? { startedAt: today() }
      : {}),
    ...(!old && complete && !entry?.completedAt.year
      ? { completedAt: today() }
      : {}),
  };
}

/* Finding the title on AniList */

type Found = {
  where: { ids: number[] } | { malIds: number[] };
  kind: 'ANIME' | 'MANGA';
  film?: boolean;
  items: Numbered[];
};

/** It wasn't AniList that said it doesn't have it */
const unsure = (value: object) => {
  if (isIncomplete(value)) throw new Error('AniList could not be asked');
};

async function findManga(key: string): Promise<Found[]> {
  const slash = key.indexOf('/');
  const source = mangaSources[key.slice(0, slash)];
  if (!source) return [];
  const details = await load(`details:${key}`, () =>
    source.details(key.slice(slash + 1)),
  );
  if (!details.anilistId) {
    unsure(details);
    return [];
  }
  const read = new Set(progress.get()[key]?.read);
  return [
    {
      where: { ids: [details.anilistId] },
      kind: 'MANGA',
      items: chapterItems(details).map(({ number, path }) => ({
        number,
        done: read.has(path),
      })),
    },
  ];
}

/** A film that is here in parts is one episode there: seen once all are. */
export function inOne(items: Numbered[], total?: string): Numbered[] {
  const parts = items.filter(({ number }) => !Number.isNaN(number));
  return total === '1' && parts.length > 1
    ? [{ number: 1, done: parts.every(({ done }) => done) }]
    : items;
}

async function findAnime(key: string, episodes: string[]): Promise<Found[]> {
  const [group, ...rest] = key.split('/');
  const watched = new Set(watching.get()[key]?.watched);
  const film = group === 'movies' || rest[0] === 'movies';
  if (film) {
    const path = rest[rest.length - 1];
    const movie = isSeasonSource(group)
      ? await getTitle(group, path, 'movies')
      : await load(`details:animerco/movies/${path}`, () => getMovie(path));
    if (!movie.malId) {
      unsure(movie);
      return [];
    }
    return [
      {
        where: { malIds: [movie.malId] },
        kind: 'ANIME',
        film: true,
        items: [{ number: 1, done: watched.size > 0 }],
      },
    ];
  }
  const found: Found[] = [];
  const seen = new Set<string>();
  const paths = isSeasonSource(group) ? [''] : episodes;
  for (const episode of paths) {
    // One after another, so the site isn't asked for everything at once
    const season = isSeasonSource(group)
      ? // eslint-disable-next-line no-await-in-loop
        await getTitle(group, rest.slice(1).join('/'), 'seasons')
      : // eslint-disable-next-line no-await-in-loop
        await load(`season of:${rest.join('/')}/${episode}`, () =>
          getSeasonOf(rest.join('/'), episode),
        );
    if (season && !seen.has(season.path)) {
      seen.add(season.path);
      if (season.malId) {
        const items = episodeItems(season).map(({ number, path }) => ({
          number,
          done: watched.has(path),
        }));
        found.push({
          where: { malIds: [season.malId] },
          kind: 'ANIME',
          items: inOne(items, season.episodes),
        });
      }
    }
  }
  return found;
}

const isManga = (key: string) => key.split('/')[0] in mangaSources;

/* Sending it */

const FIELDS = `id idMal title { romaji english } episodes chapters status
  mediaListEntry { status progress startedAt { year } completedAt { year } }`;

const SAVE = `mutation ($mediaId: Int, $progress: Int, $status: MediaListStatus, $startedAt: FuzzyDateInput, $completedAt: FuzzyDateInput) {
  SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: $status, startedAt: $startedAt, completedAt: $completedAt) { id }
}`;

function note(title: string, text: string) {
  sent.update((all) =>
    [{ at: Date.now(), title, text }, ...all].slice(0, KEEP_SENT),
  );
}

const nameOf = (key: string) =>
  waiting.get()[key]?.favorite?.title ??
  progress.get()[key]?.title ??
  watching.get()[key]?.title ??
  key;

/* Hearts */

type HeartMedia = {
  id: number;
  type: 'ANIME' | 'MANGA';
  format: string | null;
  isFavourite: boolean;
  title: { romaji: string; english?: string | null };
};

/** Makes it there what it is here now, however often it was changed */
export async function sendHeart(
  path: string,
  { title, anilistURL }: NonNullable<Waiting['favorite']>,
  token: string,
) {
  const kept = favorites.get().find((item) => item.path === path);
  const url =
    kept?.anilistURL ??
    anilistURL ??
    (await about({ title, posterURL: '', path })).anilistURL;
  const id = Number(url?.match(/\/(\d+)$/)?.[1]);
  if (!id) {
    note(title, 'Not found on AniList');
    return;
  }
  const { Media } = await askAniList<{ Media: HeartMedia }>(
    `query ($id: Int) { Media(id: $id) { id type format isFavourite title { romaji english } } }`,
    { id },
    token,
  );
  if (kept && !kept.anilistURL) {
    favorites.update((list) =>
      list.map((item) =>
        item.path === path ? { ...item, anilistURL: url } : item,
      ),
    );
  }
  // Of many novels AniList only has the manga or anime.
  if (isNovel(path) && Media.format !== 'NOVEL') {
    if (kept) note(title, 'Novel not on AniList');
    return;
  }
  const wanted =
    !!favorites.get().find((item) => item.path === path) ||
    // The same title from another site
    favorites.get().some((item) => item.anilistURL === url);
  // There is only a switch, so it has to be known which way it is.
  const settled = () => {
    if (wanted) return;
    given.update((list) => list.filter((there) => there.id !== id));
  };
  if (Media.isFavourite === wanted) {
    settled();
    return;
  }
  if (account.get()?.token !== token) return;
  await askAniList(
    `mutation ($id: Int) { ToggleFavourite(${Media.type === 'ANIME' ? 'animeId' : 'mangaId'}: $id) { anime { pageInfo { total } } } }`,
    { id },
    token,
  );
  settled();
  note(
    Media.title.english || Media.title.romaji,
    wanted ? 'Favorite' : 'Not a favorite',
  );
}

async function send(key: string, job: Waiting) {
  const { token, id: user } = account.get()!;
  if (job.favorite) {
    await sendHeart(key.slice(HEART.length), job.favorite, token);
    return;
  }
  const list = isManga(key)
    ? await findManga(key)
    : await findAnime(key, job.paths);
  if (!list.length) note(nameOf(key), 'Not found on AniList');

  for (const { where, kind, film, items } of list) {
    const [name, type, ids] =
      'ids' in where
        ? ['id_in', '[Int]', where.ids]
        : ['idMal_in', '[Int]', where.malIds];
    // eslint-disable-next-line no-await-in-loop
    const { Page } = await askAniList<{ Page: { media: ListMedia[] } }>(
      `query ($ids: ${type}) { Page(perPage: 10) { media(${name}: $ids, type: ${kind}, sort: ID) { ${FIELDS} } } }`,
      { ids },
      token,
    );
    // Movies are matched by name, so what isn't one is a mistake.
    if (film && Page.media.some(({ episodes }) => (episodes ?? 1) > 1)) {
      note(nameOf(key), 'Not found on AniList');
      return;
    }
    const parts = divide(
      items,
      Page.media.map(({ episodes, chapters }) => episodes ?? chapters ?? null),
      kind === 'MANGA',
    );
    for (let i = 0; i < parts.length; i += 1) {
      const media = Page.media[i];
      // Only the first part of a season is started by starting it.
      const start = job.start && i === 0;
      const change =
        parts[i] || start
          ? changeFor(media, parts[i], { old: job.old, start })
          : null;
      // Logged out in the meantime
      if (change && account.get()?.token !== token) return;
      if (change) {
        // eslint-disable-next-line no-await-in-loop
        await askAniList(SAVE, change, token);
        learn(user, kind, {
          id: media.id,
          malId: media.idMal ?? null,
          status: change.status ?? media.mediaListEntry?.status ?? 'CURRENT',
          progress: change.progress,
          total: media.episodes ?? media.chapters ?? null,
        });
        const unit = kind === 'MANGA' ? 'Chapter' : 'Episode';
        const place = change.progress
          ? `${unit} ${change.progress}`
          : 'Started';
        note(
          media.title.english || media.title.romaji,
          change.status === 'COMPLETED' ? 'Completed' : place,
        );
      }
    }
    // It knows of these from here, so unmarking them is up to them.
    setCaught(key, ids[0], Math.floor(reached(items).last));
  }
}

let busy = false;
let quietUntil = 0;

async function sendNext() {
  const user = account.get();
  const now = Date.now();
  if (busy || !user || user.expired || now < quietUntil || !online.get()) {
    return;
  }
  const [next] = Object.entries(waiting.get())
    .filter(([, { at }]) => at <= now)
    // What was just finished goes before a long list of old ones.
    .sort(([, a], [, b]) => Number(!!a.old) - Number(!!b.old) || a.at - b.at);
  if (!next) return;
  const [key, job] = next;
  /** Unless it was added to while it was sent */
  const settle = (after?: Waiting) =>
    waiting.update(({ [key]: current, ...others }) => {
      if (!current) return others;
      if (current.at !== job.at) return { ...others, [key]: current };
      return after ? { ...others, [key]: after } : others;
    });

  busy = true;
  try {
    await send(key, job);
    settle();
    quietUntil = Date.now() + BETWEEN;
  } catch (error) {
    console.error(error);
    const status = error instanceof AniListError ? error.status : 0;
    if (status === 401 || /invalid token/i.test(String(error))) {
      account.update((current) => current && { ...current, expired: true });
      say('AniList logged you out. Log in again in Settings.');
    } else if (status === 429) {
      quietUntil = Date.now() + REFUSED_FOR;
    } else {
      const tries = (job.tries ?? 0) + 1;
      if (tries < (job.old ? MAX_TRIES_OLD : MAX_TRIES)) {
        settle({ ...job, tries, at: Date.now() + 2 ** tries * MINUTE });
      } else {
        settle();
        note(nameOf(key), "Couldn't be sent");
      }
    }
  } finally {
    busy = false;
  }
}

/* Noticing what is finished */

/** One episode of each season is enough to find them again. */
function oneOfEach(paths: string[]) {
  const seasons = new Map(
    paths.map((path) => [path.replace(/-الحلقة-.*$/, ''), path]),
  );
  return [...seasons.values()];
}

function add(key: string, paths: string[], how: Partial<Waiting> = {}) {
  waiting.update((all) => {
    const before = all[key];
    return {
      ...all,
      [key]: {
        at: Date.now() + (how.old ? 0 : SETTLES),
        paths: isManga(key)
          ? []
          : oneOfEach([...(before?.paths ?? []), ...paths]),
        start: how.start || before?.start,
        old: how.old && (!before || before.old),
      },
    };
  });
}

const addHeart = (
  { path, title, anilistURL }: Favorite,
  how: Partial<Waiting> = {},
) =>
  waiting.update((all) => ({
    ...all,
    [HEART + path]: {
      at: Date.now() + (how.old ? 0 : SETTLES),
      paths: [],
      favorite: { title, anilistURL },
      ...how,
    },
  }));

type Item = { updatedAt: number; done: string[]; path: string; going: boolean };

/** Without the novels, most of which AniList only has as the manga of them */
const chapters = (all: Record<string, Progress>): Record<string, Item> =>
  Object.fromEntries(
    Object.entries(all)
      .filter(([key]) => !isNovel(key))
      .map(([key, { updatedAt, read, chapterPath, page }]) => [
        key,
        { updatedAt, done: read, path: chapterPath, going: page > 1 },
      ]),
  );
const episodesOf = (all: Record<string, Watching>): Record<string, Item> =>
  Object.fromEntries(
    Object.entries(all).map(([key, { updatedAt, watched, path, time }]) => [
      key,
      { updatedAt, done: watched, path, going: time >= STARTED },
    ]),
  );
const items = () => ({
  ...chapters(progress.get()),
  ...episodesOf(watching.get()),
});

/** Mounted once: follows the reader, the player and marks made by hand */
export function useTracking() {
  useEffect(() => {
    let before = items();
    /** Looked at since the app was opened */
    const started = new Set<string>();
    const compare = () => {
      const after = items();
      const old = before;
      before = after;
      const user = account.get();
      if (!user || !prefs.get().track) return;
      Object.entries(after).forEach(([key, item]) => {
        const was = old[key];
        if (
          was?.updatedAt === item.updatedAt &&
          was.done.length === item.done.length
        ) {
          return;
        }
        const had = new Set(was?.done);
        const added = item.done.filter((path) => !had.has(path));
        const id = `${key} ${item.path}`;
        // Marks move the place too, but don't open anything.
        const start = item.going && was?.path === item.path && !started.has(id);
        if (start) started.add(id);
        if (added.length || start) {
          add(key, added.length ? added : [item.path], { start });
        }
      });
    };
    let hearts = favorites.get();
    const compareHearts = () => {
      const old = hearts;
      hearts = favorites.get();
      const user = account.get();
      if (!user || !prefs.get().track) return;
      const without = (list: Favorite[], other: Favorite[]) => {
        const paths = new Set(other.map(({ path }) => path));
        return list.filter(({ path }) => !paths.has(path));
      };
      [
        // Those that come from there needn't be sent back.
        ...without(hearts, old).filter((item) => !givenThere(item)),
        ...without(old, hearts),
      ].forEach((item) => addHeart(item));
    };
    const stop = [
      progress.subscribe(compare),
      watching.subscribe(compare),
      favorites.subscribe(compareHearts),
    ];
    const timer = setInterval(sendNext, LOOK_EVERY);
    return () => {
      stop.forEach((leave) => leave());
      clearInterval(timer);
    };
  }, []);
}

/* What was finished before logging in */

export const finishedTitles = () =>
  Object.entries(items()).filter(([, { done }]) => done.length > 0);

export function sendFinished() {
  finishedTitles().forEach(([key, { done }]) => add(key, done, { old: true }));
  favorites
    .get()
    .filter((item) => !givenThere(item))
    .forEach((item) => addHeart(item, { old: true }));
}

export const stopSending = () =>
  waiting.update((all) =>
    Object.fromEntries(Object.entries(all).filter(([, { old }]) => !old)),
  );
