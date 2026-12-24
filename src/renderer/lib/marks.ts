import { load } from './load';
import { Progress, Watching, progress, watching } from './store';
import { episodeLabel, safeDecode, splitChapterTitle } from './text';
import { Ep } from '../ext/animerco/types';
import { AnimeSeason, getSeasonOf } from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { MangaDetails } from '../types';

/**
 * What is read or watched. It works like a bookmark: everything before the
 * furthest finished one counts as finished too. So marking one takes the ones
 * before it along, and unmarking one the ones after it. The place to continue
 * from follows.
 */

type Item = { path: string; title: string };
type Season = Pick<AnimeSeason, 'title' | 'posterURL' | 'eps'>;

/** Puts everything back as it was before a mark */
export type Undo = () => void;
export type Marked = { count: number; undo: Undo };

const decoded = <T extends Item>(items: T[]) =>
  items.map((item) => ({ ...item, path: safeDecode(item.path) }));

/** Chapters come newest first; here everything goes oldest first. */
const inOrder = ({ chapters }: Pick<MangaDetails, 'chapters'>) =>
  decoded(chapters).reverse();

const indexOf = (items: Item[], path: string) =>
  items.findIndex((item) => item.path === path);

/** `done` with everything before the furthest of them; itself if complete */
export function filled(items: Item[], done: string[]) {
  const has = new Set(done);
  let last = items.length - 1;
  while (last >= 0 && !has.has(items[last].path)) last -= 1;
  const missing = items
    .slice(0, last + 1)
    .filter(({ path }) => !has.has(path))
    .map(({ path }) => path);
  return missing.length ? [...done, ...missing] : done;
}

/** `done` after marking or unmarking the one at `index` */
function changed(items: Item[], done: string[], index: number, on: boolean) {
  if (on) return filled(items, [...new Set([...done, items[index].path])]);
  const after = new Set(items.slice(index).map(({ path }) => path));
  return done.filter((path) => !after.has(path));
}

/** The number of the newest, for "12 / 40" */
const chapterNumber = (item?: Item) =>
  splitChapterTitle(item?.title ?? '').number.match(/^\d[\d.]*/)?.[0];
const episodeNumber = (item?: Item) =>
  episodeLabel(item?.title ?? '').match(/\d+/)?.[0];

const last = <T>(items: T[]): T | undefined => items[items.length - 1];

function restore<T>(
  store: {
    update: (change: (all: Record<string, T>) => Record<string, T>) => void;
  },
  key: string,
  before: T | undefined,
) {
  store.update(({ [key]: _, ...others }) =>
    before ? { ...others, [key]: before } : (others as Record<string, T>),
  );
}

/* Manga, keyed `<source>/<manga>` */

const chapterAfter = (items: Item[], index: number) => {
  const next = index >= 0 ? items[index + 1] : undefined;
  return next && { path: next.path, title: next.title };
};

export function markChapter(
  key: string,
  details: MangaDetails,
  path: string,
  on: boolean,
): Marked {
  const items = inOrder(details);
  const index = indexOf(items, path);
  const before = progress.get()[key] as Progress | undefined;
  if (index < 0) return { count: 0, undo: () => {} };

  const read = changed(items, before?.read ?? [], index, on);
  const place = before ? indexOf(items, before.chapterPath) : -1;
  // Marking moves the place on, unmarking moves it back; never the other way.
  const moves = !before || (on ? place <= index : place >= index);

  if (!on && moves && read.length === 0 && index === 0) {
    restore(progress, key, undefined);
  } else {
    progress.update((all) => ({
      ...all,
      [key]: {
        title: details.title,
        posterURL: details.posterURL,
        ...before,
        ...(moves && {
          chapterPath: path,
          chapterTitle: items[index].title,
          page: on ? 1 : 0,
          total: on ? 1 : 0,
          next: chapterAfter(items, index),
        }),
        newest: chapterNumber(last(items)),
        updatedAt: Date.now(),
        hidden: false,
        read,
      } as Progress,
    }));
  }
  return {
    count: Math.abs(read.length - (before?.read.length ?? 0)),
    undo: () => restore(progress, key, before),
  };
}

/** What the reader saves when a chapter is finished */
export const readUpTo = (
  details: MangaDetails,
  read: string[],
  path: string,
) => {
  const items = inOrder(details);
  return changed(items, read, indexOf(items, path), true);
};

/** Brings what is saved up to date with the site: new chapters, old gaps */
export function syncChapters(key: string, details: MangaDetails) {
  const saved = progress.get()[key] as Progress | undefined;
  if (!saved || details.chapters.length === 0) return;
  const items = inOrder(details);
  const read = filled(items, saved.read);
  const index = indexOf(items, saved.chapterPath);
  const next = index < 0 ? saved.next : chapterAfter(items, index);
  const newest = chapterNumber(last(items));
  if (
    read === saved.read &&
    next?.path === saved.next?.path &&
    newest === saved.newest
  ) {
    return;
  }
  progress.update((all) => ({
    ...all,
    [key]: { ...all[key], read, next, newest },
  }));
}

/* Anime, keyed `animes/<series>`; its seasons share an entry */

const seasonNumber = (path: string) =>
  Number(path.match(/-season-(\d+)/)?.[1] ?? 1);

export function markEpisode(
  key: string,
  season: Season,
  path: string,
  on: boolean,
): Marked {
  const items = decoded<Ep>(season.eps);
  const index = indexOf(items, path);
  const before = watching.get()[key] as Watching | undefined;
  if (index < 0) return { count: 0, undo: () => {} };

  const watched = changed(items, before?.watched ?? [], index, on);
  const place = before ? indexOf(items, before.path) : -1;
  const elsewhere = !!before && place < 0;
  let moves = !before || (on ? place <= index : place >= index);
  if (elsewhere) {
    // In another season: only marking a later one moves on to it.
    moves = on && seasonNumber(path) >= seasonNumber(before.path);
  }

  if (!on && moves && watched.length === 0 && index === 0) {
    restore(watching, key, undefined);
  } else {
    const next = items[index + 1]?.path;
    watching.update((all) => ({
      ...all,
      [key]: {
        title: season.title,
        posterURL: items[index].coverURL,
        ...before,
        ...(moves && {
          title: season.title,
          posterURL: items[index].coverURL,
          coverURL: season.posterURL,
          path,
          time: on ? 1 : 0,
          duration: on ? 1 : 0,
          next,
          newest: episodeNumber(last(items)),
          hidden: on && !next,
        }),
        updatedAt: Date.now(),
        watched,
      } as Watching,
    }));
  }
  return {
    count: Math.abs(watched.length - (before?.watched.length ?? 0)),
    undo: () => restore(watching, key, before),
  };
}

/** What the player adds about the season when it saves */
export const watchedIn = (eps: Ep[], path: string) => {
  const items = decoded(eps);
  return {
    earlier: items.slice(0, indexOf(items, path) + 1).map((ep) => ep.path),
    newest: episodeNumber(last(items)),
  };
};

export function syncEpisodes(key: string, { eps }: Pick<Season, 'eps'>) {
  const saved = watching.get()[key] as Watching | undefined;
  if (!saved || eps.length === 0) return;
  const items = decoded(eps);
  const watched = filled(items, saved.watched);
  const index = indexOf(items, saved.path);
  const here = index >= 0;
  const next = here ? items[index + 1]?.path : saved.next;
  const newest = here ? episodeNumber(last(items)) : saved.newest;
  if (
    watched === saved.watched &&
    next === saved.next &&
    newest === saved.newest
  ) {
    return;
  }
  watching.update((all) => ({
    ...all,
    [key]: {
      ...all[key],
      watched,
      next,
      newest,
      // It left the list when there was nothing more to watch.
      hidden: saved.hidden && !(next && !saved.next),
    },
  }));
}

/* Looking for new ones, once each time the app is open */

const checked = new Set<string>();

async function refresh(key: string) {
  const [group, ...rest] = key.split('/');
  const path = rest.join('/');
  if (group === 'movies') return;
  if (group === 'animes') {
    const { path: episode } = watching.get()[key];
    const season = await load(`season of:${path}/${episode}`, () =>
      getSeasonOf(path, episode),
    );
    if (season) syncEpisodes(key, season);
  } else if (mangaSources[group]) {
    syncChapters(
      key,
      await load(`details:${key}`, () => mangaSources[group].details(path)),
    );
  }
}

/** One after another, so the sites aren't asked for everything at once */
export async function refreshAll(keys: string[], active: () => boolean) {
  for (const key of keys) {
    if (!active()) return;
    if (!checked.has(key)) {
      checked.add(key);
      // eslint-disable-next-line no-await-in-loop
      await refresh(key).catch((error) => {
        checked.delete(key);
        console.error(error);
      });
    }
  }
}
