import { searchTermOf } from './profile';
import { ranked } from './store';
import {
  RankedMedia,
  isSameAnime,
  rankAnime,
  withoutSeason,
} from './anilistAnime';
import { load, markIncomplete } from './load';
import type { AnimeResult } from '../sources/anime';

/*
 * No site for anime says what is watched the most, but AniList does. Each of
 * its titles is looked for on the site; where it is there stays known.
 */

export type Ranking = 'trending' | 'popular';

/** A row has so many, and so many titles are looked for at most. */
const WANTED = 12;
const TRIED = 18;
/** Searches at the same time: the sites refuse many at once. */
const TOGETHER = 3;
const DAY = 24 * 60 * 60 * 1000;
const KEEP = { found: 7 * DAY, missing: DAY };

const yearIn = (note: string) =>
  Number(note.match(/\b(?:19|20)\d\d\b/)?.[0]) || undefined;

/** Which of the results of a search is the one, `null` if none is */
export function pickResult(
  media: RankedMedia,
  results: AnimeResult[],
  /** Whether all of its seasons are one title there */
  whole: boolean,
) {
  const exact = results.find(({ title, note }) =>
    isSameAnime(title, yearIn(note), media),
  );
  if (exact || !whole) return exact ?? null;
  const names = withoutSeason(media);
  return (
    results.find(
      ({ title, note }) =>
        !note.startsWith('Movie') &&
        names.some((name) => isSameAnime(title, undefined, name)),
    ) ?? null
  );
}

async function find(
  source: string,
  search: (query: string) => Promise<AnimeResult[]>,
  media: RankedMedia,
) {
  const key = `${source}/${media.id}`;
  const known = ranked.get()[key];
  if (
    known &&
    Date.now() - known.at < (known.result ? KEEP.found : KEEP.missing)
  ) {
    return known.result;
  }
  const { romaji, english } = media.title;
  const terms = [
    ...new Set([romaji, english].flatMap((name) => name ?? [])),
  ].map(searchTermOf);
  let result: AnimeResult | null = null;
  for (const term of new Set(terms)) {
    result = pickResult(media, await search(term), source === 'animerco');
    if (result) break;
  }
  ranked.update((all) => ({
    // Without those nobody has asked for in a while
    ...Object.fromEntries(
      Object.entries(all).filter(([, { at }]) => Date.now() - at < KEEP.found),
    ),
    [key]: { at: Date.now(), result },
  }));
  return result;
}

export async function getRanked(
  source: string,
  ranking: Ranking,
  search: (query: string) => Promise<AnimeResult[]>,
): Promise<AnimeResult[]> {
  const lists = await load('ranked anime', rankAnime);
  const found = new Map<string, AnimeResult>();
  let failures = 0;
  const wanted = lists[ranking].slice(0, TRIED);
  while (wanted.length && found.size < WANTED && failures < TOGETHER) {
    const answers = await Promise.allSettled(
      wanted.splice(0, TOGETHER).map((media) => find(source, search, media)),
    );
    answers.forEach((answer) => {
      if (answer.status === 'rejected') failures += 1;
      else if (answer.value) found.set(answer.value.to, answer.value);
    });
  }
  if (!found.size && failures) throw new Error(`Can't search ${source}`);
  const entries = [...found.values()].slice(0, WANTED);
  return failures ? markIncomplete(entries) : entries;
}
