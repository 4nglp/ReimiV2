import { askAniList } from './anilist';
import { AniListAnime, findListed } from './anilistAnime';
import { isIncomplete, markIncomplete } from './load';
import { Release, SeriesItem } from './store';
import { safeDecode } from './text';
import { isAnimeSource } from '../sources/anime';

/**
 * When the anime in the library are on in Japan. Which entry of AniList each
 * of them is comes from its page, which `lib/releases.ts` opens anyway, so
 * this asks nobody but AniList: once for all of them.
 */

export type Airing = {
  path: string;
  title: string;
  posterURL: string;
  episode: number;
  at: number;
};
export type Schedule = {
  /** In that week, the first one first */
  week: Airing[];
  /** After it, for those that aren't in it */
  later: Airing[];
  /** Titles without a date */
  undated: string[];
};

type Slot = { mediaId: number; episode: number; airingAt: number };
type Show = { item: SeriesItem; about: NonNullable<Release['about']> };

/** Searching by name counts for each of them, and 30 a minute are allowed. */
const AT_ONCE = 8;
const DAY = 24 * 60 * 60_000;

const isAnimeSeries = ({ path }: SeriesItem) => {
  const [, source, kind] = path.split('/');
  return isAnimeSource(source) && kind !== 'movies';
};

/** Those that go on, and how many weren't looked at yet */
export function showsOf(
  series: SeriesItem[],
  releases: Record<string, Release>,
) {
  const all = series.filter(isAnimeSeries).map((item) => ({
    item,
    release: releases[safeDecode(item.path)] as Release | undefined,
  }));
  return {
    shows: all.flatMap(({ item, release }): Show[] =>
      release?.about && !release.done ? [{ item, about: release.about }] : [],
    ),
    left: all.filter(
      ({ release }) =>
        !release || (!release.done && release.about === undefined),
    ).length,
  };
}

/** The start of a day, that many days from now. Not all have 24 hours. */
export function dayAt(days: number, now = Date.now()) {
  const day = new Date(now);
  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate() + days,
  ).getTime();
}

/** Puts together what AniList said of each show, and when episodes are on */
export function schedule(
  shows: { item: SeriesItem; media: AniListAnime | null }[],
  slots: Slot[],
  from: number,
  to: number,
): Schedule {
  const week: Airing[] = [];
  const later: Airing[] = [];
  const undated: string[] = [];
  const seen = new Set<number>();
  shows.forEach(({ item, media }) => {
    // One title can be in the library from two sites.
    if (media && seen.has(media.id)) return;
    if (media) seen.add(media.id);
    const at = (episode: number, time: number) => ({
      path: item.path,
      title: item.title,
      posterURL: item.posterURL,
      episode,
      at: time,
    });
    const own = slots.filter(({ mediaId }) => mediaId === media?.id);
    if (own.length) {
      week.push(
        ...own.map(({ episode, airingAt }) => at(episode, airingAt * 1000)),
      );
      return;
    }
    const next = media?.next;
    if (!next) undated.push(item.title);
    // Of those that AniList has in parts, only the next one is known.
    else if (next.at >= from && next.at < to) {
      week.push(at(next.episode, next.at));
    } else if (next.at >= to) later.push(at(next.episode, next.at));
  });
  const soonest = (a: Airing, b: Airing) => a.at - b.at;
  return { week: week.sort(soonest), later: later.sort(soonest), undated };
}

export async function getSchedule(
  shows: Show[],
  from: number,
  to: number,
): Promise<Schedule> {
  const found: (AniListAnime | null)[] = [];
  let whole = true;
  for (let i = 0; i < shows.length; i += AT_ONCE) {
    // One after another: a refused one means the next would be too.
    // eslint-disable-next-line no-await-in-loop
    const answer = await findListed(
      shows.slice(i, i + AT_ONCE).map(({ about: { count, ...about } }) => ({
        ...about,
        eps: Array(count).fill(null),
      })),
    );
    found.push(...answer.found);
    whole &&= answer.complete;
  }
  const ids = [...new Set(found.flatMap((media) => media?.id ?? []))];
  if (!ids.length && !whole) throw new Error('AniList did not answer');
  const slots: Slot[] = [];
  // Fifty to a page, and a show has one a week, seldom two.
  for (let i = 0; i < ids.length; i += 25) {
    // eslint-disable-next-line no-await-in-loop
    const data = await askAniList<{ Page: { airingSchedules: Slot[] } }>(
      `query ($ids: [Int], $from: Int, $to: Int) { Page(perPage: 50) { airingSchedules(mediaId_in: $ids, airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) { mediaId episode airingAt } } }`,
      {
        ids: ids.slice(i, i + 25),
        from: Math.floor(from / 1000) - 1,
        to: Math.floor(to / 1000),
      },
    );
    slots.push(...data.Page.airingSchedules);
  }
  const result = schedule(
    shows.map(({ item }, i) => ({ item, media: found[i] })),
    slots,
    from,
    to,
  );
  return whole ? result : markIncomplete(result);
}

export const isPartial = (value: Schedule) => isIncomplete(value);

export const DAYS = 7;
export const weekFrom = (week: number, now = Date.now()) => ({
  from: dayAt(week * DAYS, now),
  to: dayAt((week + 1) * DAYS, now),
});

const long = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('en', { weekday: 'long' });
/** As the computer writes it, 17:30 or 5:30 PM */
const clock = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  numberingSystem: 'latn',
});

/** "Today" and "December 28" */
export function dayNames(time: number, now = Date.now()) {
  // A day of 23 or 25 hours is still one.
  const away = Math.round((dayAt(0, time) - dayAt(0, now)) / DAY);
  const near: Record<number, string> = { 0: 'Today', 1: 'Tomorrow' };
  return {
    name: near[away] ?? weekday.format(time),
    date: long.format(time),
    isToday: away === 0,
  };
}
export const timeOf = (time: number) => clock.format(time);
