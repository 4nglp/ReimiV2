import { animeSources, findAnime, isAnimeSource } from './anime';
import { mangaSources } from './manga';
import { load } from '../lib/load';

/** A title that was found, on any source */
export type FoundTitle = {
  to: string;
  title: string;
  posterURL: string;
  /** Its author, or type and year */
  note?: string;
};

export const nameOfSource = (source: string) =>
  isAnimeSource(source) ? animeSources[source] : mangaSources[source]?.name;

export const canSearch = (source: string) =>
  isAnimeSource(source) || !!mangaSources[source]?.search;

/** Under the names the search pages use, so nothing is asked for twice */
export async function findOn(
  source: string,
  query: string,
): Promise<FoundTitle[]> {
  if (isAnimeSource(source)) return findAnime(source, query);
  const site = mangaSources[source];
  const found = await load(
    `search:${source}:${query}`,
    async () => (await site.search?.(query)) ?? [],
  );
  return found.map(({ path, title, posterUrl, author }) => ({
    to: `/${source}/manga/${path}`,
    title,
    posterURL: posterUrl,
    note: author,
  }));
}
