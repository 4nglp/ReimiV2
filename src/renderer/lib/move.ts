import type { Ep } from '../ext/animerco/types';
import {
  SeriesItem,
  Watching,
  banners,
  caught,
  favorites,
  isRead,
  library,
  posters,
  progress,
  views,
  watching,
} from './store';
import {
  episodeLabel,
  episodeNumber,
  safeDecode,
  splitChapterTitle,
} from './text';
import { episodeOf, isFinished } from './watching';

/**
 * Moves a title from one source to another, with all that was kept of it. The
 * two only have the numbers of their chapters or episodes in common, so what
 * is read or watched is found again by those.
 */

export type Undo = () => void;

/** A chapter or episode of either */
export type Part = {
  path: string;
  title: string;
  number: string;
  /** Of an episode */
  coverURL?: string;
};

/** The title on one of the sources */
export type Side = {
  /** Its page */
  path: string;
  /** What its progress is kept under */
  key: string;
  title: string;
  posterURL: string;
  type?: string;
  anilistURL?: string;
  /** The oldest first */
  parts: Part[];
};

/** What it was, which can be known without its site */
export type Old = {
  /** All its pages here */
  paths: string[];
  key: string;
  /** What the site lists, if it could be asked */
  parts: Part[] | null;
};

const MOVIE = 'movie';
export const isMovieKey = (key: string) => /(^|\/)movies\//.test(key);
export const isAnimeKey = (key: string) =>
  /^(?:animes|movies|shahiid|anizone)\//.test(key);

/** "012", "12 - Name" -> "12"; what has none is known by its words */
const plain = (number: string) => {
  const digits = number.match(/^\d+(?:\.\d+)?(?![\d.])/)?.[0];
  return digits ? String(Number(digits)) : number.trim().toLowerCase();
};
const chapterPlace = (title: string) => plain(splitChapterTitle(title).number);
const episodePlace = (label: string) =>
  plain(episodeNumber(label) || label.trim());

/** Chapters come newest first */
export const chapterParts = (
  chapters: { path: string; title: string }[],
): Part[] =>
  chapters
    .map(({ path, title }) => ({
      path: safeDecode(path),
      title,
      number: chapterPlace(title),
    }))
    .reverse();

export const episodeParts = (eps: Ep[], key: string): Part[] =>
  eps.map(({ path, title, coverURL }) => ({
    path: safeDecode(path),
    title,
    number: isMovieKey(key) ? MOVIE : episodePlace(episodeLabel(title)),
    coverURL,
  }));

const numbersIn = (numbers: string[]) =>
  numbers.map(Number).filter((number) => !Number.isNaN(number));

/**
 * Seasons can be numbered on from the one before: then the other's have no
 * number in common with them, and what is between them is added.
 */
export function shiftOf(from: string[], to: string[]) {
  const [old, now] = [numbersIn(from), numbersIn(to)];
  if (!old.length || !now.length) return 0;
  const [first, start] = [Math.min(...old), Math.min(...now)];
  const apart = start > Math.max(...old) || first > Math.max(...now);
  return apart ? start - first : 0;
}

/** What is done there, by number, and those that aren't there */
export function carry(
  /** All that the old one lists, `null` when that isn't known */
  from: string[] | null,
  done: string[],
  to: Pick<Part, 'path' | 'number'>[],
) {
  const has = new Set(done);
  const listed = from && new Set(from);
  const there = new Set(to.map(({ number }) => number));
  const known = (i: number) =>
    has.has(to[i].number) || !!listed?.has(to[i].number);
  /** The next one that both have, from there on */
  const beside = (i: number, step: 1 | -1) => {
    let at = i + step;
    while (at >= 0 && at < to.length && !known(at)) at += step;
    return to[at]?.number;
  };
  const paths = to
    .filter(({ number }, i) => {
      if (has.has(number)) return true;
      if (!listed || known(i)) return false;
      // Only this one has it: passed over, if what is around it is done
      const [before, after] = [beside(i, -1), beside(i, 1)];
      return (
        after !== undefined &&
        has.has(after) &&
        (before === undefined || has.has(before))
      );
    })
    .map(({ path }) => path);
  return {
    done: paths,
    left: [...has].filter((number) => !there.has(number)),
  };
}

/** Where one is on the old one */
type Place = {
  number: string;
  label: string;
  finished: boolean;
};

/** What was done there and where one is, by number */
function stateOf(
  { key, parts }: Old,
  to: Side,
): {
  from: string[] | null;
  done: string[];
  at: Place;
  guessed: boolean;
} | null {
  const numberAt = new Map(parts?.map(({ path, number }) => [path, number]));
  if (isAnimeKey(key)) {
    const saved = watching.get()[key];
    if (!saved) return null;
    const numberOf = (path: string) =>
      isMovieKey(key)
        ? MOVIE
        : (numberAt.get(path) ?? episodePlace(episodeOf(path)));
    // Animerco's seasons are kept together, and each begins with 1.
    const season = (path: string) =>
      key.startsWith('animes/') ? path.replace(/-الحلقة-.*$/, '') : '';
    const mine = saved.watched.filter(
      (path) => season(path) === season(saved.path),
    );
    const from = parts?.map(({ number }) => number) ?? null;
    const done = mine.map(numberOf);
    const shift = shiftOf(
      from ?? [],
      to.parts.map(({ number }) => number),
    );
    const moved = (number: string) =>
      shift && /^\d/.test(number) ? String(Number(number) + shift) : number;
    return {
      from: from && from.map(moved),
      done: done.map(moved),
      at: {
        number: moved(numberOf(saved.path)),
        label: isMovieKey(key) ? 'Movie' : episodeOf(saved.path),
        finished: isFinished(saved.time, saved.duration),
      },
      guessed: false,
    };
  }
  const saved = progress.get()[key];
  if (!saved) return null;
  const at = {
    number: chapterPlace(saved.chapterTitle),
    label: saved.chapterTitle,
    finished: isRead(saved),
  };
  if (parts) {
    return {
      from: parts.map(({ number }) => number),
      // One that the site doesn't list any more has only its address left.
      done: saved.read.map((path) => numberAt.get(path) ?? `?${path}`),
      at,
      guessed: false,
    };
  }
  // Nothing says which chapters those were, so it is all before this one.
  const place = Number(at.number);
  return {
    from: null,
    done: saved.read.length
      ? to.parts
          .map(({ number }) => number)
          .filter((number) =>
            at.finished ? Number(number) <= place : Number(number) < place,
          )
      : [],
    at,
    guessed: true,
  };
}

/** What a move would do, to be shown before */
export type Plan = {
  from: Old;
  to: Side;
  /** Paths there, all that is done */
  done: string[];
  /** How many of those that were done aren't there */
  left: number;
  /** The one it goes on from, `null` when there is nothing to go on with */
  place: {
    path: string;
    title: string;
    /** Finished, so it goes on with the one after it */
    finished: boolean;
    /** The very same, so the page or the minute stays too */
    exact: boolean;
  } | null;
  /** Its site couldn't be asked, so all before the last chapter counts */
  guessed: boolean;
  categories: string[];
  hearted: boolean;
  poster: boolean;
  kept: boolean;
};

const at = <T>(all: Record<string, T>, paths: string[]) =>
  paths.map((path) => all[path]).find(Boolean);
const isOneOf = (paths: string[]) => (item: { path: string }) =>
  paths.includes(safeDecode(item.path));

export function planMove(from: Old, to: Side): Plan {
  const items = library.get().filter(isOneOf(from.paths));
  const about = {
    from,
    to,
    categories: [...new Set(items.flatMap((item) => item.categories ?? []))],
    kept: items.length > 0,
    hearted: favorites.get().some(isOneOf(from.paths)),
    poster: !!at(posters.get(), from.paths),
  };
  const was = stateOf(from, to);
  if (!was) {
    return { ...about, done: [], left: 0, place: null, guessed: false };
  }
  const { done, left } = carry(was.from, was.done, to.parts);
  const others = isAnimeKey(from.key)
    ? watching.get()[from.key].watched.length - was.done.length
    : 0;
  const same = to.parts.find(({ number }) => number === was.at.number);
  const has = new Set(done);
  const last = [...to.parts].reverse().find(({ path }) => has.has(path));
  let place: Plan['place'] = null;
  if (same && (!was.at.finished || has.has(same.path))) {
    const { path, title } = same;
    place = { path, title, finished: was.at.finished, exact: true };
  } else if (last) {
    place = {
      path: last.path,
      title: last.title,
      finished: true,
      exact: false,
    };
  }
  return {
    ...about,
    done,
    left: left.length + others,
    place,
    guessed: was.guessed && done.length > 0,
  };
}

/** Puts single entries back, whatever else changed since */
const putBack = <T>(
  store: {
    get: () => Record<string, T>;
    update: (change: (all: Record<string, T>) => Record<string, T>) => void;
  },
  keys: string[],
) => {
  const before = store.get();
  return () =>
    store.update((all) => {
      const next = { ...all };
      keys.forEach((key) => {
        if (key in before) next[key] = before[key];
        else delete next[key];
      });
      return next;
    });
};

/** The new one takes the place of the first of the old ones. */
function replaceIn<T extends SeriesItem>(
  store: { get: () => T[]; update: (change: (all: T[]) => T[]) => void },
  paths: string[],
  to: string,
  valueOf: (old: T[], there?: T) => T,
): Undo {
  const before = store.get();
  const old = before.filter(isOneOf(paths));
  if (!old.length) return () => {};
  const isNew = isOneOf([to]);
  const there = before.find(isNew);
  const next = valueOf(old, there);
  store.update((all) =>
    all.flatMap((item) => {
      if (item === old[0]) return [next];
      return old.includes(item) || isNew(item) ? [] : [item];
    }),
  );
  return () =>
    store.update((all) => {
      const known = new Set(before.map(({ path }) => path));
      const mine = isOneOf([...paths, to]);
      const now = new Map(all.map((item) => [item.path, item]));
      // In their old order, without what was taken out since
      return [
        ...before.flatMap((item) => {
          if (mine(item)) return [item];
          return now.has(item.path) ? [now.get(item.path)!] : [];
        }),
        ...all.filter((item) => !known.has(item.path) && !mine(item)),
      ];
    });
}

const without = <T>(all: Record<string, T>, keys: string[]) =>
  Object.fromEntries(
    Object.entries(all).filter(([key]) => !keys.includes(key)),
  ) as Record<string, T>;

const indexIn = (parts: Part[], path?: string) =>
  parts.findIndex((part) => part.path === path);

/**
 * How far one is there. When not all could come along, or it has another
 * season, the old one keeps its own, only out of the Continue lists.
 */
function moveProgress({ from, to, done, left, place }: Plan): Undo {
  const stays = left > 0 || !place;
  if (isAnimeKey(from.key)) {
    const undo = putBack(watching, [from.key, to.key]);
    const old = watching.get()[from.key];
    const there = watching.get()[to.key];
    const part = place && to.parts[indexIn(to.parts, place.path)];
    const watched = [...new Set([...(there?.watched ?? []), ...done])];
    const ahead =
      !!there &&
      (!part || indexIn(to.parts, there.path) > indexIn(to.parts, part.path));
    const next = part && to.parts[indexIn(to.parts, part.path) + 1]?.path;
    watching.update(
      (all) =>
        ({
          ...(stays ? all : without(all, [from.key])),
          ...(stays && {
            [from.key]: { ...old, hidden: true, removed: old.removed ?? 0 },
          }),
          ...(ahead && { [to.key]: { ...there, watched } }),
          ...(!ahead &&
            part && {
              [to.key]: {
                title: to.title,
                posterURL: part.coverURL || to.posterURL,
                coverURL: to.posterURL,
                path: part.path,
                time: place.exact ? old.time : 1,
                duration: place.exact ? old.duration : 1,
                next,
                updatedAt: Math.max(old.updatedAt, there?.updatedAt ?? 0),
                watched,
                hidden: !!old.hidden || (place.finished && !next),
                removed: old.removed,
              },
            }),
        }) as Record<string, Watching>,
    );
    return undo;
  }
  const undo = putBack(progress, [from.key, to.key]);
  const old = progress.get()[from.key];
  const there = progress.get()[to.key];
  const read = [...new Set([...(there?.read ?? []), ...done])];
  const ahead =
    !!there &&
    (!place ||
      indexIn(to.parts, there.chapterPath) > indexIn(to.parts, place.path));
  const after = place && to.parts[indexIn(to.parts, place.path) + 1];
  progress.update((all) => ({
    ...(stays ? all : without(all, [from.key])),
    ...(stays && {
      [from.key]: { ...old, hidden: true, removed: old.removed ?? 0 },
    }),
    ...(ahead && { [to.key]: { ...there, read } }),
    ...(!ahead &&
      place && {
        [to.key]: {
          title: to.title,
          posterURL: to.posterURL,
          type: to.type || old.type,
          chapterPath: place.path,
          chapterTitle: place.title,
          page: place.exact ? old.page : 1,
          total: place.exact ? old.total : 1,
          next: after ? { path: after.path, title: after.title } : undefined,
          updatedAt: Math.max(old.updatedAt, there?.updatedAt ?? 0),
          read,
          hidden: old.hidden,
          removed: old.removed,
        },
      }),
  }));
  return undo;
}

/** Does it. Everything is back as it was after the undo. */
export function moveTitle(plan: Plan): Undo {
  const { from, to } = plan;
  const item = { title: to.title, posterURL: to.posterURL, path: to.path };
  const page = safeDecode(to.path);
  const undos: Undo[] = [];

  undos.push(
    replaceIn(library, from.paths, page, (_, there) => {
      const categories = [
        ...new Set([...(there?.categories ?? []), ...plan.categories]),
      ];
      return categories.length ? { ...item, categories } : item;
    }),
    replaceIn(favorites, from.paths, page, (old, there) => ({
      ...item,
      // AniList is asked about both, and has to be told of the same one.
      anilistURL: old[0].anilistURL ?? there?.anilistURL ?? to.anilistURL,
    })),
  );

  const poster = at(posters.get(), from.paths);
  if (poster) {
    undos.push(putBack(posters, [...from.paths, page]));
    posters.update((all) => ({
      ...without(all, from.paths),
      [page]: all[page] ?? poster,
    }));
  }

  const shown = Object.keys(banners.get()).filter((name) =>
    isOneOf(from.paths)(banners.get()[name]),
  );
  if (shown.length) {
    undos.push(putBack(banners, shown));
    banners.update((all) => ({
      ...all,
      ...Object.fromEntries(
        shown.map((name) => [name, { ...all[name], path: to.path }]),
      ),
    }));
  }

  const view = views.get()[from.key];
  if (view && !views.get()[to.key]) {
    undos.push(putBack(views, [to.key]));
    views.update((all) => ({ ...all, [to.key]: view }));
  }

  // What was taken from AniList before needn't be taken again.
  const taken = Object.entries(caught.get()).filter(([name]) =>
    name.startsWith(`${from.key} `),
  );
  if (taken.length) {
    const names = taken.map(([name]) => to.key + name.slice(from.key.length));
    undos.push(putBack(caught, names));
    caught.update((all) => ({
      ...all,
      ...Object.fromEntries(
        taken.map(([, place], i) => [
          names[i],
          Math.max(place, all[names[i]] ?? 0),
        ]),
      ),
    }));
  }

  const has = isAnimeKey(from.key) ? watching.get() : progress.get();
  if (has[from.key]) undos.push(moveProgress(plan));
  return () => undos.reverse().forEach((undo) => undo());
}
