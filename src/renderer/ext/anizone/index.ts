import { Copy, Ep } from '../animerco/types';
import { load } from '../../lib/load';
import { Subtitle } from '../../types';
import { originOf } from '../../lib/addresses';

/**
 * AniZone, in English. Its pages carry what they show as JSON, inside their
 * scripts. Longer lists go on where the first page ended: that is asked for the
 * way the page itself does it, which takes a cookie (see `main.ts`).
 */

const baseURL = () => `${originOf('anizone')}/`;

export type Kind = 'seasons' | 'movies';

/** "Spy x Family (2023)": seasons with one name are told apart by the year */
export type AniZoneEntry = {
  path: string;
  kind: Kind;
  title: string;
  posterURL: string;
  type: string;
  year?: number;
  /** How many episodes it will have */
  count: number;
};

export type AniZoneAnime = {
  /** In English, if it has such a name */
  title: string;
  /** In Japanese, written in Latin letters */
  romaji: string;
  posterURL: string;
  description: string;
  genres: string[];
  type: string;
  status: string;
  year?: number;
  kind: Kind;
  /** The site doesn't say it */
  malId: null;
  /** Empty while a long list loads */
  eps: Ep[];
  /** What the episodes are called, by number */
  names: Record<string, string>;
};

type Names = Record<string, string> | null;

type RawAnime = {
  slug: string;
  cover: string;
  main_title: string;
  title_list: Names;
  type: string;
  start_year: number | null;
  episode_count: number;
  is_unsafe: boolean;
};

export type RawEpisode = {
  slug: string;
  title_list: Names;
  type: string;
  air_date: string | null;
  videos_count: number;
  snapshot: string | null;
  anime?: { slug: string; main_title: string; title_list: Names };
};

/** Languages are numbers there. */
const ENGLISH = '1';

const PREFIX = 'anizone:';
export const isAniZone = (episode: string) => episode.startsWith(PREFIX);
/** "anizone:7:mdkytdqp" */
const pathOf = (number: string, anime: string) => `${PREFIX}${number}:${anime}`;
const partsOf = (episode: string) => {
  const [, number, anime] = episode.split(':');
  return { number, anime };
};

/** They write ` for an apostrophe. */
const tidy = (text: string) => text.replace(/`/g, "'").trim();
const titleIn = (names: Names, main: string) =>
  tidy(names?.[ENGLISH] || main || Object.values(names ?? {})[0] || '');

/** What `JSON.parse('...')` in a script is given, by the name before it */
export function dataIn<T>(html: string, before: string): T[] {
  const literal = new RegExp(
    `${before}\\s*JSON\\.parse\\('((?:[^'\\\\]|\\\\.)*)'\\)`,
    'g',
  );
  return [...html.matchAll(literal)].map(
    ([, text]) =>
      JSON.parse(
        text.replace(/\\(u[\da-f]{4}|.)/gi, (_, sign: string) =>
          sign.length > 1
            ? String.fromCharCode(parseInt(sign.slice(1), 16))
            : sign,
        ),
      ) as T,
  );
}

/* Asking */

/** The token it was sent isn't that of the cookie, or not any more. */
const EXPIRED = 419;

async function ask(address: string, options: Parameters<typeof fetch>[1] = {}) {
  const res = await fetch(baseURL() + address, options);
  if (!res.ok && res.status !== EXPIRED) {
    throw new Error(`AniZone answered ${res.status}`);
  }
  return res;
}

/**
 * The site gives everyone the same stored pages, with the cookie and the token
 * of whoever was first. Those are left alone, or the last page to come would
 * take the place of our own cookie.
 */
const pageAt = async (address: string) =>
  (await ask(address, { credentials: 'omit' })).text();

const tokenIn = (html: string) => html.match(/data-csrf="([^"]+)"/)?.[1];

/** Our own cookie, and the token that goes with it */
let own: Promise<string> | null = null;

function ownToken() {
  if (own) return own;
  const mine = (async () => {
    // An address nobody asked for before, so that it isn't a stored page
    const once = `${Date.now()}${Math.random()}`.replace('.', '');
    const res = await ask(`tag?t=${once}`, { credentials: 'include' });
    const token = tokenIn(await res.text());
    if (!token) throw new Error('AniZone gave no token');
    return token;
  })();
  own = mine;
  mine.catch(() => {
    if (own === mine) own = null;
  });
  return mine;
}

/** What its server needs to know which list is meant */
type List = { snapshot: string };
type Part<T> = { items: T[]; next: string | null };

function listIn(html: string): List {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const snapshot = [...doc.querySelectorAll('main div')]
    .map((el) => el.getAttribute('wire:snapshot'))
    .find((text) => text?.includes('"name":"pages.'));
  if (!snapshot) throw new Error('AniZone has no list there');
  return { snapshot };
}

const nextIn = (html: string) =>
  html.match(/nextCursor: '([^']+)'/)?.[1] ?? null;

/** Several parts of a list at once, or the first one in another order */
async function partsFrom<T>(
  { snapshot }: List,
  cursors: string[],
  updates: Record<string, string> = {},
  again = true,
): Promise<{ parts: Part<T>[]; list: List }> {
  const session = ownToken();
  const token = await session;
  const res = await ask('livewire/update', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Livewire': '' },
    body: JSON.stringify({
      _token: token,
      components: [
        {
          snapshot,
          updates,
          calls: cursors.map((cursor) => ({
            path: '',
            method: 'loadPage',
            params: [cursor],
          })),
        },
      ],
    }),
  });
  if (res.status === EXPIRED) {
    if (!again) throw new Error('AniZone did not accept its own token');
    // Unless another request has asked for a new one already
    if (own === session) own = null;
    return partsFrom({ snapshot }, cursors, updates, false);
  }
  const [component] = (await res.json()).components;
  const parts = (component.effects.dispatches ?? []).map(
    ({
      params,
    }: {
      params: { items: T[]; nextCursor: string | null; hasMore: boolean };
    }) => ({
      items: params.items,
      next: params.hasMore ? params.nextCursor : null,
    }),
  );
  return { parts, list: { snapshot: component.snapshot } };
}

/* Episodes */

/** "7" -> "Episode 7", "s1" -> "Special 1", "o1" -> "Part 1" */
export function labelOf(number: string) {
  const name = { s: 'Special', o: 'Part' }[number[0]];
  return name ? `${name} ${number.slice(1)}` : `Episode ${number}`;
}

const PER_PART = 24;
/** One fewer, so that two parts share an episode and nothing is left out */
const STEP = PER_PART - 1;
const PARTS_AT_ONCE = 10;
const REQUESTS_AT_ONCE = 3;

type Place = { sort: number; id: number };
const placeOf = (cursor: string) => JSON.parse(atob(cursor)) as Place;
const cursorAt = (sort: number) =>
  btoa(JSON.stringify({ sort, id: 0, _pointsToNextItems: true })).replace(
    /=+$/,
    '',
  );

/**
 * The parts that go on without a gap from `from`, and where the last of them
 * ends. Episodes nearly always have places without gaps, so where each part
 * begins is known before the one before it is here.
 */
export function joined<T>(
  parts: Part<T>[],
  starts: number[],
): { items: T[]; next: string | null } {
  const items: T[] = [];
  let next: string | null = null;
  for (let i = 0; i < parts.length; i += 1) {
    if (i > 0 && (!next || placeOf(next).sort < starts[i])) break;
    items.push(...parts[i].items);
    next = parts[i].next;
  }
  return { items, next };
}

/** The first page has 24 of them. One Piece has almost 1200. */
async function restOf(html: string, count: number) {
  const list = listIn(html);
  const found: RawEpisode[] = [];
  let next = nextIn(html);
  while (next) {
    const from = next;
    const { sort } = placeOf(from);
    const wanted = Math.min(
      PARTS_AT_ONCE * REQUESTS_AT_ONCE,
      Math.max(1, Math.ceil((count - sort) / STEP)),
    );
    const starts = Array.from({ length: wanted }, (_, i) => sort + i * STEP);
    const cursors = starts.map((at, i) => (i ? cursorAt(at) : from));
    const requests = Array.from(
      { length: Math.ceil(wanted / PARTS_AT_ONCE) },
      (_, i) =>
        partsFrom<RawEpisode>(
          list,
          cursors.slice(i * PARTS_AT_ONCE, (i + 1) * PARTS_AT_ONCE),
        ),
    );
    // Each round begins where the one before it ended.
    // eslint-disable-next-line no-await-in-loop
    const answers = await Promise.all(requests);
    const part = joined(
      answers.flatMap(({ parts }) => parts),
      starts,
    );
    if (!part.items.length) break;
    found.push(...part.items);
    next = part.next;
  }
  return found;
}

/**
 * In order: a special comes after what was out by then. No trailers. "Other" is
 * most often a film in the parts it was on television in: only those are there
 * for some, and for the rest they would be a second copy.
 */
export function inOrder(episodes: RawEpisode[]) {
  const seen = new Set<string>();
  const playable = episodes.filter(({ slug, videos_count: videos }) => {
    if (!videos || seen.has(slug) || !/^[so]?\d+(?:\.\d+)?$/.test(slug)) {
      return false;
    }
    seen.add(slug);
    return true;
  });
  const usable = playable.filter(
    ({ type }) => type === 'Regular Episode' || type === 'Special',
  );
  if (!usable.length) return playable.filter(({ type }) => type === 'Other');
  const list = usable.filter(({ slug }) => /^\d/.test(slug));
  usable
    .filter(({ slug }) => !/^\d/.test(slug))
    .forEach((special) => {
      const after = special.air_date
        ? list.findIndex(
            ({ air_date: date }) => !!date && date > special.air_date!,
          )
        : -1;
      list.splice(after < 0 ? list.length : after, 0, special);
    });
  return list;
}

const nameOf = ({ title_list: names }: RawEpisode) => {
  const name = tidy(names?.[ENGLISH] ?? '');
  return /^episode \d+$/i.test(name) ? '' : name;
};

const toEp = (episode: RawEpisode, anime: string): Ep => ({
  title: labelOf(episode.slug),
  path: pathOf(episode.slug, anime),
  coverURL: episode.snapshot ?? '',
});

/* Titles */

const isFilm = (type: string, count: number) => type === 'Movie' && count === 1;

/** These say what it was made from or how new it is, not what it is about. */
const notGenres = new Set(['New', 'Manga', 'Novel', 'Original Work', 'Game']);

/** One request, which its episodes and the player share */
const titlePage = (path: string) =>
  load(`page of:anizone/${path}`, () =>
    pageAt(`anime/${encodeURIComponent(path)}`),
  );

function readTitle(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const [names = {}] = dataIn<Record<string, string>>(html, 'anmTitles:');
  const heading = doc.querySelector('h1')?.parentElement;
  const facts = [...(heading?.querySelectorAll('span.inline-block') ?? [])].map(
    (el) => el.textContent?.trim() ?? '',
  );
  const factLike = (pattern: RegExp) =>
    facts.find((fact) => pattern.test(fact)) ?? '';
  const synopsis = [...doc.querySelectorAll('h3')].find(
    (el) => el.textContent?.trim() === 'Synopsis',
  )?.nextElementSibling;
  synopsis?.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  const pictures = [
    ...doc.querySelectorAll<HTMLImageElement>(
      'main img[src*="/images/anime/"]',
    ),
  ];
  // Written in its script for where the names above are missing
  const main =
    html.match(/getTitle\(this\.anmTitles, '((?:[^'\\]|\\.)*)'/)?.[1] ?? '';
  const type = facts[0] ?? '';
  const count = parseInt(factLike(/^\d+ Episodes?$/), 10) || 0;
  // Counted as one, but it can be there in parts.
  const [first = []] = dataIn<RawEpisode[]>(html, 'items:');
  const parts = Math.max(
    count,
    inOrder(first).filter(({ slug }) => slug.startsWith('o')).length,
  );
  return {
    title: titleIn(names, main),
    // Japanese in Latin letters
    romaji: tidy(names?.['5'] ?? main),
    posterURL:
      pictures.find((img) => img.hasAttribute(':alt'))?.getAttribute('src') ??
      '',
    description: tidy(synopsis?.textContent ?? ''),
    genres: [...doc.querySelectorAll('main a[href*="/tag/"]')]
      .map((el) => el.textContent?.trim() ?? '')
      .filter((genre) => genre && !notGenres.has(genre))
      .slice(0, 6),
    type: type === 'TV Series' ? 'TV' : type,
    status: factLike(/^(?:Completed|Ongoing|Upcoming)$/),
    year: Number(factLike(/^\d{4}$/)) || undefined,
    kind: (isFilm(type, parts) ? 'movies' : 'seasons') as Kind,
    count,
  };
}

/** Without `listing`, `eps` is empty if there are several pages of them */
export async function getAnime(
  path: string,
  listing = true,
): Promise<AniZoneAnime> {
  const html = await titlePage(path);
  const { count, ...anime } = readTitle(html);
  if (!anime.title) throw new Error('AniZone does not have this title');
  const [first = []] = dataIn<RawEpisode[]>(html, 'items:');
  const more = !!nextIn(html);
  let listed = first;
  if (more && !listing) listed = [];
  else if (more) listed = [...first, ...(await restOf(html, count))];
  const episodes = inOrder(listed);
  return {
    ...anime,
    malId: null,
    eps: episodes.map((episode) => toEp(episode, path)),
    names: Object.fromEntries(
      episodes.flatMap((episode) => {
        const name = nameOf(episode);
        const number = episode.slug.replace(/^o/, '');
        return name && /^\d/.test(number) ? [[number, name]] : [];
      }),
    ),
  };
}

/** What its page says at once, without its episodes */
export const getAboutOf = async (path: string) =>
  readTitle(await titlePage(path));

/** The last episodes alone, two requests at most however many there are */
export async function getNewestOf(path: string) {
  const html = await titlePage(path);
  const { count, status, title, romaji, year } = readTitle(html);
  const [first = []] = dataIn<RawEpisode[]>(html, 'items:');
  const last = nextIn(html)
    ? (
        await partsFrom<RawEpisode>(listIn(html), [
          cursorAt(Math.max(0, count - STEP)),
        ])
      ).parts.flatMap(({ items }) => items)
    : [];
  const eps = inOrder([...first, ...last]).map((ep) => toEp(ep, path));
  return { eps, status, count, title, romaji, year };
}

/** The page an episode is on. A film is one episode, too. */
export async function homeOf(episode: string) {
  const { anime } = partsOf(episode);
  return { path: anime, kind: readTitle(await titlePage(anime)).kind };
}

/* Lists. Titles only for adults are left out. */

export type AniZoneEpisode = {
  /** The path of its anime */
  anime: string;
  title: string;
  romaji: string;
  label: string;
  path: string;
  coverURL: string;
};

type LatestPart = Part<RawEpisode> & { list: List };

async function firstPart(again = true): Promise<LatestPart> {
  const start = listIn(await pageAt('episode'));
  // Its own order begins with the oldest.
  const { parts, list } = await partsFrom<RawEpisode>(start, [], {
    sort: 'release-desc',
  });
  // There are always some, so one without any isn't to be kept.
  if (parts[0]?.items.some((ep) => ep.anime && ep.videos_count)) {
    return { ...parts[0], list };
  }
  if (again) return firstPart(false);
  throw new Error('AniZone sent no episodes');
}

/** Each page begins where the one before it ends. */
const latestPart = (page: number): Promise<LatestPart> =>
  load(`scraped:anizone/latest/${page}`, async () => {
    if (page === 1) return firstPart();
    const before = await latestPart(page - 1);
    if (!before.next) return { items: [], next: null, list: before.list };
    const { parts, list } = await partsFrom<RawEpisode>(before.list, [
      before.next,
    ]);
    return { ...parts[0], list };
  });

export async function getLatestEpisodes(
  page: number,
): Promise<AniZoneEpisode[]> {
  const { items } = await latestPart(page);
  return items.flatMap((episode) => {
    const { slug, anime, videos_count: videos, snapshot } = episode;
    return anime && videos && /^s?\d/.test(slug)
      ? {
          anime: anime.slug,
          title: titleIn(anime.title_list, anime.main_title),
          romaji: tidy(anime.main_title),
          label: labelOf(slug),
          path: pathOf(slug, anime.slug),
          coverURL: snapshot ?? '',
        }
      : [];
  });
}

const toEntry = (anime: RawAnime): AniZoneEntry => ({
  path: anime.slug,
  kind: isFilm(anime.type, anime.episode_count) ? 'movies' : 'seasons',
  title: titleIn(anime.title_list, anime.main_title),
  posterURL: anime.cover,
  type: anime.type === 'TV Series' ? 'TV' : anime.type,
  year: anime.start_year ?? undefined,
  count: anime.episode_count,
});

const usable = (list: RawAnime[]) =>
  list
    .filter((anime) => !anime.is_unsafe && anime.episode_count > 0)
    .map(toEntry);

/** What began last, newest first */
export async function getNewest(): Promise<AniZoneEntry[]> {
  const [items = []] = dataIn<RawAnime[]>(await pageAt(''), '\\sitems:');
  return usable(items);
}

type GenrePart = Part<RawAnime> & { list: List };

/** Newest first; each page begins where the one before it ends. */
const genrePart = (genre: string, page: number): Promise<GenrePart> =>
  load(`scraped:anizone/${genre}/${page}`, async () => {
    const before = page > 1 ? await genrePart(genre, page - 1) : null;
    if (before && !before.next) return { ...before, items: [] };
    const { parts, list } = before
      ? await partsFrom<RawAnime>(before.list, [before.next!])
      : await partsFrom<RawAnime>(listIn(await pageAt(`tag/${genre}`)), [], {
          sort: 'release-desc',
        });
    if (!parts[0]) throw new Error(`AniZone sent nothing for ${genre}`);
    return { ...parts[0], list };
  });

export const getGenre = async (genre: string, page = 1) =>
  usable((await genrePart(genre, page)).items);

/** They come by title, so what is meant may be on a later page. */
const RESULT_PAGES = 4;

export async function getResults(query: string): Promise<AniZoneEntry[]> {
  const html = await pageAt(`anime?${new URLSearchParams({ search: query })}`);
  const [found = []] = dataIn<RawAnime[]>(html, 'items:');
  let next = nextIn(html);
  let list = next ? listIn(html) : null;
  for (let page = 2; list && next && page <= RESULT_PAGES; page += 1) {
    // Each needs the end of the one before it.
    // eslint-disable-next-line no-await-in-loop
    const answer = await partsFrom<RawAnime>(list, [next]);
    found.push(...(answer.parts[0]?.items ?? []));
    next = answer.parts[0]?.next ?? null;
    list = answer.list;
  }
  return usable(found);
}

/* The player */

const addressOf = (episode: string) => {
  const { number, anime } = partsOf(episode);
  return `anime/${encodeURIComponent(anime)}/${encodeURIComponent(number)}`;
};

/** Where it can be watched on the site itself */
export const pageURL = (episode: string) => `${baseURL()}${addressOf(episode)}`;

type RawVideo = {
  src: string;
  subtitles?: {
    title: string;
    format: string;
    language: string;
    file: string;
  }[];
};

const toSubtitle = (
  track: NonNullable<RawVideo['subtitles']>[number],
): Subtitle => ({
  name: tidy(track.title) || track.language,
  language: track.language,
  url: track.file,
  // Only what is written in the picture, for those who hear the words
  signs: /\b(?:signs?|sings|songs?|forced)\b/i.test(track.title),
});

/** Its own server, with each version it has of the episode */
export async function getCopies(episode: string): Promise<Copy[]> {
  const html = await pageAt(addressOf(episode));
  return dataIn<RawVideo>(html, 'vidstackPlayer\\(').map(
    ({ src, subtitles = [] }, i) => ({
      label: i ? `AniZone v${i + 1}` : 'AniZone',
      host: 'anizone',
      embed: false,
      direct: true,
      page: src,
      subtitles: subtitles
        .filter(({ format }) => /^(?:ass|ssa|srt|vtt)$/i.test(format))
        .map(toSubtitle),
    }),
  );
}
