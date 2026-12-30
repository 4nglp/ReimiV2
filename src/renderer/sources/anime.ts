import * as animerco from '../ext/animerco';
import * as anizone from '../ext/anizone';
import { Copy, Ep, Episode, Season } from '../ext/animerco/types';
import * as shahiid from '../ext/shahiid';
import { siteGenre } from './genres';
import {
  AniListAnime,
  findMovie,
  findMovieOf,
  findListed,
  findPopular,
  Listed,
} from '../lib/anilistAnime';
import { normalize } from '../lib/anilist';
import { Artwork, findArtwork, namesFrom } from '../lib/artwork';
import { englishGenre, englishStatus, latin } from '../lib/english';
import { load, markIncomplete } from '../lib/load';
import { Ranking, getRanked } from '../lib/rankedAnime';
import { englishSeason, episodeLabel, safeDecode } from '../lib/text';
import {
  lulustreamVideo,
  mp4uploadVideo,
  okVideo,
  vidmolyVideo,
} from '../lib/videoHosts';

/**
 * The sites for the titles, episodes and covers; AniList for the rest. An
 * episode's path tells which site it is from, so only this file has to know.
 */

export type AnimeSource = 'anizone' | 'animerco' | 'shahiid';
/** By the first part of their pages' addresses */
export const animeSources: Record<AnimeSource, string> = {
  anizone: 'AniZone',
  animerco: 'Animerco',
  shahiid: 'Shahiid',
};
export const isAnimeSource = (source: string): source is AnimeSource =>
  source in animeSources;

/**
 * Where each season is a title of its own, and so is a movie: their pages are
 * `/<source>/seasons/<path>` and `/<source>/movies/<path>`, and `watching` has
 * them under the same names.
 */
export type SeasonSource = Exclude<AnimeSource, 'animerco'>;
export const isSeasonSource = (source: string): source is SeasonSource =>
  isAnimeSource(source) && source !== 'animerco';
export type SeasonKind = 'seasons' | 'movies';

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
  /** What its progress is kept under, in `watching` */
  key: string;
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

/** The site's number, or that of the anime found by its name */
const numberOf = (season: Listed, media: AniListAnime | null) =>
  season.malId ?? media?.malId ?? null;

/** `null` if ani.zip didn't answer; the page can do without */
const artOf = async (malId?: number | null): Promise<Artwork | null> =>
  malId ? findArtwork(malId).catch(() => null) : {};

/** Asked for together when the number is known, which it nearly always is */
async function lookUp(season: Listed) {
  const known = season.malId ? artOf(season.malId) : null;
  const {
    found: [media],
    complete,
  } = await findListed([season]);
  const art = await (known ?? artOf(media?.malId));
  return { media, art, complete };
}

const scrapeSeason = (path: string) =>
  load(`scraped:animerco/seasons/${path}`, () => animerco.getSeason(path));

export async function getSeason(path: string): Promise<AnimeSeason> {
  const season = await scrapeSeason(path);
  const { media, art, complete } = await lookUp(season);
  return whole(
    {
      ...withAniList(
        { ...season, bannerURL: art?.fanart || season.bannerURL },
        media,
      ),
      // AniList has few; ani.zip nearly all.
      names: namesFrom(art ?? {}, media?.names),
      path,
      key: `animes/${season.series}`,
      eps: season.eps,
      malId: numberOf(season, media),
    },
    complete,
  );
}

const scrapeShahiid = (path: string, kind: shahiid.Kind) =>
  load(`scraped:shahiid/${kind}/${path}`, () => shahiid.getAnime(path, kind));

/** The site has no pictures or names of episodes, so those are ani.zip's */
function withEpisodes(eps: Ep[], { episodes = {} }: Artwork) {
  return eps.map((ep) => ({
    ...ep,
    coverURL: episodes[ep.path.split(':')[1]]?.pictureURL || ep.coverURL,
  }));
}

function fromShahiid(
  path: string,
  kind: shahiid.Kind,
  anime: shahiid.ShahiidAnime,
  media: AniListAnime | null,
  art: Artwork = {},
): AnimeSeason {
  // The older pages have a thumbnail, or the cover of the manga or novel. Not
  // ani.zip's: that is the series'.
  const posterURL =
    !anime.malId && media?.cover
      ? `${media.cover}#${anime.posterURL.split('#').pop()}`
      : anime.posterURL;
  return {
    ...withAniList({ ...anime, posterURL, bannerURL: art.fanart ?? '' }, media),
    ...(kind === 'movies' && {
      type: 'Movie',
      aired: media?.aired || String(anime.year ?? ''),
      length: (media?.type !== 'TV' && media?.length) || anime.length,
    }),
    names: namesFrom(art, media?.names),
    path,
    key: `shahiid/${kind}/${path}`,
    eps: withEpisodes(anime.eps, art),
    // Movies are matched less strictly, too much so to tell AniList of them.
    malId: kind === 'movies' ? anime.malId : numberOf(anime, media),
  };
}

async function describe(
  path: string,
  kind: shahiid.Kind,
  anime: shahiid.ShahiidAnime,
) {
  if (kind === 'movies' && !anime.malId && anime.year) {
    const { found, complete } = await findMovieOf(
      [anime.title, anime.english ?? ''].filter(Boolean),
      anime.year,
    );
    const art = await artOf(found[0]?.malId);
    return whole(
      fromShahiid(path, kind, anime, found[0], art ?? {}),
      complete && !!art,
    );
  }
  const { media, art, complete } = await lookUp(anime);
  return whole(
    fromShahiid(path, kind, anime, media, art ?? {}),
    complete && !!art,
  );
}

/** What AniList is asked for: its names are in Japanese, and so is the search */
const listedFrom = ({
  romaji,
  title,
  year,
  eps,
}: Pick<
  anizone.AniZoneAnime,
  'romaji' | 'title' | 'year' | 'eps'
>): Listed => ({
  title: romaji || title,
  also: [title],
  year,
  malId: null,
  eps,
});

function fromAniZone(
  path: string,
  anime: anizone.AniZoneAnime,
  media: AniListAnime | null,
  art: Artwork = {},
): AnimeSeason {
  const movie = anime.kind === 'movies';
  return {
    ...withAniList({ ...anime, bannerURL: art.fanart ?? '' }, media),
    ...(movie && { type: 'Movie' }),
    aired: media?.aired || String(anime.year ?? ''),
    // Its own come first; ani.zip has them for more of the series.
    names: { ...namesFrom(art, media?.names), ...anime.names },
    path,
    key: `anizone/${anime.kind}/${path}`,
    eps: anime.eps,
    malId: media?.malId ?? null,
  };
}

async function describeAniZone(path: string, anime: anizone.AniZoneAnime) {
  const { media, art, complete } = await lookUp(listedFrom(anime));
  if (media || anime.kind !== 'movies' || !anime.year) {
    return whole(fromAniZone(path, anime, media, art ?? {}), complete && !!art);
  }
  // Matched less strictly, which is enough to show but not to tell AniList.
  const film = await findMovieOf([anime.romaji, anime.title], anime.year);
  return whole(
    {
      ...fromAniZone(path, anime, film.found[0]),
      malId: null,
    },
    complete && film.complete,
  );
}

/** All but its episodes, to show while a long list of them loads */
export const getTitleAbout = async (
  source: SeasonSource,
  path: string,
  kind: SeasonKind,
) =>
  source === 'anizone'
    ? describeAniZone(path, await anizone.getAnime(path, false))
    : describe(path, kind, await shahiid.getAnime(path, kind, false));

/** A season or a movie, on a site where each is a title of its own */
export async function getTitle(
  source: SeasonSource,
  path: string,
  kind: SeasonKind,
) {
  // First, as a long list slows down everything asked for with it. What it
  // finds is kept, so it isn't asked for twice.
  await load(`about:${source}/${path}`, () =>
    getTitleAbout(source, path, kind),
  );
  return source === 'anizone'
    ? describeAniZone(
        path,
        await load(`scraped:anizone/${path}`, () => anizone.getAnime(path)),
      )
    : describe(path, kind, await scrapeShahiid(path, kind));
}

const sites = { anizone, shahiid };

/** Which site an episode is from */
export function sourceOf(episode: string): AnimeSource {
  if (anizone.isAniZone(episode)) return 'anizone';
  return shahiid.isShahiid(episode) ? 'shahiid' : 'animerco';
}

const homeOf = (source: SeasonSource, episode: string) =>
  load(`home of:${episode}`, () => sites[source].homeOf(episode));

/** The season an episode is in, which its own page doesn't say */
export async function getSeasonOf(series: string, episode: string) {
  const source = sourceOf(episode);
  if (source !== 'animerco') {
    const { path, kind } = await homeOf(source, episode);
    return getTitle(source, path, kind);
  }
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

/** What AniZone's calls it, how many there are and whether more are coming */
export async function getAboutAt(path: string) {
  const page = await anizone.getAboutOf(path);
  const { eps, ...about } = listedFrom({ ...page, eps: [] });
  return {
    about: { ...about, count: page.count },
    done: englishStatus(page.status ?? '') === 'Completed',
  };
}

/**
 * The episodes of a page and whether more are coming, without asking AniList.
 * A series' are those of its newest season.
 */
export async function getEpisodesAt(
  source: AnimeSource,
  kind: string,
  path: string,
) {
  let of: string | undefined;
  let title: { eps: Ep[]; status?: string };
  /** What it is looked up by on AniList, for the calendar */
  let listed: Listed;
  let count: number | undefined;
  if (source === 'anizone') {
    const newest = await anizone.getNewestOf(path);
    title = newest;
    listed = listedFrom(newest);
    count = newest.count;
  } else if (source === 'shahiid') {
    const season = await scrapeShahiid(path, 'seasons');
    title = season;
    listed = season;
  } else {
    of = path;
    if (kind === 'animes') {
      const { seasons } = await load(`scraped:animerco/animes/${path}`, () =>
        animerco.getAnimes(path),
      );
      const numberIn = (season: string) =>
        Number(season.match(/-season-(\d+)/)?.[1] ?? 1);
      of = seasons
        .map((season) => safeDecode(season.path))
        .sort((a, b) => numberIn(a) - numberIn(b))
        .at(-1);
      if (!of) return null;
    }
    const season = await scrapeSeason(of);
    title = season;
    listed = season;
  }
  return {
    about: {
      title: listed.title,
      also: listed.also,
      year: listed.year,
      malId: listed.malId,
      count: count ?? title.eps.length,
    },
    parts: title.eps,
    of,
    done: englishStatus(title.status ?? '') === 'Completed',
  };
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
  const { found, complete } = await findListed(seasons);
  return whole(
    seasons.map((season, i) => ({
      ...withAniList(season, found[i]),
      path: season.path,
      key: `animes/${season.series}`,
      eps: season.eps,
      malId: numberOf(season, found[i]),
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
  const { found, complete } = await findListed(details);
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
  const fanart = found[0]?.banner ? '' : (await artOf(found[0]?.malId))?.fanart;
  return whole(
    withAniList({ ...movie, bannerURL: fanart || movie.bannerURL }, found[0]),
    complete,
  );
}

export type LatestEpisode = Pick<Ep, 'title' | 'path' | 'coverURL'> & {
  caption: string;
};

/** Animerco's own number; Shahiid's long pages are divided into as many. */
export const EPISODES_PER_PAGE = 20;

/** The first season goes without saying */
const captionOf = ({ season, episode }: Episode) =>
  [englishSeason(season).replace(/^Season 1$/, ''), episodeLabel(episode)]
    .filter(Boolean)
    .join(', ');

/** The newest episodes, in pages; an empty one is past the end */
export async function getLatest(
  source: AnimeSource,
  page: number,
): Promise<LatestEpisode[]> {
  if (source === 'animerco') {
    const episodes = await animerco.getLatestEpisodes(page);
    return episodes.map((episode) => ({
      ...episode,
      caption: captionOf(episode),
    }));
  }
  if (source === 'anizone') {
    const episodes = await anizone.getLatestEpisodes(page);
    return episodes.map(({ title, path, coverURL, label }) => ({
      title,
      path,
      coverURL,
      caption: label,
    }));
  }
  const from = (page - 1) * EPISODES_PER_PAGE;
  const to = from + EPISODES_PER_PAGE;
  const size = shahiid.LATEST_ON_PAGE;
  const first = Math.floor(from / size);
  const last = Math.floor((to - 1) / size);
  const parts = await Promise.all(
    (first === last ? [first] : [first, last]).map((n) =>
      load(`scraped:shahiid/latest/${n + 1}`, () =>
        shahiid.getLatestEpisodes(n + 1),
      ),
    ),
  );
  return parts
    .flat()
    .slice(from - first * size, to - first * size)
    .flatMap((episode) =>
      episode ? { ...episode, caption: episode.label } : [],
    );
}

/** The newest episodes of about two weeks, which is all that is being shown */
const LATEST_PARTS = [1, 2, 3, 4];

/**
 * AniZone doesn't say what is popular, but AniList does: of what came out there
 * lately, that which is watched most at the moment.
 */
export async function getAniZoneFeatured(): Promise<AnimeSeason[]> {
  const parts = await Promise.all(
    LATEST_PARTS.map((page) =>
      anizone.getLatestEpisodes(page).catch((error) => {
        console.error(error);
        return [];
      }),
    ),
  );
  const newest = new Map<string, anizone.AniZoneEpisode>();
  parts.flat().forEach((episode) => {
    if (!newest.has(episode.anime)) newest.set(episode.anime, episode);
  });
  const list = [...newest.values()].map((episode) => ({
    ...listedFrom({ ...episode, eps: [] }),
    episode,
  }));
  const popular = await findPopular(list).catch((error) => {
    console.error(error);
    return null;
  });
  // Without AniList, what the site itself added last
  if (!popular?.length) {
    const entries = await anizone.getNewest();
    return markIncomplete(
      entries.slice(0, MAX_FEATURED).map((entry) => ({
        title: entry.title,
        posterURL: entry.posterURL,
        description: '',
        genres: [],
        type: entry.type,
        aired: String(entry.year ?? ''),
        path: entry.path,
        key: `anizone/${entry.kind}/${entry.path}`,
        eps: [],
      })),
    );
  }
  return popular.slice(0, MAX_FEATURED).map(({ season, media }) => ({
    ...media,
    title: season.episode.title,
    // Its page has the site's own.
    posterURL: media.cover ?? '',
    bannerURL: media.banner,
    path: season.episode.anime,
    key: `anizone/seasons/${season.episode.anime}`,
    eps: [
      {
        title: season.episode.label,
        path: season.episode.path,
        coverURL: season.episode.coverURL,
      },
    ],
  }));
}

/** What Shahiid puts forward */
export async function getShahiidFeatured(): Promise<AnimeSeason[]> {
  const entries = (await shahiid.getFeatured())
    .filter(({ kind }) => kind === 'seasons')
    .slice(0, MAX_FEATURED);
  const [newest, ...pages] = await Promise.allSettled([
    getLatest('shahiid', 1),
    ...entries.map(({ path, kind }) => shahiid.getAnime(path, kind, false)),
  ]);
  // Only the newest episode is shown. One Piece has 61 pages of them, so its
  // newest is looked for among the latest.
  const newestOf = (title: string) =>
    newest.status === 'fulfilled'
      ? newest.value.filter((ep) => ep.title === title).slice(0, 1)
      : [];
  const list = pages.flatMap((page, i) =>
    page.status === 'fulfilled'
      ? {
          ...entries[i],
          anime: {
            ...page.value,
            eps: page.value.eps.length
              ? page.value.eps
              : newestOf(page.value.title).map((ep) => ({
                  ...ep,
                  title: ep.caption,
                })),
          },
        }
      : [],
  );
  const { found, complete } = await findListed(list.map(({ anime }) => anime));
  return whole(
    list.map(({ path, kind, anime }, i) =>
      fromShahiid(path, kind, anime, found[i]),
    ),
    complete && list.length === entries.length,
  );
}

export type AnimeResult = {
  to: string;
  title: string;
  posterURL: string;
  /** "TV, 2004" */
  note: string;
};

const resultOfAniZone = ({
  kind,
  path,
  title,
  posterURL,
  type,
  year,
}: anizone.AniZoneEntry): AnimeResult => ({
  to: `/anizone/${kind}/${encodeURIComponent(path)}`,
  title,
  posterURL,
  note: [type, year].filter(Boolean).join(', '),
});

const resultOfShahiid = ({
  kind,
  path,
  title,
  posterURL,
  dubbed,
}: Awaited<ReturnType<typeof shahiid.getGenre>>[number]): AnimeResult => ({
  to: `/shahiid/${kind}/${encodeURIComponent(path)}`,
  title,
  posterURL,
  note: [kind === 'movies' ? 'Movie' : 'Series', dubbed && 'Arabic dub']
    .filter(Boolean)
    .join(', '),
});

/** On Shahiid some lists have series, which only lead to their seasons. */
export async function getSeasonsOf(series: string) {
  const { title, seasons } = await shahiid.getSeasonsOf(series);
  return { title, seasons: seasons.map(resultOfShahiid) };
}

/** What a series is about is said by the first of its seasons. */
export async function aboutSeries(series: string) {
  const [first] = (await shahiid.getSeasonsOf(series)).seasons;
  if (!first) throw new Error(`Shahiid has no seasons of ${series}`);
  return getTitleAbout('shahiid', first.path, first.kind);
}

/** The titles of a genre, by our name for it */
export async function getGenre(
  source: AnimeSource,
  name: string,
  page: number,
): Promise<AnimeResult[]> {
  const [genre] = siteGenre(source, name);
  if (source === 'anizone') {
    return (await anizone.getGenre(genre, page)).map(resultOfAniZone);
  }
  if (source === 'shahiid') {
    return (await shahiid.getGenre(genre, page)).map(resultOfShahiid);
  }
  return (await animerco.getGenre(genre, page)).map((anime) => ({
    to: `/animerco/${anime.kind}/${anime.path}`,
    title: anime.title,
    posterURL: anime.posterURL,
    note: [anime.type, anime.year].filter(Boolean).join(', '),
  }));
}

export const findAnime = (
  source: AnimeSource,
  query: string,
): Promise<AnimeResult[]> =>
  load(`search:${source}:${query}`, async () => {
    const wanted = normalize(query);
    // The site lists every film before the series they belong to.
    const rank = ({ title, note }: AnimeResult) => {
      if (normalize(title) === wanted) return 0;
      return note.startsWith('Movie') ? 2 : 1;
    };
    if (source === 'anizone') {
      const entries = await anizone.getResults(query);
      return entries.map(resultOfAniZone).sort((a, b) => rank(a) - rank(b));
    }
    if (source === 'shahiid') {
      const entries = await shahiid.getResults(query);
      return entries.map(resultOfShahiid).sort((a, b) => rank(a) - rank(b));
    }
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

export const getRanking = (source: AnimeSource, ranking: Ranking) =>
  getRanked(source, ranking, (query) => findAnime(source, query));

/** A picture of an episode of Shahiid, which has none: ani.zip's, or a frame */
export async function findStill(episode: string) {
  const malId = await shahiid.malIdOf(episode);
  const { episodes = {} } = malId
    ? await findArtwork(malId).catch((): Artwork => ({}))
    : {};
  return (
    episodes[episode.split(':')[1]]?.pictureURL || shahiid.frameOf(episode)
  );
}

/* For the player */

type Kind = 'episodes' | 'movies';

/** What the progress of an episode's series is kept under */
export function keyOf(episode: string, series: string) {
  const source = sourceOf(episode);
  return source === 'animerco' ? `animes/${series}` : `${source}/${series}`;
}

/** The page of what `watching` keeps under a key */
export const pageOf = (key: string) =>
  isSeasonSource(key.split('/')[0]) ? `/${key}` : `/animerco/${key}`;

export function getCopies(episode: string, kind: Kind) {
  const source = sourceOf(episode);
  return source === 'animerco'
    ? animerco.getCopies(episode, kind)
    : sites[source].getCopies(episode);
}

/** Whether new copies are uploaded once the old ones are found to be gone */
export const renews = async (episode: string) =>
  shahiid.isShahiid(episode) && shahiid.renews(episode);

export async function getControls(episode: string) {
  const source = sourceOf(episode);
  if (source === 'animerco') return animerco.getEpisodeControls(episode);
  const { path, kind } = await homeOf(source, episode);
  const controls = shahiid.controlsFrom(
    await getTitle(source, path, kind),
    episode,
  );
  return { ...controls, backToDetails: `${kind}/${path}` };
}

/**
 * What an episode's season or movie is about, from the episode alone. Its list
 * of episodes may not be whole.
 */
export async function aboutEpisode(episode: string): Promise<AnimeSeason> {
  const source = sourceOf(episode);
  if (source !== 'animerco') {
    const { path, kind } = await homeOf(source, episode);
    return load(`about:${source}/${path}`, () =>
      getTitleAbout(source, path, kind),
    );
  }
  const { backToDetails } = await animerco.getEpisodeControls(episode);
  const series = safeDecode(backToDetails);
  const season =
    series &&
    // The same as in the player, which may be next
    (await load(`season of:${series}/${episode}`, () =>
      getSeasonOf(series, episode),
    ));
  if (!season) throw new Error('Animerco does not say which season it is');
  return season;
}

const videos: Record<string, (embedURL: string) => Promise<string>> = {
  mp4upload: mp4uploadVideo,
  ok: okVideo,
  lulustream: lulustreamVideo,
  // Its own server, whose address is the stream's
  anizone: async (address) => address,
  vidmoly: vidmolyVideo,
};

/** Fails when the copy was removed, which is common for older ones */
export const getVideo = (copy: Copy) =>
  copy.direct ? videos[copy.host](copy.page) : animerco.getVideo(copy);

/** Where it can be watched on the site itself */
export function siteOf(episode: string, kind: Kind) {
  const source = sourceOf(episode);
  return {
    name: animeSources[source],
    url:
      source === 'animerco'
        ? animerco.pageURL(episode, kind)
        : sites[source].pageURL(episode),
  };
}
