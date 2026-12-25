import { useEffect } from 'react';
import { load } from './load';
import {
  Progress,
  Watching,
  isRead,
  library,
  progress,
  watching,
} from './store';
import {
  episodeLabel,
  episodeNumber,
  safeDecode,
  splitChapterTitle,
} from './text';
import { finish, isFinished } from './watching';
import { Ep } from '../ext/animerco/types';
import { AnimeSeason, getSeasonOf } from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { MangaDetails } from '../types';

/**
 * What is read or watched. Any chapters or episodes can be marked, one, a
 * range or all, and gaps stay as they are left. Finishing one is different:
 * everything before it is taken along. The place to continue from follows either way.
 */

type Item = { path: string; title: string };
type Season = Pick<
  AnimeSeason,
  'title' | 'posterURL' | 'eps' | 'status' | 'episodes'
>;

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

const change = (done: string[], picked: Set<string>, on: boolean) =>
  on
    ? [...new Set([...done, ...picked])]
    : done.filter((path) => !picked.has(path));

/**
 * Where to continue from after `picked` were marked, as the last finished one
 * or the one to start; null when it stays. It moves on when the one to
 * continue with was marked, and back when the last one opened was unmarked.
 */
function follow(
  paths: string[],
  done: string[],
  picked: Set<string>,
  on: boolean,
  place: { index: number; finished: boolean } | null,
): { index: number; finished: boolean } | null {
  if (!on) {
    if (!place || !picked.has(paths[place.index])) return null;
    return {
      index: paths.findIndex((path) => picked.has(path)),
      finished: false,
    };
  }
  let index = -1;
  if (place) {
    const upcoming =
      place.finished && place.index < paths.length - 1
        ? place.index + 1
        : place.index;
    if (!picked.has(paths[upcoming])) return null;
    index = upcoming;
  } else {
    paths.forEach((path, i) => {
      if (picked.has(path)) index = i;
    });
  }
  const has = new Set(done);
  while (index + 1 < paths.length && has.has(paths[index + 1])) index += 1;
  return { index, finished: true };
}

/** The number of the newest, for "12 / 40" */
const chapterNumber = (item?: Item) =>
  splitChapterTitle(item?.title ?? '').number.match(/^\d[\d.]*/)?.[0];
const numberOf = (item?: Item) =>
  episodeNumber(episodeLabel(item?.title ?? '')) || undefined;

const last = <T>(items: T[]): T | undefined => items[items.length - 1];

/**
 * How many there are, if that is all there will be. A finished series may not
 * be on the site as a whole: `total` is what AniList says it has.
 */
function endedAt(
  items: Item[],
  newest: string | undefined,
  status?: string,
  total?: string,
) {
  if (status !== 'Completed') return undefined;
  const all = parseFloat(total ?? '') || 0;
  // Later seasons may be numbered on from the one before.
  const here = Math.max(items.length, parseFloat(newest ?? '') || 0);
  return here >= all ? items.length : undefined;
}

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

const chaptersEnd = (details: MangaDetails, items: Item[]) =>
  endedAt(
    items,
    chapterNumber(last(items)),
    details.status,
    details.totalChapters,
  );

export function markChapters(
  key: string,
  details: MangaDetails,
  picked: string[],
  on: boolean,
): Marked {
  const items = inOrder(details);
  const paths = items.map(({ path }) => path);
  const before = progress.get()[key] as Progress | undefined;
  const wanted = new Set(picked);
  const read = change(before?.read ?? [], wanted, on);
  const count = Math.abs(read.length - (before?.read.length ?? 0));
  if (count === 0 && !before) return { count, undo: () => {} };

  const at = before ? indexOf(items, before.chapterPath) : -1;
  const place =
    before && at >= 0 ? { index: at, finished: isRead(before) } : null;
  const move = follow(paths, read, wanted, on, place);

  if (move && !move.finished && move.index === 0 && read.length === 0) {
    // Nothing is left of it.
    restore(progress, key, undefined);
  } else {
    progress.update((all) => ({
      ...all,
      [key]: {
        title: details.title,
        posterURL: details.posterURL,
        ...before,
        ...(move && {
          chapterPath: paths[move.index],
          chapterTitle: items[move.index].title,
          page: move.finished ? 1 : 0,
          total: move.finished ? 1 : 0,
          next: chapterAfter(items, move.index),
        }),
        newest: chapterNumber(last(items)),
        ended: chaptersEnd(details, items),
        updatedAt: Date.now(),
        hidden: false,
        read,
      } as Progress,
    }));
  }
  return { count, undo: () => restore(progress, key, before) };
}

/** What the reader saves when a chapter is finished */
export const readUpTo = (
  details: MangaDetails,
  read: string[],
  path: string,
) => {
  const paths = inOrder(details).map((item) => item.path);
  return finish(paths, read, paths.indexOf(path));
};

/** Covers and names change, so a saved series keeps up with its page */
function syncTitle(key: string, { title, posterURL }: MangaDetails) {
  if (!posterURL) return;
  const old = (kept?: { title: string; posterURL: string }) =>
    !!kept && (kept.title !== title || kept.posterURL !== posterURL);
  const path = `/${key.replace('/', '/manga/')}`;
  if (old(library.get().find((item) => item.path === path))) {
    library.update((list) =>
      list.map((item) =>
        item.path === path ? { ...item, title, posterURL } : item,
      ),
    );
  }
  if (old(progress.get()[key])) {
    progress.update((all) => ({
      ...all,
      [key]: { ...all[key], title, posterURL },
    }));
  }
}

/**
 * Brings what is saved up to date with its page: the title and cover, and the
 * chapters that came out since
 */
export function syncChapters(key: string, details: MangaDetails) {
  syncTitle(key, details);
  const saved = progress.get()[key] as Progress | undefined;
  if (!saved || details.chapters.length === 0) return;
  const items = inOrder(details);
  const index = indexOf(items, saved.chapterPath);
  const next = index < 0 ? saved.next : chapterAfter(items, index);
  const newest = chapterNumber(last(items));
  const ended = chaptersEnd(details, items);
  if (
    next?.path === saved.next?.path &&
    newest === saved.newest &&
    ended === saved.ended
  ) {
    return;
  }
  progress.update((all) => ({
    ...all,
    [key]: { ...all[key], next, newest, ended },
  }));
}

/* Anime, keyed as in `watching`; Animerco's seasons share an entry */

const seasonNumber = (path: string) =>
  Number(path.match(/-season-(\d+)/)?.[1] ?? 1);

const episodesEnd = ({ status, episodes }: Partial<Season>, items: Item[]) =>
  endedAt(items, numberOf(last(items)), status, episodes);

export function markEpisodes(
  key: string,
  season: Season,
  picked: string[],
  on: boolean,
): Marked {
  const items = decoded<Ep>(season.eps);
  const paths = items.map(({ path }) => path);
  const before = watching.get()[key] as Watching | undefined;
  const wanted = new Set(picked);
  const watched = change(before?.watched ?? [], wanted, on);
  const count = Math.abs(watched.length - (before?.watched.length ?? 0));
  if (count === 0 && !before) return { count, undo: () => {} };

  const at = before ? indexOf(items, before.path) : -1;
  const elsewhere = !!before && at < 0;
  let move = follow(
    paths,
    watched,
    wanted,
    on,
    before && !elsewhere
      ? { index: at, finished: isFinished(before.time, before.duration) }
      : null,
  );
  // In another season: only marking a later one moves on to it.
  if (elsewhere && seasonNumber(paths[0]) < seasonNumber(before.path)) {
    move = null;
  }

  if (move && !move.finished && move.index === 0 && watched.length === 0) {
    restore(watching, key, undefined);
  } else {
    const next = move ? paths[move.index + 1] : undefined;
    watching.update((all) => ({
      ...all,
      [key]: {
        ...before,
        ...(move && {
          title: season.title,
          posterURL: items[move.index].coverURL,
          coverURL: season.posterURL,
          path: paths[move.index],
          time: move.finished ? 1 : 0,
          duration: move.finished ? 1 : 0,
          next,
          newest: numberOf(last(items)),
          ended: episodesEnd(season, items),
          hidden: move.finished && !next,
        }),
        updatedAt: Date.now(),
        watched,
      } as Watching,
    }));
  }
  return { count, undo: () => restore(watching, key, before) };
}

/** What the player adds about the season when it saves */
export const watchedIn = (season: Omit<Season, 'title' | 'posterURL'>) => {
  const items = decoded(season.eps);
  return {
    season: items.map((ep) => ep.path),
    newest: numberOf(last(items)),
    ended: episodesEnd(season, items),
  };
};

export function syncEpisodes(
  key: string,
  season: Omit<Season, 'title' | 'posterURL'>,
) {
  const { eps } = season;
  const saved = watching.get()[key] as Watching | undefined;
  if (!saved || eps.length === 0) return;
  const items = decoded(eps);
  const index = indexOf(items, saved.path);
  const here = index >= 0;
  const next = here ? items[index + 1]?.path : saved.next;
  const newest = here ? numberOf(last(items)) : saved.newest;
  const ended = here ? episodesEnd(season, items) : saved.ended;
  if (next === saved.next && newest === saved.newest && ended === saved.ended) {
    return;
  }
  watching.update((all) => ({
    ...all,
    [key]: {
      ...all[key],
      next,
      newest,
      ended,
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
  if (group === 'animes' || group === 'shahiid') {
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

/**
 * Looks for new chapters and episodes of these: one series after another, so
 * the sites aren't asked for everything at once.
 */
export function useRefreshed(items: { key: string }[]) {
  const keys = items.map(({ key }) => key).join('|');
  useEffect(() => {
    let active = true;
    const run = async () => {
      for (const key of keys ? keys.split('|') : []) {
        if (!active) return;
        if (!checked.has(key)) {
          checked.add(key);
          // eslint-disable-next-line no-await-in-loop
          await refresh(key).catch((error) => {
            checked.delete(key);
            console.error(error);
          });
        }
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [keys]);
}
