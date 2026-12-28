import {
  askAniList,
  normalize,
  plainText,
  similarity,
  statuses,
} from './anilist';
import { animeMatches } from './store';

/** What AniList says about one season or movie */
export type AniListAnime = {
  /** Of its first part, where there are several */
  id: number;
  romaji: string;
  english?: string;
  cover?: string;
  banner?: string;
  description: string;
  genres: string[];
  status: string;
  /** TV, ONA, Movie... */
  type: string;
  /** Viewers' average, e.g. "8.4 / 10" */
  score: string;
  studio: string;
  /** "Fall 2026" */
  aired: string;
  /** How many there will be, not how many are out */
  episodes: string;
  /** "24 min" */
  length: string;
  next?: { episode: number; at: number };
  /** Episode names by number; only the shows sold abroad have them */
  names: Record<string, string>;
  /** Its number on MyAnimeList; not in what was saved before December 2026 */
  malId?: number | null;
  /** How many entries AniList has under that number */
  parts?: number;
};

type Media = {
  id: number;
  idMal: number | null;
  title: { romaji: string; english?: string; native?: string };
  synonyms: string[];
  coverImage: { extraLarge?: string };
  bannerImage?: string;
  description?: string | null;
  genres: string[];
  status: string;
  format?: string;
  episodes?: number;
  duration?: number;
  averageScore?: number;
  season?: string;
  seasonYear?: number;
  startDate: { year?: number };
  studios: { nodes: { name: string }[] };
  nextAiringEpisode?: { episode: number; airingAt: number };
  streamingEpisodes: { title: string | null }[];
};

const DAY = 24 * 60 * 60 * 1000;
const KEEP_MATCH = 7 * DAY;
const KEEP_MISS = DAY;
const SIMILAR_ENOUGH = 0.78;

const FIELDS = `
  id idMal title { romaji english native } synonyms coverImage { extraLarge } bannerImage
  description(asHtml: false) genres status format episodes duration
  averageScore season seasonYear startDate { year }
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode airingAt } streamingEpisodes { title }`;

const types: Record<string, string> = {
  TV: 'TV',
  TV_SHORT: 'TV short',
  MOVIE: 'Movie',
  SPECIAL: 'Special',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Music',
};

const capital = (word: string) => word[0] + word.slice(1).toLowerCase();

function lengthOf(minutes?: number) {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes} min`;
  return [
    `${Math.floor(minutes / 60)} h`,
    minutes % 60 && `${minutes % 60} min`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** From "Episode 1 - The End of the Beginning" */
function namesOf({ streamingEpisodes, episodes }: Media) {
  const names = streamingEpisodes.flatMap(({ title }) => {
    const parts = title?.match(/^Episode (\d+)\s+-\s+(.+)$/);
    return parts ? [[parts[1], parts[2]] as const] : [];
  });
  // Some later seasons are numbered on from the one before.
  const fits = names.every(([number]) => !episodes || +number <= episodes);
  return fits ? Object.fromEntries(names) : {};
}

function toAnime(media: Media): AniListAnime {
  const { nextAiringEpisode: next, seasonYear, season } = media;
  return {
    id: media.id,
    romaji: media.title.romaji,
    english: media.title.english || undefined,
    cover: media.coverImage.extraLarge || undefined,
    banner: media.bannerImage || undefined,
    description: plainText(media.description),
    genres: media.genres,
    status: statuses[media.status] ?? '',
    type: types[media.format ?? ''] ?? '',
    score: media.averageScore
      ? `${(media.averageScore / 10).toFixed(1)} / 10`
      : '',
    studio: media.studios.nodes.map(({ name }) => name).join(', '),
    aired:
      season && seasonYear
        ? `${capital(season)} ${seasonYear}`
        : String(media.startDate.year ?? ''),
    episodes: media.episodes ? String(media.episodes) : '',
    length: lengthOf(media.duration),
    names: namesOf(media),
    malId: media.idMal,
    parts: 1,
    next: next && { episode: next.episode, at: next.airingAt * 1000 },
  };
}

/**
 * AniList splits some seasons that MyAnimeList and the sites have as one, such
 * as Steel Ball Run in its stages. Oldest first.
 */
function together(parts: Media[]): AniListAnime | null {
  if (parts.length === 0) return null;
  const first = toAnime(parts[0]);
  if (parts.length === 1) return first;
  const last = parts[parts.length - 1];
  const total = (some: Media[]) =>
    some.reduce((sum, { episodes }) => sum + (episodes ?? NaN), 0);
  const airing = parts.findIndex((part) => part.nextAiringEpisode);
  const next = parts[airing]?.nextAiringEpisode;
  const before = total(parts.slice(0, Math.max(airing, 0)));
  const plain = (name: string) =>
    name.replace(/[\s:–-]+(?:1st stage|part 1)$/i, '');
  return {
    ...first,
    romaji: plain(first.romaji),
    english: first.english && plain(first.english),
    status: statuses[last.status] ?? '',
    episodes: total(parts) ? String(total(parts)) : '',
    parts: parts.length,
    next:
      next && !Number.isNaN(before)
        ? { episode: before + next.episode, at: next.airingAt * 1000 }
        : undefined,
  };
}

/** What was found before, unless it is old or its next episode has aired */
function saved(key: string) {
  const hit = animeMatches.get()[key];
  if (!hit) return undefined;
  const { at, media } = hit;
  const now = Date.now();
  if (now - at > (media ? KEEP_MATCH : KEEP_MISS)) return undefined;
  if (media?.next && media.next.at < now) return undefined;
  // Saved before its number was kept
  if (media && !media.id) return undefined;
  return media;
}

function keep(found: Map<string, AniListAnime | null>) {
  const now = Date.now();
  animeMatches.update((all) => ({
    ...Object.fromEntries(
      Object.entries(all).filter(([, { at }]) => now - at < KEEP_MATCH),
    ),
    ...Object.fromEntries(
      [...found].map(([key, media]) => [key, { at: now, media }]),
    ),
  }));
}

type Answer = { found: (AniListAnime | null)[]; complete: boolean };

/**
 * Seasons by their MyAnimeList number, which is exact and takes one request
 * however many there are. Like the manga lookups it never rejects.
 */
export async function findSeasons(ids: (number | null)[]): Promise<Answer> {
  const keyOf = (id: number | null) => `mal:${id}`;
  const unknown = [...new Set(ids)].filter(
    (id) => id !== null && saved(keyOf(id)) === undefined,
  );
  const found = new Map<string, AniListAnime | null>();
  let complete = true;
  if (unknown.length > 0) {
    try {
      const data = await askAniList<{ Page: { media: Media[] } }>(
        `query ($ids: [Int]) { Page(perPage: 50) { media(idMal_in: $ids, type: ANIME, sort: ID) { ${FIELDS} } } }`,
        { ids: unknown },
      );
      unknown.forEach((id) => {
        const parts = data.Page.media.filter(({ idMal }) => idMal === id);
        found.set(keyOf(id), together(parts));
      });
      keep(found);
    } catch (err) {
      complete = false;
      console.error(err);
    }
  }
  return {
    found: ids.map((id) => found.get(keyOf(id)) ?? saved(keyOf(id)) ?? null),
    complete,
  };
}

/** A season as its site has it; `eps` is empty while a long list loads. */
export type Listed = {
  title: string;
  malId: number | null;
  eps: unknown[];
  /** What else it is called there */
  also?: string[];
  /** When it came out, where the site says it */
  year?: number;
};

const NUMBERS: Record<string, string> = {
  zero: '0',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
};

/** "Overlord II", "Overlord 2nd Season" and "Overlord Season 2" are one name */
const nameKey = (name: string) =>
  normalize(
    name
      .toLowerCase()
      .replace(/×/g, 'x')
      .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, '$1')
      .replace(/\bseason\b/g, ' ')
      .replace(/\b(?:zero|ii|iii|iv|v)\b/g, (n) => NUMBERS[n]),
  );
const digits = (name: string) => name.replace(/\D/g, '');

/** Room for a typo, but not for another season */
const SAME = 0.95;
/** At least as many episodes as a list has that takes several pages */
const LONG_LIST = 21;

/**
 * Which of what AniList found is the season called `title`: what it is about
 * is shown and what is watched of it is sent there, so only the same name will
 * do. Of several, the one with as many episodes.
 */
export function pickSeason<
  T extends Pick<Media, 'title' | 'synonyms' | 'episodes'>,
>(title: string, count: number, candidates: T[]): T | null {
  const wanted = nameKey(title);
  const alike = (name?: string | null) => {
    const key = nameKey(name ?? '');
    if (!wanted || !key) return 0;
    if (key === wanted) return 1;
    const score = similarity(wanted, key);
    return score >= SAME && digits(key) === digits(wanted) ? score : 0;
  };
  const off = ({ episodes }: T) =>
    episodes ? Math.abs(episodes - (count || LONG_LIST)) : Infinity;
  const [best] = candidates
    .map((media) => ({
      media,
      score: Math.max(
        alike(media.title.romaji),
        alike(media.title.english),
        // Other names are shared more often.
        ...media.synonyms.map((name) => alike(name) - 0.02),
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) => b.score - a.score || (off(a.media) < off(b.media) ? -1 : 1),
    );
  return best?.media ?? null;
}

/** "Spy x Family (2023)" is one of several seasons called Spy x Family. */
const YEAR = /\s*\(((?:19|20)\d\d)(?:\s+(\d) cour)?\)$/i;

const LATER =
  /[\s:–-]+(?:\d+(?:st|nd|rd|th) (?:season|cour)|(?:season|part|cour) \d+|ii|iii|iv|v|\d+)$/i;

/** What a season is called without its number, or the number of its part */
function seriesNames(name: string) {
  const names: string[] = [];
  let rest = name;
  while (LATER.test(rest)) {
    rest = rest.replace(LATER, '');
    names.push(nameKey(rest));
  }
  return names;
}

const yearsOf = ({
  seasonYear,
  startDate,
}: Pick<Media, 'seasonYear' | 'startDate'>) =>
  [seasonYear, startDate.year].filter((year) => year !== undefined);

/**
 * The same for a site that says when a season came out. Some name later
 * seasons by the year only: those are the one of that year with a number after
 * the same name, and none if that could be several.
 */
export function pickDated<
  T extends Pick<
    Media,
    'title' | 'synonyms' | 'episodes' | 'seasonYear' | 'startDate'
  >,
>({ title, also = [], year, eps }: Omit<Listed, 'malId'>, candidates: T[]) {
  const names = [title, ...also];
  const near = year
    ? candidates.filter((media) =>
        yearsOf(media).some((other) => Math.abs(other - year) <= 1),
      )
    : candidates;
  const exact = names
    .map((name) => pickSeason(name, eps.length, near))
    .find((media) => media);
  if (exact) return exact;

  const dated = names.flatMap((name) => {
    const [, said, cour] = name.match(YEAR) ?? [];
    return said ? { key: nameKey(name.replace(YEAR, '')), said, cour } : [];
  });
  // Two searches can find the same one.
  const once = new Map(
    near.map((media) => [`${media.title.romaji} ${yearsOf(media)}`, media]),
  );
  const later = [...once.values()].filter((media) =>
    dated.some(
      ({ key, said }) =>
        yearsOf(media).includes(Number(said)) &&
        [media.title.romaji, media.title.english, ...media.synonyms].some(
          (name) => name && seriesNames(name).includes(key),
        ),
    ),
  );
  const inParts = ({ title: { romaji, english } }: T) =>
    /\b(?:part|cour) [2-9]\b|\b[2-9]nd cour\b/i.test(`${romaji} ${english}`);
  const fitting = later.filter((media) => inParts(media) === !!dated[0]?.cour);
  const [best, other] = fitting.length ? fitting : later;
  if (!other) return best ?? null;
  const sized = later.filter(({ episodes }) => episodes === eps.length);
  return sized.length === 1 ? sized[0] : null;
}

/** AniList needs the words split as it has them, so the first few go too. */
const termsOf = (title: string) => [
  ...new Set([title, title.split(/\s+/).slice(0, 4).join(' ')]),
];

const nameOf = ({ title, year }: Listed) =>
  year ? `name:${title}:${year}` : `name:${title}`;

/**
 * Seasons by their number, or by their names where the site doesn't say it:
 * AniZone's, and Shahiid's older pages. Only among anime, never the manga or novel.
 */
export async function findListed(list: (Listed | null)[]): Promise<Answer> {
  const unnumbered = list.flatMap((season) =>
    season && !season.malId && season.title ? season : [],
  );
  const unknown = unnumbered.filter(
    (season) => saved(nameOf(season)) === undefined,
  );
  const byName = async () => {
    if (!unknown.length) return true;
    const searches = unknown.flatMap(({ title }, i) =>
      termsOf(title.replace(YEAR, '')).map((term, n) => ({
        name: `r${i}_${n}`,
        i,
        term,
      })),
    );
    try {
      const data = await askAniList<Record<string, { media: Media[] }>>(
        `query (${searches.map(({ name }) => `$${name}: String`).join(', ')}) { ${searches
          .map(
            ({ name }) =>
              `${name}: Page(perPage: 15) { media(search: $${name}, type: ANIME, format_not: MUSIC) { ${FIELDS} } }`,
          )
          .join('\n')} }`,
        Object.fromEntries(searches.map(({ name, term }) => [name, term])),
      );
      keep(
        new Map(
          unknown.map((season, i) => {
            const candidates = searches
              .filter((search) => search.i === i)
              .flatMap(({ name }) => data[name].media);
            const match = pickDated(season, candidates);
            return [nameOf(season), match && toAnime(match)];
          }),
        ),
      );
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  };
  const [numbered, named] = await Promise.all([
    findSeasons(list.map((season) => season?.malId ?? null)),
    byName(),
  ]);
  return {
    found: list.map(
      (season, i) =>
        numbered.found[i] ??
        (season && !season.malId ? (saved(nameOf(season)) ?? null) : null),
    ),
    complete: numbered.complete && named,
  };
}

/** How many of those most watched at the moment are looked through */
const POPULAR = 50;

/**
 * Those of the list that are the most popular now, best first, in one request.
 * Rejects when AniList can't be reached.
 */
export async function findPopular<T extends Listed>(
  list: T[],
): Promise<{ season: T; media: AniListAnime }[]> {
  const data = await askAniList<{ Page: { media: Media[] } }>(
    `query { Page(perPage: ${POPULAR}) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false, format_not: MUSIC) { ${FIELDS} } } }`,
    {},
  );
  const chosen = new Map<T, Media>();
  data.Page.media.forEach((media) => {
    const season = list.find((one) => pickDated(one, [media]));
    if (season && !chosen.has(season)) chosen.set(season, media);
  });
  const found = [...chosen].map(([season, media]) => ({
    season,
    media: toAnime(media),
  }));
  keep(new Map(found.map(({ season, media }) => [nameOf(season), media])));
  return found;
}

export type RankedMedia = Pick<
  Media,
  | 'id'
  | 'title'
  | 'synonyms'
  | 'episodes'
  | 'seasonYear'
  | 'startDate'
  | 'format'
>;

const RANKED = 24;

/** Those watched the most at the moment, and ever, in one request */
export async function rankAnime() {
  const listOf = (name: string, sort: string) =>
    `${name}: Page(page: 1, perPage: ${RANKED}) { media(type: ANIME, sort: ${sort}, isAdult: false, format_not: MUSIC, status_not: NOT_YET_RELEASED) { id format title { romaji english } synonyms episodes seasonYear startDate { year } } }`;
  type List = { media: RankedMedia[] };
  const { trending, popular } = await askAniList<{
    trending: List;
    popular: List;
  }>(
    `query { ${listOf('trending', 'TRENDING_DESC')} ${listOf('popular', 'POPULARITY_DESC')} }`,
    {},
  );
  return { trending: trending.media, popular: popular.media };
}

/** Whether a site means it by that name, and the year where it says one */
export const isSameAnime = (
  title: string,
  year: number | undefined,
  media: Omit<RankedMedia, 'id' | 'format'>,
) => !!pickDated({ title, year, eps: [] }, [media]);

/** "Jujutsu Kaisen 2nd Season" -> "Jujutsu Kaisen", for each of its names */
export const withoutSeason = (media: RankedMedia) =>
  [media.title.romaji, media.title.english].flatMap((name) => {
    let rest = name ?? '';
    while (LATER.test(rest)) rest = rest.replace(LATER, '');
    return rest && rest !== name
      ? { ...media, title: { romaji: rest }, synonyms: [] }
      : [];
  });

/** "One Piece Movie 13 : Gold" -> "One Piece: Gold" */
const withoutNumber = (name: string) =>
  name
    .replace(/\s+(?:movie\s*)?\d+(?=\s*:|\s*$)/i, '')
    .replace(/\s+movie(?=\s*:|\s*$)/i, '');

/**
 * Movies whose number isn't known, by their names and the year they came out.
 * AniList is searched for the series and for what follows the colon, each only
 * around that year, so few are left to choose from.
 */
export async function findMovieOf(
  names: string[],
  year: number,
): Promise<Answer> {
  const key = `film:${names[0]}:${year}`;
  const known = saved(key);
  if (known !== undefined) return { found: [known], complete: true };
  const [series, part] = withoutNumber(names[0]).split(/\s*:\s*/);
  const searches = [
    ...new Set([series.replace(/\s+film$/i, ''), part, names[1]]),
  ].filter(Boolean);
  try {
    const params = searches.map((_, i) => `$s${i}: String`).join(', ');
    const fields = searches.map(
      (_, i) =>
        `r${i}: Page(perPage: 15) { media(search: $s${i}, type: ANIME, format_not_in: [MUSIC, TV], startDate_greater: ${(year - 1) * 10000}, startDate_lesser: ${(year + 2) * 10000}) { ${FIELDS} } }`,
    );
    const data = await askAniList<Record<string, { media: Media[] }>>(
      `query (${params}) { ${fields.join('\n')} }`,
      Object.fromEntries(searches.map((term, i) => [`s${i}`, term])),
    );
    const wanted = [...names, withoutNumber(names[0])].map(normalize);
    const scoreOf = ({ title, synonyms, format, startDate }: Media) =>
      Math.max(
        ...[title.romaji, title.english, title.native, ...synonyms].flatMap(
          (name) =>
            name ? wanted.map((term) => similarity(term, normalize(name))) : 0,
        ),
      ) +
      (format === 'MOVIE' ? 0.05 : 0) +
      (startDate.year === year ? 0.05 : 0);
    const [best] = Object.values(data)
      .flatMap(({ media }) => media)
      .map((media) => ({ media, score: scoreOf(media) }))
      .sort((a, b) => b.score - a.score);
    const match =
      best && best.score > SIMILAR_ENOUGH ? toAnime(best.media) : null;
    keep(new Map([[key, match]]));
    return { found: [match], complete: true };
  } catch (err) {
    console.error(err);
    return { found: [null], complete: false };
  }
}

/** Movies carry no number, so they are matched by either of their names. */
export async function findMovie(names: string[]): Promise<Answer> {
  // Those kept under "movie:" were matched before films came first.
  const key = `movies:${names[0]}`;
  const known = saved(key);
  if (known !== undefined) return { found: [known], complete: true };
  // "Movie 1" sits in another place on AniList, or isn't there at all.
  const terms = [
    ...new Set([
      ...names,
      names[0].replace(/\s+movie(\s+\d+)?(?=\s*:|\s|$)/i, ''),
    ]),
  ];
  try {
    const params = terms.map((_, i) => `$s${i}: String`).join(', ');
    const fields = terms.map(
      (_, i) =>
        `r${i}: Page(perPage: 10) { media(search: $s${i}, type: ANIME, format_not: MUSIC) { ${FIELDS} } }`,
    );
    const data = await askAniList<Record<string, { media: Media[] }>>(
      `query (${params}) { ${fields.join('\n')} }`,
      Object.fromEntries(terms.map((term, i) => [`s${i}`, term])),
    );
    let best: Media | null = null;
    let bestScore = SIMILAR_ENOUGH;
    const wanted = terms.map(normalize);
    Object.values(data)
      .flatMap(({ media }) => media)
      .forEach((media) => {
        const { romaji, english, native } = media.title;
        // Some are listed as something else, but a film of the same name comes
        // first: "Kimi no Na wa." is also a commercial.
        const doubt = media.format === 'MOVIE' ? 0 : 0.05;
        const likeness = Math.max(
          ...[romaji, english, native, ...media.synonyms].flatMap((name) =>
            name ? wanted.map((term) => similarity(term, normalize(name))) : 0,
          ),
        );
        const score = likeness - doubt;
        if (score > bestScore) {
          best = media;
          bestScore = score;
        }
      });
    const match = best && toAnime(best);
    keep(new Map([[key, match]]));
    return { found: [match], complete: true };
  } catch (err) {
    console.error(err);
    return { found: [null], complete: false };
  }
}

/** "in 3 days"; empty once it has aired */
export function nextEpisode(next: AniListAnime['next']) {
  const hours = next ? (next.at - Date.now()) / 3_600_000 : 0;
  if (!next || hours <= 0) return '';
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  return hours < 24
    ? format.format(Math.max(1, Math.round(hours)), 'hour')
    : format.format(Math.round(hours / 24), 'day');
}
