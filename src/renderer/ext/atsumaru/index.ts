import {
  ChapterLink,
  ChapterPages,
  MangaDetails,
  MangaEntry,
} from '../../types';
import { forgetLists, load } from '../../lib/load';
import { plainPath } from '../../lib/oldPaths';
import { prefs } from '../../lib/store';
import { dateOf } from '../../lib/text';
import { originOf } from '../../lib/addresses';

/**
 * In English, and the largest source by far. The site gives its own pages plain
 * JSON; pictures are on another host, as this one answers "gone" for pages.
 */
const baseURL = () => originOf('atsumaru');
const filesURL = () => `${originOf('atsumaru files')}/static/`;

const PER_PAGE = 24;
const MAX_PINNED = 10;
const MAX_FOUND = 40;
/** As the site itself searches: every name, in this order of importance */
const SEARCHED = {
  query_by: 'title,englishTitle,otherNames,authors,acronyms',
  query_by_weights: '4,3,2,2,1',
  num_typos: '4,3,2,1,0',
};

/**
 * Dark, but not for adults only. The site has them under the same genre and
 * rating as those that are, and nothing else there tells them apart.
 */
const KEPT = [
  'CM0wz', // Berserk
  '1y53s', // Vagabond
  'mNkF', // Homunculus
  '3wmLm', // Homunculus, by volume
  'P0w0P', // Kengan Omega
  '2vSvB', // Heavenly Delusion
  'HUkIL', // Jagaaan
  '4PyNb', // Eden: It's an Endless World!
  'N2VP0', // Gantz
  'edM0n', // Gantz:G
  'rnF4s', // Made in Abyss
  'Clk52', // Goblin Slayer
  'jixOg', // Goblin Slayer Side Story: Year One
  'I4iVs', // Goblin Slayer: Brand New Day
  'iMECO', // Darling in the Franxx
  'vRnJJ', // Cherry Magic!
  'upiTV', // Sweat and Soap
  't4SJc', // Sun-Ken Rock
  'uK2j4', // Shigurui
  'mtLIf', // Elfen Lied
  'Izh4k', // Battle Royale
];
/**
 * `isAdult` is only set for the most explicit ones, so the genres Hentai (10),
 * Smut (41) and Adult (46) are left out too, and what is rated as erotic.
 */
const FOR_ALL = `((genreIds:!=[10,41,46] && mbContentRating:!=[Erotica,Pornographic]) || id:=[${KEPT}])`;
/** The most explicit ones never show. */
export const allowedOf = (hideAdult: boolean) =>
  `isAdult:=false${hideAdult ? ` && ${FOR_ALL}` : ''}`;
const allowed = () => allowedOf(prefs.get().hideAdult);

let { hideAdult: wasHiding } = prefs.get();
prefs.subscribe(() => {
  const { hideAdult } = prefs.get();
  if (hideAdult === wasHiding) return;
  wasHiding = hideAdult;
  forgetLists('atsumaru');
});

type Poster = {
  image: string;
  mediumImage?: string | null;
  largeImage?: string | null;
};
type Item = Poster & {
  id: string;
  title: string;
  type?: string;
};
export type Chapter = {
  id: string;
  title: string;
  number: number;
  /** Its place among those of the same group, the first one 0 */
  index: number;
  pageCount?: number;
  /** Several groups translate the same chapters */
  scanlationMangaId?: string;
  createdAt: number | string;
};
type Page = {
  id: string;
  title: string;
  englishTitle: string | null;
  otherNames: string[];
  synopsis: string | null;
  type: string;
  status: string | null;
  released: number | null;
  authors: { name: string; type: string }[];
  genres: { name: string }[];
  poster: Poster | null;
  banner: { url: string } | null;
  anilistId: number | string | null;
  chapters: Chapter[];
};
type Found = {
  id: string;
  title: string;
  type?: string;
  status?: string;
  authors?: string[];
  poster?: string;
  posterMedium?: string;
};

async function ask<T>(path: string, query: Record<string, string | number>) {
  const params = new URLSearchParams(
    Object.entries(query).map(([name, value]) => [name, String(value)]),
  );
  const res = await fetch(`${baseURL()}${path}?${params}`);
  if (!res.ok) throw new Error(`Atsumaru answered ${res.status}`);
  return (await res.json()) as T;
}

/** Some are given with their folder and some without */
const fileAt = (path?: string | null) =>
  path ? `${filesURL()}${path.replace(/^\/?(?:static\/)?/, '')}` : '';

/** Groups write what comes after it as they like: "Chapter 161 28.The Strongest" */
const isPlain = (title: string) =>
  /^(?:chapter|episode|ch|ep)(?![a-z])/i.test(title);
const nameParts = (title: string) =>
  title.match(
    /^(?:chapter|episode|ch|ep)\b\.?\s*\d+(?:\.\d+)?(?:\s*[:–-])?\s*(.*)$/i,
  );

/**
 * By number, so that a chapter keeps its place when another group's version
 * takes over: "386", and "prologue-4" beside "4".
 */
export function pathOf({ title, number }: Chapter) {
  const word = isPlain(title) ? '' : title.match(/^[a-z]+/i)?.[0].toLowerCase();
  return word ? `${word}-${number}` : String(number);
}

function toLink(chapter: Chapter): ChapterLink {
  const { title, number, createdAt } = chapter;
  const parts = nameParts(title);
  const name = parts?.[1]?.trim();
  return {
    title: parts ? `${number}${name ? ` - ${name}` : ''}` : title,
    path: pathOf(chapter),
    date: dateOf(new Date(createdAt).toISOString()),
  };
}

const isAmong = (chapter: Chapter) =>
  isPlain(chapter.title) || !Number.isInteger(chapter.number);

/**
 * One of each, newest first: those of the group that has the most, and what
 * only others have in between.
 */
export function oneOfEach(all: Chapter[]): Chapter[] {
  const groups = new Map<string, Map<string, Chapter>>();
  [...all]
    .filter(({ pageCount }) => pageCount !== 0)
    .sort((a, b) => b.index - a.index)
    .forEach((chapter) => {
      const group = chapter.scanlationMangaId ?? '';
      const own = groups.get(group) ?? new Map<string, Chapter>();
      const path = pathOf(chapter);
      if (!own.has(path)) own.set(path, chapter);
      groups.set(group, own);
    });
  const [main, ...others] = [...groups.values()].sort(
    (a, b) => b.size - a.size,
  );
  if (!main) return [];
  const list = [...main.values()];
  const have = new Set(main.keys());
  others.forEach((group) =>
    group.forEach((chapter, path) => {
      if (have.has(path)) return;
      have.add(path);
      // Prologues are numbered on their own, before the first chapter. An
      // afterword is 72.1, so it has its place among the others.
      const plain = isAmong(chapter);
      const at = list.findIndex((other) => {
        const same = isAmong(other) === plain;
        return same ? other.number < chapter.number : plain;
      });
      list.splice(at < 0 ? list.length : at, 0, chapter);
    }),
  );
  return list;
}

/** For the short lists, which mix the groups without saying whose is whose */
export const newestOf = (all: Chapter[]) =>
  [...new Map(all.map((chapter) => [pathOf(chapter), chapter])).values()]
    .sort((a, b) => b.number - a.number)
    .slice(0, 2);

/** Both the list and each chapter that is opened need them. */
const getChapters = (manga: string) =>
  load(`atsumaru chapters:${manga}`, async () => {
    const { chapters } = await ask<{ chapters: Chapter[] }>(
      '/api/manga/allChapters',
      { mangaId: manga },
    );
    return oneOfEach(chapters);
  });

const getPage = async (manga: string) =>
  (await ask<{ mangaPage: Page }>('/api/manga/page', { id: manga })).mangaPage;

/** It is written in Markdown, and ends with who wrote it. */
export const plainText = (text: string | null) =>
  (text ?? '')
    .replace(/^\W*\(?source:.*$/gim, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|\*(?=\S)|(?<=\S)\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const byline = ({ authors }: Page, type: string) =>
  authors
    .filter((person) => person.type === type)
    .map(({ name }) => name)
    .join(', ') || undefined;

function aboutOf(page: Page) {
  const { poster, banner, released, anilistId } = page;
  return {
    title: page.title,
    author: byline(page, 'Author'),
    status: page.status || undefined,
    type: page.type,
    description: plainText(page.synopsis),
    genres: page.genres.map(({ name }) => name),
    pubYear: released ? String(new Date(released).getUTCFullYear()) : undefined,
    bannerURL: fileAt(banner?.url) || undefined,
    largeCoverURL: fileAt(poster?.largeImage ?? poster?.image) || undefined,
    anilistId: Number(anilistId) || undefined,
  };
}

const toEntry = (item: Item): MangaEntry => ({
  title: item.title,
  path: item.id,
  posterUrl: fileAt(item.mediumImage ?? item.image),
  type: item.type,
});

/** What the site's own search has, which is the only one that knows the rating */
const find = async (query: Record<string, string | number>) =>
  (
    await ask<{ hits: { document: Found }[] }>(
      '/collections/manga/documents/search',
      query,
    )
  ).hits.map((hit) => hit.document);

async function getList(
  name: 'popular' | 'recentlyUpdated',
  query: Record<string, string | number>,
) {
  const { items } = await ask<{ items: Item[] }>(`/api/home2/${name}`, {
    ...query,
    mediums: 'Comic',
  });
  if (!items.length) return items;
  // One that isn't found is left out, as nothing is known about it.
  const shown = await find({
    q: '*',
    query_by: 'title',
    per_page: items.length,
    include_fields: 'id',
    filter_by: `id:=[${items.map(({ id }) => id)}] && ${allowed()}`,
  });
  const ids = new Set(shown.map(({ id }) => id));
  return items.filter(({ id }) => ids.has(id));
}

/** Those of them that are for everyone, whatever the settings say */
export async function suitable(ids: string[]) {
  const known = ids.filter((id) => /^\w+$/.test(id));
  if (!known.length) return new Set<string>();
  const shown = await find({
    q: '*',
    query_by: 'title',
    per_page: known.length,
    include_fields: 'id',
    filter_by: `id:=[${known}] && ${allowedOf(true)}`,
  });
  return new Set(shown.map(({ id }) => id));
}

/** What is read the most this week */
export async function getPopular(): Promise<MangaEntry[]> {
  const popular = await getList('popular', {
    offset: 0,
    // Some are left out.
    limit: MAX_PINNED * 2,
    timeframe: 'weekly',
  });
  const items = popular.slice(0, MAX_PINNED);
  return Promise.all(
    items.map(async (item) => {
      const entry = toEntry(item);
      // Without its page there is less to say about it.
      const page = await getPage(item.id).catch(() => null);
      if (!page) return entry;
      return {
        ...entry,
        ...aboutOf(page),
        chapters: newestOf(page.chapters).map(toLink),
      };
    }),
  );
}

/** The list only says what was updated, not with which chapter. */
export async function getLatest(page = 1): Promise<MangaEntry[]> {
  const items = await getList('recentlyUpdated', {
    offset: (page - 1) * PER_PAGE,
    limit: PER_PAGE,
  });
  return Promise.all(
    items.map(async (item) => {
      const newest = await ask<{ chapters: Chapter[] }>('/api/manga/chapters', {
        id: item.id,
        filter: 'all',
        sort: 'desc',
        page: 0,
      }).catch(() => ({ chapters: [] }));
      return {
        ...toEntry(item),
        chapters: newestOf(newest.chapters).map(toLink),
      };
    }),
  );
}

export async function getDetails(manga: string): Promise<MangaDetails> {
  const [page, chapters] = await Promise.all([
    getPage(manga),
    getChapters(manga),
  ]);
  const { poster, englishTitle } = page;
  return {
    ...aboutOf(page),
    altTitle: englishTitle || undefined,
    artist: byline(page, 'Artist'),
    posterURL: fileAt(poster?.mediumImage ?? poster?.image),
    chapters: chapters.map(toLink),
  };
}

export async function getChapter(
  manga: string,
  path: string,
): Promise<ChapterPages> {
  const chapter = (await getChapters(manga)).find(
    // One kept from before may have its old path.
    (item) => pathOf(item) === plainPath(path),
  );
  if (!chapter) throw new Error(`Atsumaru has no chapter ${path} of ${manga}`);
  const { readChapter } = await ask<{
    readChapter: { pages: { image: string; number: number }[] };
  }>('/api/read/chapter', { mangaId: manga, chapterId: chapter.id });
  return {
    title: toLink(chapter).title,
    pages: [...readChapter.pages]
      .sort((a, b) => a.number - b.number)
      .map(({ image }) => fileAt(image)),
  };
}

/** What lists may show, and have to know of it */
const listed = (filter = '') => ({
  include_fields: 'id,title,type,status,authors,poster,posterMedium',
  filter_by: [
    'hidden:!=true && medium:=Comic && chapterCount:>0',
    allowed(),
    filter,
  ]
    .filter(Boolean)
    .join(' && '),
});

const fromFound = (found: Found): MangaEntry => ({
  title: found.title,
  path: found.id,
  posterUrl: fileAt(found.posterMedium ?? found.poster),
  type: found.type,
  status: found.status,
  author: found.authors?.join(', ') || undefined,
});

export async function search(query: string): Promise<MangaEntry[]> {
  const all = await find({
    ...SEARCHED,
    q: query,
    per_page: MAX_FOUND,
    ...listed(),
  });
  return all.map(fromFound);
}

/** What is read the most today */
export const getTrending = async (): Promise<MangaEntry[]> =>
  (
    await getList('popular', {
      offset: 0,
      limit: PER_PAGE,
      timeframe: 'daily',
    })
  ).map(toEntry);

export const getMostRead = async (): Promise<MangaEntry[]> =>
  (
    await find({
      q: '*',
      query_by: 'title',
      per_page: PER_PAGE,
      sort_by: 'views:desc',
      ...listed(),
    })
  ).map(fromFound);

/** `t94` is a tag, `39` a genre. Those that are read the most come first. */
export async function getGenre(genre: string, page = 1): Promise<MangaEntry[]> {
  const isTag = genre.startsWith('t');
  const all = await find({
    q: '*',
    query_by: 'title',
    page,
    per_page: PER_PAGE,
    sort_by: 'views:desc',
    ...listed(`${isTag ? 'tagIds' : 'genreIds'}:=[${genre.replace('t', '')}]`),
  });
  return all.map(fromFound);
}
