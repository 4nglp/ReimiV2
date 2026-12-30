import createSignal from './signal';
import { Watching, prefs, watching } from './store';

/*
 * What gives the story away: names and pictures of chapters and episodes one
 * hasn't come to yet. With `prefs.hideSpoilers` they are blurred, and a click
 * shows a single one.
 */

/**
 * Those after the furthest one that is done or was opened, of `keys` (oldest
 * first). Before anything was, the first one may be seen.
 */
export function ahead(
  keys: string[],
  done: Iterable<string>,
  opened?: string,
): Set<string> {
  const reached = new Set(done);
  if (opened) reached.add(opened);
  const nothing = reached.size === 0;
  const last = nothing
    ? 0
    : keys.reduce((at, key, i) => (reached.has(key) ? i : at), -1);
  return new Set(keys.slice(last + 1));
}

const nameKey = (title: string) =>
  title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Whether an episode is one still to come, of an anime that was started */
export function isStillToCome(
  path: string,
  title: string,
  all: Record<string, Watching>,
) {
  const started = Object.values(all).filter(
    (item) => nameKey(item.title) === nameKey(title),
  );
  return (
    started.length > 0 &&
    !started.some((item) => item.path === path || item.watched.includes(path))
  );
}

/** Those that were shown with a click; hidden again after a restart */
const shown = createSignal<ReadonlySet<string>>(new Set());

export const reveal = (id: string) => shown.set(new Set([...shown.get(), id]));

/** What an episode or chapter is known by here, wherever it is listed */
export const spoilerId = (series: string, path: string) => `${series} ${path}`;

/** Says whether something still to come is to be hidden, by its id */
export function useHidden() {
  const { hideSpoilers } = prefs.use();
  const seen = shown.use();
  return (id: string, toCome: boolean) =>
    hideSpoilers && toCome && !seen.has(id);
}

/** For lists of the newest episodes of everything */
export function useHiddenEpisode() {
  const all = watching.use();
  const isHidden = useHidden();
  return (path: string, title: string) =>
    isHidden(spoilerId('', path), isStillToCome(path, title, all));
}
