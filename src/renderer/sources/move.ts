import {
  AnimeInfo,
  AnimeSeason,
  AnimeSeries,
  getMovie,
  getSeason,
  getSeasonOf,
  getSeries,
  getTitle,
  isAnimeSource,
  isSeasonSource,
  pageOf,
} from './anime';
import { FoundTitle, findOn } from './find';
import { isNovel, mangaSources } from './manga';
import { sourceGroups } from './shown';
import { anilistPage } from '../lib/anilist';
import findManga from '../lib/findManga';
import { load, peek } from '../lib/load';
import {
  Old,
  Side,
  chapterParts,
  episodeParts,
  isAnimeKey,
  isMovieKey,
} from '../lib/move';
import { seasonPage } from '../lib/posters';
import { searchTermOf } from '../lib/profile';
import { closest } from '../lib/sameTitle';
import { watching } from '../lib/store';
import { safeDecode } from '../lib/text';

/* Looks for a title on the other sources, and loads both for `lib/move`. */

const MOST = 6;

const kindOf = (source: string) => {
  if (isAnimeSource(source)) return 'Anime';
  return isNovel(source) ? 'Novels' : 'Manga';
};

/** Those of the same kind, also ones that are off in the sidebar */
export const othersThan = (source: string) =>
  sourceGroups
    .find(({ kind }) => kind === kindOf(source))!
    .sources.filter(({ id }) => id !== source);

/** The names it is known by already, without asking for them */
export function namesOf(path: string, title: string) {
  const [, source, kind, slug = ''] = path.split('/');
  const key = isAnimeSource(source)
    ? `details:${source}/${kind}/${safeDecode(slug)}`
    : `details:${source}/${safeDecode(slug)}`;
  const known = peek<{ altTitle?: string }>(key)?.altTitle;
  return [title, known].filter((name): name is string => !!name);
}

/** What may be the same title there, the likeliest first */
export async function lookOn(
  source: string,
  names: string[],
): Promise<FoundTitle[]> {
  const [title] = names;
  if (!isAnimeSource(source)) {
    const { search } = mangaSources[source];
    if (!search) return [];
    const found = await findManga(search, names);
    return found.slice(0, MOST).map((entry) => ({
      to: `/${source}/manga/${entry.path}`,
      title: entry.title,
      posterURL: entry.posterUrl,
      note: entry.author,
    }));
  }
  // "Spy x Family (2023)" is only called so on one of them.
  const plain = title.replace(/\s*\(\d{4}\)$/, '');
  const found = await findOn(source, searchTermOf(plain));
  return closest(found, plain).slice(0, MOST);
}

export const searchOn = async (source: string, query: string) =>
  (await findOn(source, query)).slice(0, MOST);

const loadSeason = (path: string) =>
  load(`details:animerco/seasons/${path}`, () => getSeason(path));

/** Its page here, whichever of them it is */
function keyOfPage(path: string) {
  const [, source, kind, slug] = path.split('/');
  const name = safeDecode(slug);
  if (!isAnimeSource(source)) return `${source}/${name}`;
  if (isSeasonSource(source)) return `${source}/${kind}/${name}`;
  return kind === 'seasons' ? null : `${kind}/${name}`;
}

/** What is known of the old one. Its site may be gone for good. */
export async function getOld(path: string): Promise<Old> {
  const page = safeDecode(path);
  const [, source, , slug] = page.split('/');
  let key = keyOfPage(page);
  if (!key) {
    // The page of a season, whose series the progress is kept under
    key =
      Object.entries(watching.get()).find(
        ([name, saved]) =>
          name.startsWith('animes/') && seasonPage(saved.path) === page,
      )?.[0] ??
      (await loadSeason(slug).then(
        (season) => season.key,
        // Without its site nothing is known but its page, which is enough.
        () => `animes/${slug}`,
      ));
  }
  const saved = isAnimeKey(key) ? watching.get()[key] : undefined;
  const paths = [
    ...new Set([
      page,
      isAnimeKey(key) ? pageOf(key) : page,
      ...(saved && key.startsWith('animes/') ? [seasonPage(saved.path)] : []),
    ]),
  ];
  const partsOf = async () => {
    if (!isAnimeKey(key)) {
      const { chapters } = await load(`details:${key}`, () =>
        mangaSources[source].details(slug),
      );
      return chapterParts(chapters);
    }
    if (isMovieKey(key) || !saved) return null;
    const series = key.split('/').pop()!;
    const season = await load(`season of:${saved.path}`, () =>
      getSeasonOf(series, saved.path),
    );
    return season && episodeParts(season.eps, key);
  };
  const parts = await partsOf().catch((error) => {
    console.error(error);
    return null;
  });
  return { paths, key, parts: parts?.length ? parts : null };
}

const animeSide = (
  path: string,
  key: string,
  anime: AnimeInfo & Partial<AnimeSeason>,
): Side => ({
  path,
  key,
  title: anime.title,
  posterURL: anime.posterURL,
  anilistURL: anilistPage('anime', anime.id),
  parts: episodeParts(
    anime.eps ?? [
      // Animerco's movies have no list; the movie is its own episode.
      {
        ...({} as AnimeSeason['eps'][number]),
        path: key.split('/').pop()!,
        title: 'Movie',
        coverURL: anime.bannerURL ?? '',
      },
    ],
    key,
  ),
});

/** On Animerco one of its seasons has to be chosen, when there are several. */
export type Choice = { seasons: AnimeSeries['seasons'] };

/** The one the name says, or the first */
export function seasonFor(seasons: Choice['seasons'], title: string) {
  const number =
    title.match(/\bseason\s*(\d+)/i)?.[1] ??
    title.match(/\b(\d+)(?:st|nd|rd|th) season/i)?.[1] ??
    '1';
  return (
    seasons.find(({ label }) => label === `Season ${number}`) ?? seasons[0]
  );
}

/** The title there, with everything one could go on with */
export async function getSide(
  to: string,
  from: string,
  season?: string,
): Promise<Side & Partial<Choice> & { season?: string }> {
  const [, source, kind, slug] = to.split('/');
  const name = safeDecode(slug);
  if (!isAnimeSource(source)) {
    const details = await load(`details:${source}/${name}`, () =>
      mangaSources[source].details(name),
    );
    return {
      path: `/${source}/manga/${name}`,
      key: `${source}/${name}`,
      title: details.title,
      posterURL: details.posterURL,
      type: details.type,
      anilistURL: details.anilistURL,
      parts: chapterParts(details.chapters),
    };
  }
  if (isSeasonSource(source)) {
    const of = kind === 'movies' ? 'movies' : 'seasons';
    const title = await load(`details:${source}/${of}/${name}`, () =>
      getTitle(source, name, of),
    );
    return animeSide(pageOf(title.key), title.key, title);
  }
  if (kind === 'movies') {
    const movie = await load(`details:animerco/movies/${name}`, () =>
      getMovie(name),
    );
    return animeSide(`/animerco/movies/${name}`, `movies/${name}`, movie);
  }
  const series = await load(`details:animerco/animes/${name}`, () =>
    getSeries(name),
  );
  const chosen =
    series.seasons.find(({ path }) => path === season) ??
    seasonFor(series.seasons, from);
  if (!chosen) throw new Error(`Animerco has no seasons of ${name}`);
  const page = await loadSeason(safeDecode(chosen.path));
  return {
    ...animeSide(`/animerco/animes/${name}`, page.key, page),
    title: series.title,
    posterURL: series.posterURL,
    ...(series.seasons.length > 1 && {
      seasons: series.seasons,
      season: chosen.path,
    }),
  };
}
