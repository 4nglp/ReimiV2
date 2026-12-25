import { Watching, watching } from './store';
import { episodeLabel, safeDecode } from './text';
import * as anizone from '../ext/anizone';
import * as shahiid from '../ext/shahiid';

/** From here on it counts as watched */
const FINISHED = 0.8;
/** Opened again before this, it goes on where it was left */
const NEARLY_OVER = 0.9;
/** Less than this isn't worth coming back to */
const STARTED = 10;

export const isFinished = (time: number, duration: number) =>
  duration > 0 && time / duration >= FINISHED;

export const watchPath = (key: string, path: string) =>
  `/es/${key.startsWith('movies/') ? 'movies/' : ''}${encodeURIComponent(path)}`;

/** "bleach-الحلقة-29", "shahiid:29:bleach" and "anizone:29:ul5zmckr" -> "Episode 29" */
export function episodeOf(path: string) {
  const [, site, number] =
    safeDecode(path).match(/^(shahiid|anizone):([^:]+):/) ?? [];
  if (site) return (site === 'anizone' ? anizone : shahiid).labelOf(number);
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
  if (!item || item.time < STARTED) return 0;
  if (item.duration && item.time / item.duration >= NEARLY_OVER) return 0;
  return item.time;
}

/** `done` once the one at `index` is finished, and with it all before it */
export function finish(paths: string[], done: string[], index: number) {
  const has = new Set(done);
  const missing = paths
    .slice(0, index + 1)
    .filter((path) => path && !has.has(path));
  return missing.length ? [...done, ...missing] : done;
}

export function saveWatching(
  key: string,
  {
    season = [],
    ...item
  }: Omit<Watching, 'watched' | 'hidden' | 'updatedAt'> & {
    /** Paths of all its episodes, in order */
    season?: string[];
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
    const watched = before?.watched ?? [];
    const at = season.indexOf(item.path);
    const paths = at < 0 ? [item.path] : season;
    return {
      ...all,
      [key]: {
        ...known,
        coverURL: item.coverURL || before?.coverURL,
        newest: item.newest || before?.newest,
        // Says nothing where the season isn't known
        ended: item.newest ? item.ended : before?.ended,
        watched: finished ? finish(paths, watched, Math.max(0, at)) : watched,
        updatedAt: Date.now(),
        // Nothing left to continue
        hidden: finished && !item.next,
      },
    };
  });
}
