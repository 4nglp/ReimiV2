import { useEffect } from 'react';
import { askAniList, normalize } from './anilist';
import { catchUpAnime, catchUpManga } from './catchUp';
import { namedLike } from './categories';
import type { Kind } from './continue';
import { load } from './load';
import { online } from './online';
import { MEDIA, Media, asUser, toTitle } from './profile';
import {
  SeriesItem,
  account,
  catchingUp,
  categories,
  library,
  hideProgress,
  hideWatching,
  progress,
  waiting,
  watching,
} from './store';
import { safeDecode } from './text';
import {
  getSeason,
  getSeries,
  getTitle,
  isAnimeSource,
  isSeasonSource,
} from '../sources/anime';
import { isNovel, mangaSources } from '../sources/manga';
import { Title } from '../types';

/*
 * Brings the lists of the AniList account into the library. AniList doesn't
 * know where a title is here, so `sources/bringIn` looks for each; this has
 * the lists, and what happens with those that were found.
 */

export type Group = 'going' | 'paused' | 'planned' | 'done' | 'dropped';

/** Each list there, with the name its category would have */
export const groups: { id: Group; name: string; statuses: string[] }[] = [
  { id: 'going', name: 'In progress', statuses: ['CURRENT', 'REPEATING'] },
  { id: 'paused', name: 'Paused', statuses: ['PAUSED'] },
  { id: 'planned', name: 'Planned', statuses: ['PLANNING'] },
  { id: 'done', name: 'Finished', statuses: ['COMPLETED'] },
  { id: 'dropped', name: 'Dropped', statuses: ['DROPPED'] },
];
const groupOf = (status: string) =>
  groups.find(({ statuses }) => statuses.includes(status))?.id;
export const nameOfGroup = (id: Group) =>
  groups.find((group) => group.id === id)!.name;

export type Entry = Title & {
  kind: Kind;
  format: string | null;
  year: number | null;
  group: Group;
  /** Episodes or chapters */
  progress: number;
  /** When it was last changed there, 0 if that isn't known */
  at: number;
};

type Row = {
  status: string;
  progress: number | null;
  updatedAt: number | null;
  media: Media;
};
export type Lists = { lists: { entries: Row[] }[] };

const kindOf = ({ type, format }: Media): Kind => {
  if (type === 'ANIME') return 'anime';
  return format === 'NOVEL' ? 'novels' : 'manga';
};

/** What was changed last comes first; one can be in several lists. */
export function readLists(all: Lists[]): Entry[] {
  const found = new Map<number, Entry>();
  all.forEach(({ lists }) =>
    lists.forEach(({ entries }) =>
      entries.forEach(({ status, progress: seen, updatedAt, media }) => {
        const group = groupOf(status);
        if (!group || media.isAdult) return;
        found.set(media.id, {
          ...toTitle(media),
          kind: kindOf(media),
          format: media.format,
          year: media.startDate.year,
          group,
          progress: seen ?? 0,
          at: (updatedAt ?? 0) * 1000,
        });
      }),
    ),
  );
  return [...found.values()].sort((a, b) => b.at - a.at);
}

export function getLists() {
  const { id, token } = account.get()!;
  const listOf = (type: string) =>
    `MediaListCollection(userId: $id, type: ${type}) {
      lists { entries { status progress updatedAt media { ${MEDIA} } } } }`;
  return load(`anilist lists:${id}`, () =>
    asUser(async () => {
      const { anime, manga } = await askAniList<{
        anime: Lists;
        manga: Lists;
      }>(
        `query ($id: Int) { anime: ${listOf('ANIME')} manga: ${listOf('MANGA')} }`,
        { id },
        token,
      );
      return readLists([anime, manga]);
    }),
  );
}

const kindAt = (path: string): Kind => {
  if (isAnimeSource(path.split('/')[1])) return 'anime';
  return isNovel(path) ? 'novels' : 'manga';
};

/** Whether the library has it already, by one of its two names */
export function isKept(entry: Entry, items: SeriesItem[]) {
  const names = [entry.romaji, entry.name].map(normalize).filter(Boolean);
  return items.some(
    ({ title, path }) =>
      kindAt(path) === entry.kind && names.includes(normalize(title)),
  );
}

/** Where one is */
export type Place = {
  /** Its page */
  path: string;
  title: string;
  posterURL: string;
  /** The source to look on first, when it didn't answer */
  insteadOf?: string;
};
export type Found = { entry: Entry; place: Place };

const samePath = (a: string, b: string) => safeDecode(a) === safeDecode(b);

/**
 * Seasons that are one title on a site come once, as the first of them: the
 * one that was watched last.
 */
export const oncePerPage = (found: Found[]) =>
  found.filter(
    ({ place }, i) =>
      found.findIndex((other) => samePath(other.place.path, place.path)) === i,
  );

/** Adds them, those changed last at the end, where new titles are */
export function addAll(all: Found[], sorted: boolean) {
  const kept = library.get();
  const fresh = oncePerPage(all)
    .filter(({ place }) => !kept.some((one) => samePath(one.path, place.path)))
    .sort((a, b) => a.entry.at - b.entry.at);

  const before = categories.get();
  const nameFor = ({ group }: Entry) => {
    const name = nameOfGroup(group);
    return namedLike(name) ?? name;
  };
  const items = fresh.map(({ entry, place }): SeriesItem => {
    const { title, posterURL } = place;
    const path = safeDecode(place.path);
    return sorted
      ? { title, posterURL, path, categories: [nameFor(entry)] }
      : { title, posterURL, path };
  });
  const names = sorted
    ? groups
        .filter(({ id }) => fresh.some(({ entry }) => entry.group === id))
        .map(({ name }) => namedLike(name) ?? name)
        .filter((name) => !before.includes(name))
    : [];
  if (names.length) categories.update((list) => [...list, ...names]);
  library.update((list) => [...list, ...items]);

  // How far one is comes after, one title at a time; what is in progress first.
  const started = fresh
    .filter(({ entry }) => entry.progress > 0 || entry.group === 'done')
    .sort(
      (a, b) =>
        Number(b.entry.group === 'going') - Number(a.entry.group === 'going') ||
        b.entry.at - a.entry.at,
    )
    .map(({ entry, place }) => ({
      path: safeDecode(place.path),
      at: entry.at,
      ...(entry.group === 'dropped' && { dropped: true }),
    }));
  if (started.length) catchingUp.update((list) => [...list, ...started]);

  const added = new Set(items.map(({ path }) => path));
  return {
    count: items.length,
    undo: () => {
      library.update((list) => list.filter(({ path }) => !added.has(path)));
      catchingUp.update((list) => list.filter(({ path }) => !added.has(path)));
      // Unless something else was put into one meanwhile
      categories.update((list) =>
        list.filter(
          (name) =>
            !names.includes(name) ||
            library.get().some((item) => item.categories?.includes(name)),
        ),
      );
    },
  };
}

/* How far one is */

/** Long enough for an undo */
const FIRST = 12_000;
/** AniList answers 30 questions a minute, and a page can take two. */
const EVERY = 8000;

/**
 * What came from there wasn't opened today: it has the place in the Continue
 * lists, and in the year, that it has there.
 */
function dateBack(key: string, at: number) {
  if (!at) return;
  if (progress.get()[key]) {
    progress.update((all) => ({
      ...all,
      [key]: { ...all[key], updatedAt: at },
    }));
  } else if (watching.get()[key]) {
    watching.update((all) => ({
      ...all,
      [key]: { ...all[key], updatedAt: at },
    }));
  }
}

/**
 * Marks one up to where AniList says one is. What was dropped isn't offered to
 * go on with.
 */
export async function catchUpAt(path: string, at: number, dropped = false) {
  const [, source, kind, slug] = path.split('/');
  const known = (key: string) => !!progress.get()[key] || !!watching.get()[key];
  const run = async (key: string, take: () => Promise<void>) => {
    const before = known(key);
    const waited = !!waiting.get()[key];
    await take();
    if (before || !known(key)) return;
    dateBack(key, at);
    if (dropped) (progress.get()[key] ? hideProgress : hideWatching)(key);
    // It comes from there, so it needn't be sent back.
    if (!waited) waiting.update(({ [key]: _, ...others }) => others);
  };
  if (!isAnimeSource(source)) {
    const key = `${source}/${slug}`;
    const details = await load(`details:${key}`, () =>
      mangaSources[source].details(slug),
    );
    await run(key, () => catchUpManga(key, details, true));
  } else if (kind === 'movies') {
    // Those are left to whoever watched them, as everywhere.
  } else if (isSeasonSource(source)) {
    const season = await load(`details:${source}/seasons/${slug}`, () =>
      getTitle(source, slug, 'seasons'),
    );
    await run(season.key, () => catchUpAnime(season.key, season, true));
  } else {
    const { seasons } = await load(`details:animerco/animes/${slug}`, () =>
      getSeries(slug),
    );
    await run(`animes/${slug}`, async () => {
      // eslint-disable-next-line no-restricted-syntax
      for (const { path: season } of seasons) {
        // The later ones go on from the ones before.
        // eslint-disable-next-line no-await-in-loop
        const page = await load(
          `details:animerco/seasons/${safeDecode(season)}`,
          () => getSeason(safeDecode(season)),
        );
        // eslint-disable-next-line no-await-in-loop
        await catchUpAnime(page.key, page, true);
      }
    });
  }
}

/**
 * Mounted once. It goes on after a restart. One that can't be loaded isn't
 * tried again: it is marked when it is opened, like every other.
 */
export function useCatchingUp() {
  const waits = catchingUp.use().length > 0;
  const isOnline = online.use();
  useEffect(() => {
    if (!waits || !isOnline) return undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = async () => {
      const [job] = catchingUp.get();
      if (!job) return;
      if (library.get().some(({ path }) => path === job.path)) {
        await catchUpAt(job.path, job.at, job.dropped).catch(console.error);
      }
      catchingUp.update((list) => list.filter(({ path }) => path !== job.path));
      if (active) timer = setTimeout(next, EVERY);
    };
    timer = setTimeout(next, FIRST);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [waits, isOnline]);
}
