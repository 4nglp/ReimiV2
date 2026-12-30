import { load } from './load';
import { Marked, markChapters, markEpisodes } from './marks';
import { safeDecode } from './text';
import {
  getSeason,
  getTitle,
  isAnimeSource,
  isSeasonSource,
} from '../sources/anime';
import { mangaSources } from '../sources/manga';

/*
 * Marks all there is of a title without opening it. Its page is loaded for
 * that, under the name it uses itself.
 */

/** Movies are watched, and a series of Animerco has seasons of their own. */
export const canMarkWhole = (path: string) => {
  const [, source, kind] = path.split('/');
  return isAnimeSource(source)
    ? kind === 'seasons'
    : !!mangaSources[source] && kind === 'manga';
};

export default async function markWhole(path: string): Promise<Marked> {
  const [, source, , slug] = path.split('/');
  const name = safeDecode(slug);
  if (!isAnimeSource(source)) {
    const key = `${source}/${name}`;
    const details = await load(`details:${key}`, () =>
      mangaSources[source].details(name),
    );
    const all = details.chapters.map((chapter) => safeDecode(chapter.path));
    return markChapters(key, details, all, true);
  }
  const season = await load(`details:${source}/seasons/${name}`, () =>
    isSeasonSource(source)
      ? getTitle(source, name, 'seasons')
      : getSeason(name),
  );
  const all = season.eps.map((ep) => safeDecode(ep.path));
  return markEpisodes(season.key, season, all, true);
}
