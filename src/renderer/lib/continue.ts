import { sharp } from './pictures';
import {
  Progress,
  SeriesItem,
  Watching,
  hideProgress,
  hideWatching,
  inProgress,
  progress,
  watching,
} from './store';
import { chapterLabel, safeDecode, splitChapterTitle } from './text';
import { episodeOf, playTime, upNext, watchPath } from './watching';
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
  /** "4 / 20"; empty when it hasn't been started */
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
export const readNext = ({
  chapterPath,
  chapterTitle,
  page,
  total,
  next,
}: Progress) =>
  // Without a total it was unmarked, not finished.
  next && total > 0 && page >= total
    ? { chapterPath: next.path, chapterTitle: next.title, page: 0, total: 0 }
    : { chapterPath, chapterTitle, page, total };

function readingOn([key, item]: [string, Progress]): Going {
  const slash = key.indexOf('/');
  const source = key.slice(0, slash);
  const manga = encodeURIComponent(key.slice(slash + 1));
  const { chapterPath, chapterTitle, page, total } = readNext(item);
  const caughtUp = total > 0 && page >= total;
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
    position: total && !caughtUp ? `${page} / ${total}` : '',
    caughtUp,
    share: total ? page / total : 0,
    pages: total,
    updatedAt: item.updatedAt,
    hide: () => hideProgress(key),
  };
}

function watchingOn([key, item]: [string, Watching]): Going {
  const { path, time, duration } = upNext(item);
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
    about: `/animerco/${key}`,
    title: item.title,
    coverURL: item.coverURL || picture,
    wide: !item.coverURL,
    label: key.startsWith('movies/') ? 'Movie' : episodeOf(path),
    newest: item.newest,
    position: duration ? `${playTime(time)} / ${playTime(duration)}` : '',
    // Then it isn't on the lists at all.
    caughtUp: false,
    share: duration ? time / duration : 0,
    pages: 0,
    updatedAt: item.updatedAt,
    hide: () => hideWatching(key),
  };
}

/** Most recent first */
export const useReading = () => inProgress(progress.use()).map(readingOn);

export const useWatching = () => inProgress(watching.use()).map(watchingOn);

/** "Chapter 12 / 40" */
export const withNewest = ({ label, newest }: Going) =>
  newest && /\d$/.test(label) ? `${label} / ${newest}` : label;

export function useGoing() {
  const reading = useReading();
  const seen = useWatching();
  return [...reading, ...seen].sort((a, b) => b.updatedAt - a.updatedAt);
}

export const isAnime = ({ path }: SeriesItem) => path.startsWith('/animerco/');

/** How far each title in the library is, and when it was last opened */
export function usePlaces() {
  const read = progress.use();
  const seen = watching.use();
  return (item: SeriesItem) => {
    const [, source, kind, ...rest] = safeDecode(item.path).split('/');
    const slug = rest.join('/');
    if (!isAnime(item)) {
      const place = read[`${source}/${slug}`];
      return (
        place && {
          label: chapterLabel(readNext(place).chapterTitle),
          at: place.updatedAt,
        }
      );
    }
    const place =
      kind === 'seasons'
        ? // Kept under the series; the episode says which season it was.
          Object.values(seen).find(({ path }) =>
            path.startsWith(`${slug}-الحلقة`),
          )
        : seen[`${kind}/${slug}`];
    return (
      place && {
        label: kind === 'movies' ? 'Opened' : episodeOf(upNext(place).path),
        at: place.updatedAt,
      }
    );
  };
}
