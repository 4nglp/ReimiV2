import { removeFromHistory, removedKeys, useRemoved } from './past';
import { sharp } from './pictures';
import { seasonPage, usePosters } from './posters';
import {
  Progress,
  SeriesItem,
  Watching,
  isRead,
  inProgress,
  progress,
  watching,
} from './store';
import { chapterLabel, percent, safeDecode, splitChapterTitle } from './text';
import { episodeOf, isFinished, playTime, upNext, watchPath } from './watching';
import { isAnimeSource, isSeasonSource, pageOf } from '../sources/anime';
import { isNovel } from '../sources/manga';
import { Opening } from '../types';

/** A series left in the middle, manga or anime */
export type Going = {
  key: string;
  kind: 'manga' | 'anime';
  /** Of the chapter, episode or movie */
  path: string;
  /** Back to the page or the second it was left at */
  to: string;
  opening: Opening;
  /** The page of the series */
  about: string;
  title: string;
  /** "Manhwa", once it was opened */
  type?: string;
  coverURL: string;
  /** The cover isn't known, so that is a picture of the episode */
  wide: boolean;
  /** "Chapter 12" */
  label: string;
  /** The number of the newest one */
  newest?: string;
  /** The chapter's own */
  name?: string;
  /** "4 / 20", or "20%" of a novel's chapter; empty when it hasn't been started */
  position: string;
  /** How much is done, from 0 to 1 */
  share: number;
  /** Nothing left until a new one comes out */
  caughtUp: boolean;
  /** All of it is done, and no more is coming */
  completed: boolean;
  /** How many pages it has, where it has any */
  pages: number;
  updatedAt: number;
  /** How many chapters or episodes are read or watched */
  done: number;
  /** About how long that took to watch */
  minutes: number;
  /** About how many minutes one chapter or episode takes */
  each: number;
  /** Out of the history; returns an undo */
  remove: () => () => void;
};

/** An episode's length where it isn't known */
const USUAL_MINUTES = 24;

/** Of a page, and of a novel's paragraph */
const PAGE_MINUTES = 0.25;
const PARAGRAPH_MINUTES = 0.2;
/** Strips are cut into any number of pages, so that says nothing there. */
const STRIP_MINUTES = 6;
const SHORTEST = 3;
const LONGEST = { manga: 12, novel: 40 };

function readingTime({ total, type = '' }: Progress, novel: boolean) {
  if (!total) return 0;
  if (/manhwa|manhua|webtoon/i.test(type) && !novel) return STRIP_MINUTES;
  const [one, longest] = novel
    ? [PARAGRAPH_MINUTES, LONGEST.novel]
    : [PAGE_MINUTES, LONGEST.manga];
  return Math.min(longest, Math.max(SHORTEST, total * one));
}

/** What to read for someone coming back: the same chapter, or the one after */
export function readNext(item: Progress) {
  const { chapterPath, chapterTitle, page, total, next } = item;
  const finished = isRead(item);
  return finished && next
    ? {
        chapterPath: next.path,
        chapterTitle: next.title,
        page: 0,
        total: 0,
        caughtUp: false,
      }
    : { chapterPath, chapterTitle, page, total, caughtUp: finished };
}

/** Gaps count as not done. `done` is only of the season one is in. */
const allDone = (caughtUp: boolean, done: string[], ended?: number) =>
  caughtUp && !!ended && new Set(done).size >= ended;

/** Animerco's seasons share an entry: "bleach-season-2-الحلقة-5" */
const seasonOf = (path: string) => path.replace(/-الحلقة-.*$/, '');

type PosterOf = ReturnType<typeof usePosters>;

function readingOn([key, item]: [string, Progress], posterOf: PosterOf): Going {
  const slash = key.indexOf('/');
  const source = key.slice(0, slash);
  const manga = encodeURIComponent(key.slice(slash + 1));
  const { chapterPath, chapterTitle, page, total, caughtUp } = readNext(item);
  const novel = isNovel(key);
  const about = `/${source}/manga/${manga}`;
  const place = novel ? percent(page, total) : `${page} / ${total}`;
  return {
    key,
    kind: 'manga',
    path: chapterPath,
    to: `/${source}/read/${manga}/${encodeURIComponent(chapterPath)}`,
    opening: { title: item.title, coverURL: item.posterURL },
    about,
    title: item.title,
    type: item.type,
    coverURL: posterOf(item.posterURL, about),
    wide: false,
    label: chapterLabel(chapterTitle),
    newest: item.newest,
    name: splitChapterTitle(chapterTitle).name,
    position: total && !caughtUp ? place : '',
    caughtUp,
    completed: allDone(caughtUp, item.read, item.ended),
    share: total ? page / total : 0,
    pages: novel ? 0 : total,
    updatedAt: item.updatedAt,
    done: new Set(item.read).size,
    minutes: 0,
    // The last one's length, also when the next one comes now
    each: readingTime(item, novel),
    remove: () => removeFromHistory(key),
  };
}

function watchingOn(
  [key, item]: [string, Watching],
  posterOf: PosterOf,
): Going {
  const { path, time, duration } = upNext(item);
  const caughtUp = isFinished(time, duration);
  const picture = sharp(item.posterURL);
  const about = pageOf(key);
  const count = new Set(item.watched).size;
  const coverURL = posterOf(
    item.coverURL,
    ...(key.startsWith('animes/') ? [seasonPage(path)] : []),
    about,
  );
  return {
    key,
    kind: 'anime',
    path,
    to: watchPath(key, path),
    opening: {
      title: item.title,
      coverURL: item.coverURL,
      pictureURL: picture,
      series: about,
    },
    about,
    title: item.title,
    coverURL: coverURL || picture,
    wide: !coverURL,
    label: /(^|\/)movies\//.test(key) ? 'Movie' : episodeOf(path),
    newest: item.newest,
    position:
      duration && !caughtUp ? `${playTime(time)} / ${playTime(duration)}` : '',
    caughtUp,
    completed: allDone(
      caughtUp,
      key.startsWith('animes/')
        ? item.watched.filter((done) => seasonOf(done) === seasonOf(path))
        : item.watched,
      item.ended,
    ),
    share: duration ? time / duration : 0,
    pages: 0,
    updatedAt: item.updatedAt,
    done: count,
    minutes: count * (item.duration ? item.duration / 60 : USUAL_MINUTES),
    each: item.duration / 60,
    remove: () => removeFromHistory(key),
  };
}

/** Most recent first */
export function useReading() {
  const posterOf = usePosters();
  return inProgress(progress.use()).map((item) => readingOn(item, posterOf));
}

export function useWatching() {
  const posterOf = usePosters();
  return inProgress(watching.use()).map((item) => watchingOn(item, posterOf));
}

/** What the cover of one that isn't in the middle of something says */
export function stateOf({ label, caughtUp, completed }: Going) {
  if (!caughtUp) return 'Up next';
  if (label === 'Movie') return 'Watched';
  return completed ? 'Completed' : 'Caught up';
}

/** "Ch. 12 / 40"; with both numbers the whole word doesn't fit under a cover */
export const withNewest = ({ label, newest }: Going) =>
  newest && /\d(?: \(\w+\))?$/.test(label)
    ? `${label
        .replace(/ \(\w+\)$/, '')
        .replace('Chapter', 'Ch.')
        .replace('Episode', 'Ep.')} / ${newest}`
    : label;

export function useGoing() {
  const reading = useReading();
  const seen = useWatching();
  return [...reading, ...seen].sort((a, b) => b.updatedAt - a.updatedAt);
}

/** The same without the posters chosen here, for others to see */
export function goingNow() {
  const own = (url?: string) => url ?? '';
  const read = progress.get();
  const seen = watching.get();
  const removed = removedKeys();
  return {
    reading: inProgress(read).map((item) => readingOn(item, own)),
    seen: inProgress(seen).map((item) => watchingOn(item, own)),
    history: [
      ...Object.entries(read).map((item) => readingOn(item, own)),
      ...Object.entries(seen).map((item) => watchingOn(item, own)),
    ].filter(({ key }) => !removed.has(key)),
  };
}

/** All that was opened, also what left the lists, but not what was removed */
export function useHistory() {
  const posterOf = usePosters();
  const read = Object.entries(progress.use());
  const seen = Object.entries(watching.use());
  const removed = useRemoved();
  return [
    ...read.map((item) => readingOn(item, posterOf)),
    ...seen.map((item) => watchingOn(item, posterOf)),
  ].filter(({ key }) => !removed.has(key));
}

export const isAnime = ({ path }: SeriesItem) =>
  isAnimeSource(path.split('/')[1]);

export type Kind = 'manga' | 'novels' | 'anime';

export function kindOf(item: SeriesItem): Kind {
  if (isAnime(item)) return 'anime';
  return isNovel(item.path) ? 'novels' : 'manga';
}

/** How far each title in the library is, also those taken off the lists */
export function usePlaces() {
  const read = progress.use();
  const seen = watching.use();
  const posterOf = usePosters();
  return (item: SeriesItem): Going | undefined => {
    const [, source, kind, ...rest] = safeDecode(item.path).split('/');
    const slug = rest.join('/');
    if (!isAnime(item)) {
      const key = `${source}/${slug}`;
      return read[key] && readingOn([key, read[key]], posterOf);
    }
    if (isSeasonSource(source)) {
      const key = `${source}/${kind}/${slug}`;
      return seen[key] && watchingOn([key, seen[key]], posterOf);
    }
    if (kind !== 'seasons') {
      const key = `${kind}/${slug}`;
      return seen[key] && watchingOn([key, seen[key]], posterOf);
    }
    // Kept under the series; the episode says which season it was.
    const entry = Object.entries(seen).find(([, { path }]) =>
      path.startsWith(`${slug}-الحلقة`),
    );
    return entry && watchingOn(entry, posterOf);
  };
}

/** The source's own cover of a title in the library, sharp */
export const ownCoverOf = (item: SeriesItem) =>
  // Saved before sharper covers were used
  isAnime(item) ? sharp(item.posterURL) : item.posterURL;

/** The covers to show: what was chosen, or else the source's own */
export function useCovers() {
  const posterOf = usePosters();
  return (item: SeriesItem) => posterOf(ownCoverOf(item), item.path);
}
