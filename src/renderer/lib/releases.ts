import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { chapterNumber, numberOf } from './marks';
import { alertOf, isBusy, notify, seeNotices } from './notices';
import { online } from './online';
import {
  Release,
  SeriesItem,
  library,
  prefs,
  progress,
  releases,
  watching,
} from './store';
import { chapterLabel, episodeLabel, safeDecode } from './text';
import {
  getAboutAt,
  getEpisodesAt,
  isAnimeSource,
  isSeasonSource,
} from '../sources/anime';
import { getChaptersOf, mangaSources } from '../sources/manga';

/**
 * Looks for new chapters and episodes of everything in the library, started or
 * not. AniList isn't asked, so it is only the site's own page of each title.
 */

type Part = { path: string; title: string };
export type Found = {
  /** In any order */
  parts: Part[];
  /** Which season, where one page has several */
  of?: string;
  /** No more are coming */
  done: boolean;
  /** Said of anime, for the calendar */
  about?: Release['about'];
};

const HOUR = 60 * 60_000;
const EVERY = 2 * HOUR;
/** A finished series seldom has anything new. */
const EVERY_DONE = 48 * HOUR;
/** After a site didn't answer */
const AGAIN = HOUR / 2;
/** One title after another, so that no site is asked for much at once */
const PAUSE = 3_000;
/* Whoever opens the calendar waits for its anime, so those come first there. */
const PAUSE_WAITED = 500;
const TOGETHER_WAITED = 3;
/** The app has enough to load when it opens. */
const FIRST = 15_000;
/** So that several are one alert */
const TOGETHER = 12_000;
const MOST_ALERTS = 2;

const isAnimePath = (path: string) => isAnimeSource(path.split('/')[1]);

/** What is new since `before`; nothing the first time */
export function compare(
  before: Release | undefined,
  { parts, of, done, about }: Found,
  anime: boolean,
  finished: string[],
  now: number,
): Release {
  const read = new Set(finished.map(safeDecode));
  const numbered = parts
    .map((part) => ({
      ...part,
      number: Number((anime ? numberOf : chapterNumber)(part) ?? NaN),
    }))
    .filter(({ number }) => !Number.isNaN(number))
    .sort((a, b) => a.number - b.number);
  const top = numbered.at(-1);
  if (!top) {
    return {
      ...before,
      fresh: before?.fresh ?? 0,
      at: now,
      done,
      ...(about && { about }),
    };
  }

  const label = (anime ? episodeLabel : chapterLabel)(top.title);
  // Only for a while: what came days later wasn't there yet.
  const seen = now - (before?.opened ?? -Infinity) < HOUR;
  const next = {
    at: now,
    newest: top.number,
    label,
    of,
    done,
    ...(about && { about }),
  };
  if (!before || before.newest === undefined || seen) {
    return { ...next, fresh: 0 };
  }
  // Another season starts at 1 again.
  const from = before.of === of ? before.newest : -1;
  const added = new Set(
    numbered
      .filter(
        ({ number, path }) => number > from && !read.has(safeDecode(path)),
      )
      .map(({ number }) => number),
  );
  return {
    ...next,
    // One that was taken down and put up again isn't new.
    newest: before.of === of ? Math.max(top.number, before.newest) : top.number,
    fresh: before.fresh + added.size,
  };
}

export function textOf({ fresh, label = '' }: Release, anime: boolean) {
  if (fresh === 1) return `${label} is out`;
  return `${fresh} new ${anime ? 'episodes' : 'chapters'}, up to ${label.replace(/^(?:Chapter|Episode) /, '')}`;
}

const LINES = 3;
/** What fits a line of Windows' notifications */
const LETTERS = 42;

/** Several titles in one: "Episode 7: One Piece", a line for each */
export function linesOf(all: { title: string; label?: string }[]) {
  const shown = all.length > LINES ? all.slice(0, LINES - 1) : all;
  const lines = shown.map(({ title, label }) => {
    const line = label ? `${label}: ${title}` : title;
    return line.length > LETTERS
      ? `${line.slice(0, LETTERS - 1).trimEnd()}…`
      : line;
  });
  const left = all.length - shown.length;
  return [...lines, ...(left ? [`and ${left} more`] : [])].join('\n');
}

async function ask(path: string): Promise<Found | null> {
  const [, source, kind, slug] = path.split('/');
  if (!slug || kind === 'movies') return null;
  const name = safeDecode(slug);
  return isAnimeSource(source)
    ? getEpisodesAt(source, kind, name)
    : getChaptersOf(source, name);
}

/** The finished ones, wherever they are kept */
function finishedOf(path: string) {
  const [, source, kind, slug] = safeDecode(path).split('/');
  if (!isAnimeSource(source)) {
    return progress.get()[`${source}/${slug}`]?.read ?? [];
  }
  if (isSeasonSource(source)) {
    return watching.get()[`${source}/${kind}/${slug}`]?.watched ?? [];
  }
  // Animerco's are kept under the series, whose name a season doesn't say.
  return Object.entries(watching.get()).flatMap(([key, { watched }]) =>
    key.startsWith('animes/') ? watched : [],
  );
}

const canCheck = ({ path }: SeriesItem) => {
  const [, source, kind] = path.split('/');
  return kind !== 'movies' && (isAnimeSource(source) || !!mangaSources[source]);
};

export const isDue = (release: Release | undefined, now: number) =>
  !release || now - release.at > (release.done ? EVERY_DONE : EVERY);

/** One from before the calendar, whose page has to be looked at once more */
const needsAbout = (path: string, release: Release | undefined) =>
  isAnimePath(path) && !release?.done && release?.about === undefined;

const idOf = (path: string) => `release:${safeDecode(path)}`;

function noticeOf({ title, path, posterURL }: SeriesItem, release: Release) {
  return {
    id: idOf(path),
    kind: 'release' as const,
    title,
    text: textOf(release, isAnimePath(path)),
    path,
    coverURL: posterURL,
  };
}

let found: { item: SeriesItem; release: Release }[] = [];
let telling: ReturnType<typeof setTimeout> | undefined;

function tell() {
  telling = undefined;
  // Not those that were opened meanwhile
  const all = found.filter(
    ({ item }) => releases.get()[safeDecode(item.path)]?.fresh,
  );
  found = [];
  if (all.length > MOST_ALERTS) {
    alertOf({
      id: 'releases',
      kind: 'release',
      title: `New in your library: ${all.length} titles`,
      text: linesOf(
        all.map(({ item, release: { label } }) => ({
          title: item.title,
          label,
        })),
      ),
      path: '/',
      coverURL: all[0].item.posterURL,
    });
  } else all.forEach(({ item, release }) => alertOf(noticeOf(item, release)));
}

const keep = (path: string, release: Release) =>
  releases.update((all) => ({ ...all, [safeDecode(path)]: release }));

async function check(item: SeriesItem) {
  const { path } = item;
  const known = () => releases.get()[safeDecode(path)];
  try {
    const parts = await ask(path);
    const before = known();
    if (!parts) {
      // Nothing to look at, so the others get their turn.
      keep(path, {
        ...before,
        fresh: before?.fresh ?? 0,
        about: before?.about ?? null,
        at: Date.now(),
      });
      return;
    }
    const release = compare(
      before,
      parts,
      isAnimePath(path),
      finishedOf(path),
      Date.now(),
    );
    // Taken out of the library meanwhile
    if (!library.get().some((one) => one.path === path)) return;
    if (!prefs.get().notifyReleases) {
      // Only for the calendar
      keep(path, { ...release, fresh: before?.fresh ?? 0 });
      return;
    }
    keep(path, release);
    if (release.fresh <= (before?.fresh ?? 0)) return;
    notify(noticeOf(item, release), false);
    found = [
      ...found.filter((one) => one.item.path !== path),
      { item, release },
    ];
    telling ??= setTimeout(tell, TOGETHER);
  } catch (error) {
    console.error(error);
    const before = known();
    const wait = before?.done ? EVERY_DONE : EVERY;
    keep(path, {
      ...before,
      fresh: before?.fresh ?? 0,
      at: Date.now() - wait + AGAIN,
      about: before?.about ?? null,
    });
  }
}

/**
 * For the calendar, which waits for it. AniZone's page says enough in half a
 * second, where its newest episodes can take ten; those are looked for later.
 */
async function learnAbout(item: SeriesItem, again = true): Promise<void> {
  const [, source, , slug] = item.path.split('/');
  if (source !== 'anizone') return check(item);
  try {
    const learned = await getAboutAt(safeDecode(slug));
    const before = releases.get()[safeDecode(item.path)];
    keep(item.path, { ...(before ?? { at: 0, fresh: 0 }), ...learned });
    return undefined;
  } catch {
    if (!again) return check(item);
    // Much is asked for at the start, and some of it refused.
    await new Promise((resolve) => {
      setTimeout(resolve, PAUSE_WAITED * 3);
    });
    return learnAbout(item, false);
  }
}

/** The page of the title that is open, also while it is read or watched */
export function pageOpen(pathname: string, series?: string) {
  const [, source, kind, slug] = pathname.split('/');
  if (source === 'es') return series;
  if (kind === 'read' && slug) return `/${source}/manga/${slug}`;
  return slug && ['manga', 'seasons', 'animes', 'movies'].includes(kind)
    ? `/${source}/${kind}/${slug}`
    : undefined;
}

/** Whoever opens a title sees what is new there. */
function visit(page: string) {
  const path = safeDecode(page);
  seeNotices((one) => safeDecode(one.path) === path);
  const known = releases.get()[path];
  if (!known) return;
  // What came since the last look is on the page too, so it isn't news later.
  const stale = Date.now() - known.at > PAUSE;
  if (!known.fresh && !stale) return;
  keep(path, {
    ...known,
    fresh: 0,
    ...(stale && { at: 0, opened: Date.now() }),
  });
}

/** Mounted once */
export function useReleases() {
  const { pathname, state } = useLocation();
  const series = (state as { series?: string } | null)?.series;
  const page = pageOpen(pathname, series);
  const isOnline = online.use();
  const { notifyReleases } = prefs.use();
  // The connection is for what is watched or read.
  const active =
    isOnline &&
    (notifyReleases || pathname === '/calendar') &&
    !isBusy(pathname);

  useEffect(() => {
    if (page) visit(page);
  }, [page]);

  const isWaiting = pathname === '/calendar';
  useEffect(() => {
    if (!active) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      const now = Date.now();
      const all = releases.get();
      const at = ({ path }: SeriesItem) => all[safeDecode(path)]?.at ?? 0;
      const due = library
        .get()
        .filter(canCheck)
        .filter(({ path }) => {
          const release = all[safeDecode(path)];
          return isDue(release, now) || needsAbout(path, release);
        })
        .sort((a, b) => at(a) - at(b));
      const wanted = isWaiting
        ? due.filter(({ path }) => needsAbout(path, all[safeDecode(path)]))
        : [];
      await Promise.all(
        wanted.length
          ? wanted.slice(0, TOGETHER_WAITED).map((item) => learnAbout(item))
          : due.slice(0, 1).map(check),
      );
      if (stopped) return;
      timer = setTimeout(run, wanted.length ? PAUSE_WAITED : PAUSE);
    };
    timer = setTimeout(
      run,
      isWaiting ? 0 : Math.max(PAUSE, FIRST - performance.now()),
    );
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, isWaiting]);

  // What is known of a title goes with it.
  const kept = library.use();
  useEffect(() => {
    const paths = new Set(kept.map(({ path }) => safeDecode(path)));
    const all = Object.entries(releases.get());
    const left = all.filter(([path]) => paths.has(path));
    if (left.length < all.length) releases.set(Object.fromEntries(left));
  }, [kept]);
}

/** How many are new of a title in the library */
export function useFresh() {
  const all = releases.use();
  return (path: string) => all[safeDecode(path)]?.fresh ?? 0;
}
