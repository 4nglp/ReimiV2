import { useEffect } from 'react';
import { findOnAniList, anilistTitle } from './anilist';
import { findListed } from './anilistAnime';
import { Going, goingNow } from './continue';
import { notify } from './notices';
import { statsOf } from './stats';
import { yearKept } from './store';
import { isNovel } from '../sources/manga';

/*
 * What someone watched and read in a year, shown for a month from
 * the first of January on. How far each title is has only the time it was last opened, so the
 * first time the app opens in the new year it is kept as it is then.
 */

export const YEAR = 2026;
export const YEAR_PATH = '/year';

/** In the time of whoever looks */
const starts = (year: number) => new Date(year, 0, 1).getTime();
const ENDS = new Date(YEAR + 1, 1, 1).getTime();

export const isSeason = (now: number) => now >= starts(YEAR + 1) && now < ENDS;

/** Until it begins; not all at once, as a computer may sleep in between */
export const nextLook = (now: number) =>
  Math.max(0, Math.min(starts(YEAR + 1) - now, 30_000));

/** A title as it was at the end of the year */
export type Kept = Omit<Going, 'remove' | 'to' | 'opening'>;

/** Not what was only opened, or not since the year before */
const ofYear = ({ done, updatedAt }: Kept) =>
  done > 0 && updatedAt >= starts(YEAR);

/**
 * What belongs to the year: as it is now where nothing happened since, and as
 * it was kept otherwise. What was taken out of the history since is in neither.
 */
export function atYearsEnd(
  now: Kept[],
  kept: Kept[] | null,
  removed = new Set<string>(),
): Kept[] {
  const before = now.filter(
    (item) => !kept || item.updatedAt < starts(YEAR + 1),
  );
  const have = new Set(before.map(({ key }) => key));
  return [
    ...before,
    ...(kept ?? []).filter(({ key }) => !have.has(key) && !removed.has(key)),
  ].filter(ofYear);
}

export function yearOf(items: Kept[]) {
  const stats = statsOf(items);
  return {
    ...stats,
    empty: !(stats.anime.parts + stats.manga.parts + stats.novels.parts),
  };
}
export type Year = ReturnType<typeof yearOf>;

/** Each counts by how much of it was watched or read. */
export function genresOf(
  titles: { weight: number; genres: string[] }[],
  most = 5,
) {
  const all = new Map<string, number>();
  titles.forEach(({ weight, genres }) =>
    genres.forEach((name) => all.set(name, (all.get(name) ?? 0) + weight)),
  );
  const list = [...all].sort(([, a], [, b]) => b - a).slice(0, most);
  return list.map(([name, count]) => ({ name, share: count / list[0][1] }));
}

/** Looked up for these at most, as AniList counts each of them */
const ASKED = 8;
/** An episode takes about as long as this many chapters. */
const CHAPTERS = 3;

export async function findGenres(items: Kept[]) {
  const most = (list: Kept[]) =>
    [...list].sort((a, b) => b.done - a.done).slice(0, ASKED);
  const anime = most(items.filter(({ kind }) => kind === 'anime'));
  const read = most(items.filter(({ kind }) => kind === 'manga'));
  const [seen, books] = await Promise.all([
    findListed(anime.map(({ title }) => ({ title, malId: null, eps: [] }))),
    findOnAniList(
      read.map(({ title, key }) =>
        anilistTitle(title, isNovel(key) ? 'Novel' : undefined),
      ),
    ),
  ]);
  return genresOf([
    ...anime.map(({ done }, i) => ({
      weight: done,
      genres: seen.found[i]?.genres ?? [],
    })),
    ...read.map(({ done }, i) => ({
      weight: done / CHAPTERS,
      genres: books.found[i]?.genres ?? [],
    })),
  ]);
}

/** What so much time amounts to */
export function inOtherWords(minutes: number) {
  const days = minutes / 60 / 24;
  if (days >= 2) return `That’s ${Math.round(days)} days, without any sleep.`;
  const films = Math.round(minutes / 110);
  if (films >= 3) return `That’s as long as ${films} films.`;
  return 'Every one of them counts.';
}

function begin() {
  if (yearKept.get()?.year === YEAR) return;
  const items = goingNow()
    .history.filter(ofYear)
    // Not how to go on with it, which is asked for anew
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    .map(({ remove, to, opening, ...item }): Kept => item);
  // The banner in the library appears with it.
  yearKept.set({ year: YEAR, items });
  const { empty, anime, manga, novels } = yearOf(items);
  if (empty) return;
  const [top] = [...anime.most, ...manga.most, ...novels.most];
  notify({
    id: `year-${YEAR}`,
    kind: 'year',
    title: `Your ${YEAR} is here`,
    text: 'What you watched and read this year, and what you couldn’t put down.',
    path: YEAR_PATH,
    coverURL: top.coverURL,
  });
}

/**
 * Mounted once: at midnight, or at the first start after it, keeps the year as
 * it ended and says that it is ready
 */
export function useYear() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const now = Date.now();
      if (isSeason(now)) begin();
      else if (now < ENDS) timer = setTimeout(look, nextLook(now));
    };
    look();
    return () => clearTimeout(timer);
  }, []);
}
