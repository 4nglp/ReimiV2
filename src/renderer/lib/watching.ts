import { Watching, watching } from './store';
import { episodeLabel, safeDecode } from './text';

/** The credits count as watched */
const FINISHED = 0.9;
/** Less than this isn't worth coming back to */
const STARTED = 10;

export const isFinished = (time: number, duration: number) =>
  duration > 0 && time / duration >= FINISHED;

export const watchPath = (key: string, path: string) =>
  `/es/${key.startsWith('movies/') ? 'movies/' : ''}${encodeURIComponent(path)}`;

/** "bleach-الحلقة-29" -> "Episode 29" */
export function episodeOf(path: string) {
  const words = safeDecode(path).match(/الحلقة-.*$/)?.[0];
  return words ? episodeLabel(words.replace(/-/g, ' ')) : 'Episode';
}

/** 754 -> "12:34" */
export function playTime(seconds: number) {
  const whole = Math.floor(seconds);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(whole % 60)}`;
}

/** What to play for someone coming back: the same episode, or the one after */
export const upNext = ({ path, next, time, duration }: Watching) =>
  next && isFinished(time, duration)
    ? { path: next, time: 0, duration: 0 }
    : { path, time, duration };

/** Where an episode or movie was left, in seconds */
export function resumeTime(path: string) {
  const item = Object.values(watching.get()).find((it) => it.path === path);
  if (!item || item.time < STARTED || isFinished(item.time, item.duration)) {
    return 0;
  }
  return item.time;
}

export function saveWatching(
  key: string,
  {
    earlier = [],
    ...item
  }: Omit<Watching, 'watched' | 'hidden' | 'updatedAt'> & {
    /** Paths of the ones before it, which count as watched with it */
    earlier?: string[];
  },
) {
  watching.update((all) => {
    const before = all[key];
    // Players that aren't ours don't say how far they got.
    const known =
      item.duration || before?.path !== item.path
        ? item
        : { ...item, time: before.time, duration: before.duration };
    const finished = isFinished(known.time, known.duration);
    const watched = new Set(before?.watched);
    if (finished) [...earlier, item.path].forEach((path) => watched.add(path));
    return {
      ...all,
      [key]: {
        ...known,
        coverURL: item.coverURL || before?.coverURL,
        newest: item.newest || before?.newest,
        watched: [...watched],
        updatedAt: Date.now(),
        // Nothing left to continue
        hidden: finished && !item.next,
      },
    };
  });
}
