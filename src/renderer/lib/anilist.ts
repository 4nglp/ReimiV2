import { anilistMatches } from './store';

/**
 * English descriptions, banners, status and credits for series the source
 * describes in Arabic. Titles are matched by name, so a series AniList doesn't
 * have resolves to null rather than to the nearest guess.
 */
export type AniListMedia = {
  /** Not in what was saved before tracking */
  id?: number;
  romaji: string;
  english?: string;
  banner?: string;
  description: string;
  genres: string[];
  status: string;
  /** "1989", or "2018 – 2024" once it has ended */
  year: string;
  /** Manga, Manhwa, Manhua, One-shot or Novel */
  type: string;
  /** Readers' average, e.g. "9.2 / 10" */
  score: string;
  /** AniList only counts them once a series has finished */
  totalChapters: string;
  author: string;
  artist: string;
  /** The anime made from it, by its number on MyAnimeList; 0 for none */
  animeId: number;
};

type Media = {
  id: number;
  title: { romaji: string; english?: string; native?: string };
  synonyms: string[];
  bannerImage?: string;
  description?: string | null;
  genres: string[];
  status: string;
  startDate: { year?: number };
  endDate: { year?: number };
  averageScore?: number;
  chapters?: number;
  format?: string;
  countryOfOrigin?: string;
  staff: { edges: { role: string; node: { name: { full: string } } }[] };
  relations: {
    edges: {
      relationType: string;
      node: { idMal: number | null; type: string; format?: string };
    }[];
  };
};

/** A title's page on their site */
export const anilistPage = (kind: 'anime' | 'manga', id?: number) =>
  id ? `https://anilist.co/${kind}/${id}` : undefined;

const API = 'https://graphql.anilist.co';
const DAY = 24 * 60 * 60 * 1000;
const KEEP_MATCH = 7 * DAY;
const KEEP_MISS = DAY;
/** The first request after the app starts can take over 6 seconds. */
export const TIMEOUT = 10000;
/** Every search in a request counts against AniList's 30 a minute. */
const BATCH = 10;
const SIMILAR_ENOUGH = 0.78;
/** "True Martial World" is another novel than "Martial World". */
const SAME_NOVEL = 0.92;

const FIELDS = `
  id title { romaji english native } synonyms bannerImage
  description(asHtml: false) genres status startDate { year } endDate { year }
  averageScore chapters format countryOfOrigin
  staff(perPage: 6, sort: RELEVANCE) { edges { role node { name { full } } } }
  relations { edges { relationType node { idMal type format } } }`;

export const statuses: Record<string, string> = {
  RELEASING: 'Ongoing',
  FINISHED: 'Completed',
  HIATUS: 'Hiatus',
  CANCELLED: 'Cancelled',
  NOT_YET_RELEASED: 'Upcoming',
};

const types: Record<string, string> = {
  JP: 'Manga',
  KR: 'Manhwa',
  CN: 'Manhua',
  TW: 'Manhua',
};

const formats: Record<string, string> = {
  ONE_SHOT: 'One-shot',
  NOVEL: 'Novel',
};

function published({ startDate, endDate }: Media) {
  const start = startDate.year;
  const end = endDate.year;
  if (!start) return '';
  return end && end !== start ? `${start} – ${end}` : String(start);
}

/** "Kingdom (WAN)" and "Tower Of God s3" are listed without their suffix. */
const searchTitle = (title: string) =>
  title
    .replace(/[’‘]/g, "'")
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/\s*[-–]?\s+colou?red$/i, '')
    .replace(/\s+(s|season|part)\s*\d+(?=\s*:|\s*$)/i, '')
    .trim() || title;

export const normalize = (title: string) =>
  title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** How alike two titles are, from the letter pairs they share (0 to 1) */
export function similarity(a: string, b: string) {
  if (a === b) return 1;
  const pairs = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const pair = a.slice(i, i + 2);
    pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
  }
  let shared = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const pair = b.slice(i, i + 2);
    const left = pairs.get(pair) ?? 0;
    if (left > 0) shared += 1;
    pairs.set(pair, left - 1);
  }
  return Math.min(0.99, (2 * shared) / Math.max(1, a.length + b.length - 2));
}

/** Not on AniList, but another series lists the same name as a synonym */
const notListed = new Set(['unordinary']);

const MANHWA = ' (Manhwa)';

const NOVEL = ' (Novel)';

/**
 * What to look a series up by; some manga and manhwa share a name. For a novel
 * its manga will do, but not the other way around.
 */
export const anilistTitle = (title: string, type?: string) =>
  title + ((type === 'Manhwa' && MANHWA) || (type === 'Novel' && NOVEL) || '');

/** Settles which one is meant when several have the very same name */
function preference(title: string, media: Media) {
  const korean = title.endsWith(MANHWA) && media.countryOfOrigin === 'KR';
  const novel = title.endsWith(NOVEL) && media.format === 'NOVEL';
  return (
    (korean ? 0.002 : 0) +
    (novel ? 0.01 : 0) +
    (media.format === 'ONE_SHOT' ? 0 : 0.001)
  );
}

function bestMatch(title: string, candidates: Media[]) {
  const wanted = normalize(searchTitle(title));
  if (notListed.has(wanted)) return null;
  let best: Media | null = null;
  let bestScore = title.endsWith(NOVEL) ? SAME_NOVEL : SIMILAR_ENOUGH;
  // One word is a name that something else may well have too.
  const only =
    title.endsWith(NOVEL) && !/\s/.test(searchTitle(title))
      ? candidates.filter(
          ({ format, title: { romaji, english } }) =>
            format === 'NOVEL' ||
            [romaji, english].some((name) => normalize(name ?? '') === wanted),
        )
      : candidates;
  only.forEach((media) => {
    const names = [
      media.title.romaji,
      media.title.english,
      media.title.native,
      ...media.synonyms,
    ];
    const score =
      preference(title, media) +
      Math.max(
        ...names.map((name) =>
          name ? similarity(wanted, normalize(name)) : 0,
        ),
      );
    if (score > bestScore) {
      best = media;
      bestScore = score;
    }
  });
  return best as Media | null;
}

export function plainText(description?: string | null) {
  const html = (description ?? '')
    .replace(/~!.*?!~/gs, '')
    .replace(/\s*<br\s*\/?>\s*/gi, '\n');
  const text =
    new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
  return text
    .replace(/\(Source:[^)]*\)/gi, '')
    .replace(/\n\s*Notes?:[\s\S]*$/i, '')
    .replace(/\n{2,}/g, '\n\n')
    .trim();
}

/** The first series, or else whatever there is */
function animeOf({ relations }: Media) {
  const made = relations.edges
    .filter(
      ({ relationType, node }) =>
        relationType === 'ADAPTATION' && node.type === 'ANIME' && node.idMal,
    )
    .map(({ node }) => ({
      id: node.idMal!,
      series: /^(TV|ONA)$/.test(node.format ?? ''),
    }))
    .sort((a, b) => Number(b.series) - Number(a.series) || a.id - b.id);
  return made[0]?.id ?? 0;
}

function toMedia(media: Media): AniListMedia {
  const credited = (role: RegExp) => [
    ...new Set(
      media.staff.edges
        .filter((edge) => role.test(edge.role))
        .map((edge) => edge.node.name.full),
    ),
  ];
  return {
    id: media.id,
    romaji: media.title.romaji,
    english: media.title.english || undefined,
    banner: media.bannerImage || undefined,
    description: plainText(media.description),
    genres: media.genres,
    status: statuses[media.status] ?? '',
    year: published(media),
    type:
      formats[media.format ?? ''] ?? types[media.countryOfOrigin ?? ''] ?? '',
    score: media.averageScore
      ? `${(media.averageScore / 10).toFixed(1)} / 10`
      : '',
    totalChapters: media.chapters ? String(media.chapters) : '',
    author: credited(/^(story|original (creator|story))/i).join(', '),
    artist: credited(/^(story & art|art)\b(?!.*assist)/i).join(', '),
    animeId: animeOf(media),
  };
}

export class AniListError extends Error {
  constructor(
    readonly status: number,
    reason: string,
  ) {
    super(`AniList answered ${status} ${reason}`.trim());
  }
}

/** With a token it is asked as the one who is logged in */
export async function askAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  token?: string,
): Promise<T> {
  const response = await fetch(API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new AniListError(response.status, body?.errors?.[0]?.message ?? '');
  }
  return (await response.json()).data;
}

async function search(terms: string[], novels: boolean[]): Promise<Media[][]> {
  const params = terms.map((_, i) => `$s${i}: String`).join(', ');
  const fields = terms
    .map(
      (_, i) =>
        `r${i}: Page(perPage: 10) { media(search: $s${i}, type: MANGA${novels[i] ? '' : ', format_not: NOVEL'}) { ${FIELDS} } }`,
    )
    .join('\n');
  const data = await askAniList<Record<string, { media: Media[] }>>(
    `query (${params}) { ${fields} }`,
    Object.fromEntries(terms.map((term, i) => [`s${i}`, term])),
  );
  return terms.map((_, i) => data[`r${i}`].media);
}

async function searchAll(
  titles: string[],
  term: (title: string) => string,
  found: Map<string, AniListMedia | null>,
) {
  for (let i = 0; i < titles.length; i += BATCH) {
    const batch = titles.slice(i, i + BATCH);
    // One at a time: a refused batch means the next would be refused too.
    // eslint-disable-next-line no-await-in-loop
    const results = await search(
      batch.map(term),
      batch.map((title) => title.endsWith(NOVEL)),
    );
    batch.forEach((title, j) => {
      const match = bestMatch(title, results[j]);
      found.set(title, match && toMedia(match));
    });
  }
}

const beforeSubtitle = (title: string) =>
  searchTitle(title).split(/\s*:\s*|\s+[-–—]\s+/)[0];

/** Enough to find a series, few enough to leave out what is spelled apart */
const firstWords = (title: string) =>
  searchTitle(title).split(/\s+/).slice(0, 4).join(' ');

function keep(found: Map<string, AniListMedia | null>) {
  const now = Date.now();
  anilistMatches.update((all) => ({
    ...Object.fromEntries(
      Object.entries(all).filter(([, { at }]) => now - at < KEEP_MATCH),
    ),
    ...Object.fromEntries(
      [...found].map(([title, media]) => [
        title,
        { at: now, media, words: true },
      ]),
    ),
  }));
}

/**
 * Looks titles up together, in the order given. Never rejects: when AniList
 * can't be reached, `complete` is false and the gaps may not be real.
 */
export async function findOnAniList(
  titles: string[],
): Promise<{ found: (AniListMedia | null)[]; complete: boolean }> {
  const now = Date.now();
  const saved = anilistMatches.get();
  const unknown = [...new Set(titles)].filter((title) => {
    const hit = saved[title];
    // Saved before these details were asked for.
    if (hit?.media && (hit.media.animeId === undefined || !hit.media.id)) {
      return true;
    }
    // Or missed before its first words were tried.
    if (hit && !hit.media && !hit.words) return true;
    return !hit || now - hit.at > (hit.media ? KEEP_MATCH : KEEP_MISS);
  });

  const found = new Map<string, AniListMedia | null>();
  let complete = true;
  if (unknown.length > 0) {
    try {
      await searchAll(unknown, searchTitle, found);
      // Some subtitles are spelled differently and hide the series entirely.
      const retry = unknown.filter(
        (title) =>
          !found.get(title) && beforeSubtitle(title) !== searchTitle(title),
      );
      await searchAll(retry, beforeSubtitle, found);
      // "Shippai shite Iru" doesn't find "Shippaishiteiru".
      const still = unknown.filter(
        (title) =>
          !found.get(title) &&
          ![searchTitle(title), beforeSubtitle(title)].includes(
            firstWords(title),
          ),
      );
      await searchAll(still, firstWords, found);
    } catch (err) {
      // Offline or over the limit: the misses so far may not be real.
      complete = false;
      console.error(err);
      found.forEach((media, title) => media || found.delete(title));
    }
    keep(found);
  }
  return {
    found: titles.map(
      (title) => found.get(title) ?? saved[title]?.media ?? null,
    ),
    complete,
  };
}

/** The same for what is known by its number, manga and anime alike */
export async function getFromAniList(
  ids: (number | undefined)[],
): Promise<{ found: (AniListMedia | null)[]; complete: boolean }> {
  const nameOf = (id: number) => `#${id}`;
  const saved = anilistMatches.get();
  const unknown = [...new Set(ids)].filter((id): id is number => {
    const hit = id && saved[nameOf(id)];
    return !!id && (!hit || Date.now() - hit.at > KEEP_MATCH);
  });
  const found = new Map<string, AniListMedia | null>();
  let complete = true;
  if (unknown.length > 0) {
    try {
      const { Page } = await askAniList<{ Page: { media: Media[] } }>(
        `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids) { ${FIELDS} } } }`,
        { ids: unknown },
      );
      Page.media.forEach((media) =>
        found.set(nameOf(media.id), toMedia(media)),
      );
      keep(found);
    } catch (err) {
      complete = false;
      console.error(err);
    }
  }
  return {
    found: ids.map((id) =>
      id ? (found.get(nameOf(id)) ?? saved[nameOf(id)]?.media ?? null) : null,
    ),
    complete,
  };
}
