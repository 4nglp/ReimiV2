import { sharp } from './pictures';
import {
  Progress,
  SeriesItem,
  Watching,
  hideProgress,
  isRead,
  hideWatching,
  inProgress,
  progress,
  watching,
} from './store';
import { chapterLabel, percent, safeDecode, splitChapterTitle } from './text';
import { episodeOf, isFinished, playTime, upNext, watchPath } from './watching';
import { isAnimeSource, pageOf } from '../sources/anime';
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
  /** How many pages it has, where it has any */
  pages: number;
  updatedAt: number;
  hide: () => void;
};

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

function readingOn([key, item]: [string, Progress]): Going {
  const slash = key.indexOf('/');
  const source = key.slice(0, slash);
  const manga = encodeURIComponent(key.slice(slash + 1));
  const { chapterPath, chapterTitle, page, total, caughtUp } = readNext(item);
  const novel = isNovel(key);
  const place = novel ? percent(page, total) : `${page} / ${total}`;
  return {
    key,
    kind: 'manga',
    path: chapterPath,
    to: `/${source}/read/${manga}/${encodeURIComponent(chapterPath)}`,
    opening: { title: item.title, coverURL: item.posterURL },
    about: `/${source}/manga/${manga}`,
    title: item.title,
    coverURL: item.posterURL,
    wide: false,
    label: chapterLabel(chapterTitle),
    newest: item.newest,
    name: splitChapterTitle(chapterTitle).name,
    position: total && !caughtUp ? place : '',
    caughtUp,
    share: total ? page / total : 0,
    pages: novel ? 0 : total,
    updatedAt: item.updatedAt,
    hide: () => hideProgress(key),
  };
}

function watchingOn([key, item]: [string, Watching]): Going {
  const { path, time, duration } = upNext(item);
  const caughtUp = isFinished(time, duration);
  const picture = sharp(item.posterURL);
  return {
    key,
    kind: 'anime',
    path,
    to: watchPath(key, path),
    opening: {
      title: item.title,
      coverURL: item.coverURL,
      pictureURL: picture,
    },
    about: pageOf(key),
    title: item.title,
    coverURL: item.coverURL || picture,
    wide: !item.coverURL,
    label: key.startsWith('movies/') ? 'Movie' : episodeOf(path),
    newest: item.newest,
    position:
      duration && !caughtUp ? `${playTime(time)} / ${playTime(duration)}` : '',
    caughtUp,
    share: duration ? time / duration : 0,
    pages: 0,
    updatedAt: item.updatedAt,
    hide: () => hideWatching(key),
  };
}

/** Most recent first */
export const useReading = () => inProgress(progress.use()).map(readingOn);

export const useWatching = () => inProgress(watching.use()).map(watchingOn);

/** "Ch. 12 / 40"; with both numbers the whole word doesn't fit under a cover */
export const withNewest = ({ label, newest }: Going) =>
  newest && /\d$/.test(label)
    ? `${label.replace('Chapter', 'Ch.').replace('Episode', 'Ep.')} / ${newest}`
    : label;

export function useGoing() {
  const reading = useReading();
  const seen = useWatching();
  return [...reading, ...seen].sort((a, b) => b.updatedAt - a.updatedAt);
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
  return (item: SeriesItem): Going | undefined => {
    const [, source, kind, ...rest] = safeDecode(item.path).split('/');
    const slug = rest.join('/');
    if (!isAnime(item)) {
      const key = `${source}/${slug}`;
      return read[key] && readingOn([key, read[key]]);
    }
    if (source === 'shahiid') {
      const key = `${source}/${kind}/${slug}`;
      return seen[key] && watchingOn([key, seen[key]]);
    }
    if (kind !== 'seasons') {
      const key = `${kind}/${slug}`;
      return seen[key] && watchingOn([key, seen[key]]);
    }
    // Kept under the series; the episode says which season it was.
    const entry = Object.entries(seen).find(([, { path }]) =>
      path.startsWith(`${slug}-الحلقة`),
    );
    return entry && watchingOn(entry);
  };
}

/** The cover of a title in the library, sharp */
export const coverOf = (item: SeriesItem) =>
  // Saved before sharper covers were used
  isAnime(item) ? sharp(item.posterURL) : item.posterURL;
