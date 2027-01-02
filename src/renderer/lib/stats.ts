import { normalize } from './anilist';
import { Going, Kind } from './continue';
import { isNovel } from '../sources/manga';

/** What it needs to know of a title */
type Counted = Omit<Going, 'remove' | 'to' | 'opening'>;

export type KindStats<T = Going> = {
  /** How many were started */
  titles: number;
  /** All of it done, and no more coming */
  completed: number;
  /** Chapters or episodes */
  parts: number;
  /** Those with the most parts done, the most first */
  most: T[];
};
export type Stats<T = Going> = Record<Kind, KindStats<T>> & {
  minutes: number;
};

const MOST = 5;

const kindOf = ({ kind, key }: Counted): Kind => {
  if (kind === 'anime') return 'anime';
  return isNovel(key) ? 'novels' : 'manga';
};

const isDone = ({ completed, label, caughtUp }: Counted) =>
  completed || (label === 'Movie' && caughtUp);

/**
 * What all of it adds up to. The same title from two sites counts once, by the
 * one that is further: what is done on one is marked on the other too.
 */
export function statsOf<T extends Counted>(history: T[]): Stats<T> {
  const titles = new Map<string, { item: T; completed: boolean }>();
  history.forEach((item) => {
    // Arabic titles may have nothing left of them.
    const name = normalize(item.title) || item.key;
    const id = `${kindOf(item)}|${name}`;
    const other = titles.get(id);
    titles.set(id, {
      item: other && other.item.done >= item.done ? other.item : item,
      completed: !!other?.completed || isDone(item),
    });
  });
  const all = [...titles.values()];
  const of = (kind: Kind): KindStats<T> => {
    const mine = all.filter(({ item }) => kindOf(item) === kind);
    return {
      titles: mine.length,
      completed: mine.filter(({ completed }) => completed).length,
      parts: mine.reduce((sum, { item }) => sum + item.done, 0),
      most: mine
        .map(({ item }) => item)
        .filter(({ done }) => done > 0)
        .sort((a, b) => b.done - a.done || b.updatedAt - a.updatedAt)
        .slice(0, MOST),
    };
  };
  return {
    anime: of('anime'),
    manga: of('manga'),
    novels: of('novels'),
    minutes: all.reduce((sum, { item }) => sum + item.minutes, 0),
  };
}

/** "45 minutes", "12 hours" or "3.5 days" */
export function timeText(minutes: number) {
  const say = (n: number, unit: string) =>
    `${n.toLocaleString('en')} ${unit}${n === 1 ? '' : 's'}`;
  if (minutes < 60) return say(Math.round(minutes), 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 48) return say(hours, 'hour');
  const days = minutes / 60 / 24;
  return say(Number(days.toFixed(days < 10 ? 1 : 0)), 'day');
}
