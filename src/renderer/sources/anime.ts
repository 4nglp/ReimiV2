import * as animerco from '../ext/animerco';
import { Ep, Season } from '../ext/animerco/types';
import { AniListAnime, findMovie, findSeasons } from '../lib/anilistAnime';
import { normalize } from '../lib/anilist';
import { englishGenre, englishStatus, latin } from '../lib/english';
import { load, markIncomplete } from '../lib/load';
import { safeDecode } from '../lib/text';

/** Animerco for the titles, episodes and covers; AniList for the rest */

export type AnimeInfo = Partial<AniListAnime> & {
  title: string;
  posterURL: string;
  bannerURL?: string;
  altTitle?: string;
  description: string;
  genres: string[];
};
export type AnimeSeason = AnimeInfo & {
  path: string;
  /** The page of all its seasons, and what its progress is kept under */
  series: string;
  eps: Ep[];
  /** Its number on MyAnimeList */
  malId?: number | null;
};
export type SeasonSummary = {
  /** "Season 2" */
  label: string;
  path: string;
  posterURL: string;
  status: string;
  /** "Fall 2026" */
  aired: string;
  eps: Ep[];
};
export type AnimeSeries = AnimeInfo & { seasons: SeasonSummary[] };

const MAX_FEATURED = 10;

type Scraped = {
  title: string;
  posterURL: string;
  bannerURL: string;
  description: string;
  genres: string[];
  status?: string;
  type?: string;
};

/** "Black Clover 2nd Season" and "Black Clover Season 2" are one name */
const plainName = (name: string) =>
  normalize(name.replace(/(\d+)(?:st|nd|rd|th) season/i, 'season $1'));

function withAniList(anime: Scraped, media: AniListAnime | null): AnimeInfo {
  const same = (name: string) => plainName(name) === plainName(anime.title);
  return {
    ...media,
    title: anime.title,
    posterURL: anime.posterURL,
    // The site's own are cropped to a thin strip.
    bannerURL: media?.banner || anime.bannerURL,
    altTitle: [media?.english, media?.romaji].find(
      (name) => name && !same(name),
    ),
    description: media?.description || latin(anime.description) || '',
    genres: media?.genres.length
      ? media.genres
      : anime.genres.map(englishGenre).filter((genre) => latin(genre)),
    status: media?.status || latin(englishStatus(anime.status ?? '')),
    type: media?.type || latin(anime.type),
  };
}

const whole = <T extends object>(value: T, complete: boolean) =>
  complete ? value : markIncomplete(value);

const scrapeSeason = (path: string) =>
  load(`scraped:animerco/seasons/${path}`, () => animerco.getSeason(path));

export async function getSeason(path: string): Promise<AnimeSeason> {
  const season = await scrapeSeason(path);
  const { found, complete } = await findSeasons([season.malId]);
  return whole(
    {
      ...withAniList(season, found[0]),
      path,
      series: season.series,
      eps: season.eps,
      malId: season.malId,
    },
    complete,
  );
}

/** The season an episode is in, which its own page doesn't say */
export async function getSeasonOf(series: string, episode: string) {
  const { seasons } = await load(`scraped:animerco/animes/${series}`, () =>
    animerco.getAnimes(series),
  );
  // "bleach-season-2-episode-3" most likely belongs to "bleach-season-2".
  const likely = (path: string) =>
    episode.startsWith(`${safeDecode(path)}-`) ? path.length : 0;
  const paths = seasons
    .map(({ path }) => path)
    .sort((a, b) => likely(b) - likely(a));
  const has = ({ eps }: { eps: Ep[] }) =>
    eps.some(({ path }) => safeDecode(path) === episode);

  if (paths[0] && has(await scrapeSeason(paths[0]))) return getSeason(paths[0]);
  const rest = await Promise.allSettled(paths.slice(1).map(scrapeSeason));
  const at = rest.findIndex(
    (page) => page.status === 'fulfilled' && has(page.value),
  );
  return at === -1 ? null : getSeason(paths[at + 1]);
}

/** The seasons the site pins, then the newest ones it added */
export async function getFeatured(): Promise<AnimeSeason[]> {
  const paths = (await animerco.getFeaturedSeasons()).slice(0, MAX_FEATURED);
  const pages = await Promise.allSettled(paths.map(scrapeSeason));
  const seasons = pages.flatMap((page, i) =>
    page.status === 'fulfilled' ? { ...page.value, path: paths[i] } : [],
  );
  if (paths.length > 0 && seasons.length === 0) {
    throw new Error('No featured season could be opened');
  }
  const { found, complete } = await findSeasons(
    seasons.map(({ malId }) => malId),
  );
  return whole(
    seasons.map((season, i) => ({
      ...withAniList(season, found[i]),
      path: season.path,
      series: season.series,
      eps: season.eps,
      malId: season.malId,
    })),
    complete && seasons.length === paths.length,
  );
}

function seasonLabel(season: Season, series: string) {
  const number = season.title.match(/(?:الموسم|season)\s*(\d+)/i)?.[1];
  if (number) return `Season ${number}`;
  const rest = season.title.replace(series, '').replace(/^[\s:–-]+/, '');
  return rest || season.title;
}

/** Described by its first season, the only kind of entry AniList has */
export async function getSeries(path: string): Promise<AnimeSeries> {
  const series = await animerco.getAnimes(path);
  // With one season its own page is shown instead.
  const pages =
    series.seasons.length > 1
      ? await Promise.allSettled(
          series.seasons.map((season) => scrapeSeason(season.path)),
        )
      : [];
  const details = pages.map((page) =>
    page.status === 'fulfilled' ? page.value : null,
  );
  const { found, complete } = await findSeasons(
    details.map((season) => season?.malId ?? null),
  );
  return whole(
    {
      ...withAniList(series, found[0] ?? null),
      seasons: series.seasons.map((season, i) => ({
        label: seasonLabel(season, series.title),
        path: season.path,
        posterURL: season.posterURL,
        status: found[i]?.status || englishStatus(season.status),
        aired: found[i]?.aired ?? '',
        eps: details[i]?.eps ?? [],
      })),
    },
    complete && !details.includes(null),
  );
}

export async function getMovie(path: string): Promise<AnimeInfo> {
  const movie = await animerco.getMovie(path);
  const { found, complete } = await findMovie(
    [movie.title, movie.altTitle].filter(Boolean),
  );
  return whole(withAniList(movie, found[0]), complete);
}

export type AnimeResult = {
  to: string;
  title: string;
  posterURL: string;
  /** "TV, 2004" */
  note: string;
};

export const findAnime = (query: string): Promise<AnimeResult[]> =>
  load(`search:animerco:${query}`, async () => {
    const wanted = normalize(query);
    // The site lists every film before the series they belong to.
    const rank = ({ title, note }: AnimeResult) => {
      if (normalize(title) === wanted) return 0;
      return note.startsWith('Movie') ? 2 : 1;
    };
    const found = await animerco.getResults(encodeURIComponent(query));
    const results = found.map((anime) => {
      const type = anime.type.trim();
      const kind = type.toLowerCase() === 'movie' ? 'movies' : 'animes';
      return {
        to: `/animerco/${kind}/${anime.path}`,
        title: anime.title,
        posterURL: anime.posterURL,
        note: [type, anime.releaseYear.trim()].filter(Boolean).join(', '),
      };
    });
    return results.sort((a, b) => rank(a) - rank(b));
  });
