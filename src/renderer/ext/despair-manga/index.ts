import { anilistPage } from '../../lib/anilist';
import {
  ChapterLink,
  ChapterPages,
  MangaDetails,
  MangaEntry,
} from '../../types';
import { englishGenre } from '../../lib/english';
import { readable } from '../../lib/novelText';
import { dateOf } from '../../lib/text';
import { KnownNovel, knownNovel } from './novels';
import { originOf } from '../../lib/addresses';

const baseURL = () => originOf('despair');
/** Not a secret: the site gives it to every visitor who isn't logged in */
const VISITOR_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzkwMzczMDE4LCJleHAiOjE5NDgwNTMwMTh9.xYgAlC_9SuUCdzdff6wBYGWzYFmAI9apP_mk4DCPaVI';

const KEEP_CATALOGUE = 10 * 60 * 1000;
const PER_PAGE = 24;
const MAX_PINNED = 10;

/** The site sends each table as column names and rows of values */
type Table = { c: string[]; r: unknown[][] };

type Work = {
  id: string;
  slug: string | null;
  /** Novels have none */
  type?: string;
  title_ar: string;
  title_en: string;
  cover_url: string;
  genres: string[] | null;
  synopsis: string | null;
  status: string | null;
  author_or_studio: string | null;
  release_year: number | null;
  views_count: number;
  search_tags?: string[] | null;
  hidden?: boolean;
};

type Chapter = {
  id: string;
  work_id: string;
  chapter_number: number;
  title: string | null;
  created_at: string;
  publish_at: string | null;
  /** Scans of a printed book instead of text; they can't be shown yet */
  is_raw_pdf?: boolean;
};

type Series = Work & {
  path: string;
  /** Newest first */
  chapters: Chapter[];
  updatedAt: number;
  known?: KnownNovel;
};

const rowsOf = <T>({ c, r }: Table) =>
  r.map((row) => Object.fromEntries(c.map((name, i) => [name, row[i]])) as T);

/**
 * A few chapters still carry a price in the data, but the site opens them for
 * everyone, so only the ones scheduled for later are left out.
 */
const isOut = ({ publish_at: date }: Chapter) =>
  !date || Date.parse(date) <= Date.now();

type Shelf = 'manga' | 'novels';

function seriesOf(works: Table, all: Table): Series[] {
  // By number, because some chapters were uploaded twice.
  const byWork = new Map<string, Map<number, Chapter>>();
  rowsOf<Chapter>(all)
    .filter((chapter) => isOut(chapter) && !chapter.is_raw_pdf)
    .forEach((chapter) => {
      const chapters = byWork.get(chapter.work_id) ?? new Map();
      if (!chapters.has(chapter.chapter_number)) {
        chapters.set(chapter.chapter_number, chapter);
      }
      byWork.set(chapter.work_id, chapters);
    });

  return rowsOf<Work>(works)
    .filter((work) => !work.hidden && byWork.has(work.id))
    .map((work) => {
      const chapters = [...byWork.get(work.id)!.values()].sort(
        (a, b) => b.chapter_number - a.chapter_number,
      );
      return {
        ...work,
        known: work.type ? undefined : knownNovel(work),
        path: work.slug || work.id,
        chapters,
        updatedAt: Math.max(...chapters.map((c) => Date.parse(c.created_at))),
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

async function fetchCatalogue(): Promise<Record<Shelf, Series[]>> {
  const res = await fetch(`${baseURL()}/api/cache/media-tables?fmt=col`);
  if (!res.ok) throw new Error(`Despair answered ${res.status}`);
  const tables: Record<
    'manga' | 'chapters' | 'novels' | 'novelChapters',
    Table
  > = await res.json();
  return {
    manga: seriesOf(tables.manga, tables.chapters),
    novels: seriesOf(tables.novels, tables.novelChapters),
  };
}

let saved:
  | { at: number; catalogue: Promise<Record<Shelf, Series[]>> }
  | undefined;

/** Everything on the site comes in one answer, so every screen shares it */
function getCatalogue() {
  if (saved && Date.now() - saved.at < KEEP_CATALOGUE) return saved.catalogue;
  const request = { at: Date.now(), catalogue: fetchCatalogue() };
  saved = request;
  request.catalogue.catch(() => {
    if (saved === request) saved = undefined;
  });
  return request.catalogue;
}

async function getSeries(shelf: Shelf, path: string) {
  const series = (await getCatalogue())[shelf].find(
    (item) => item.path === path || item.id === path,
  );
  if (!series) throw new Error(`Despair has no ${path}`);
  return series;
}

/** Titles repeat the series' name; only a name of the chapter's own is kept */
function toLink(chapter: Chapter) {
  const { chapter_number: number, title } = chapter;
  const name = title?.match(
    /(?:الفصل|chapter)\s*[\d.]+\s*[:–-]\s*(\S.*)$/i,
  )?.[1];
  const link: ChapterLink = {
    title: name ? `${number} - ${name}` : String(number),
    path: String(number),
    date: dateOf(chapter.created_at),
  };
  return link;
}

/**
 * Originals are up to 4 MB, so ask for a smaller copy. The site makes them 256,
 * 384, 512 or 768 wide.
 */
const coverOf = ({ cover_url: url, known }: Series, width: 384 | 512 | 768) => {
  const own = url.includes('/storage/v1/object/public/')
    ? `${url}${url.includes('?') ? '&' : '?'}width=${width}`
    : url;
  // `Cover` falls back to what is after the `#`.
  return known?.coverURL ? `${known.coverURL}#${own}` : own;
};

const typeOf = ({ type }: Series) => {
  if (!type) return 'Novel';
  return type === 'manhwa' ? 'Manhwa' : 'Manga';
};

const titleOf = (series: Series) =>
  series.known?.title || series.title_en || series.title_ar;

/** Many novels have a text of the site's own there: "the translators" */
const authorOf = ({ known, author_or_studio: author }: Series) =>
  known?.author ||
  (author?.startsWith('فرق الترجمة') ? '' : author) ||
  undefined;

const toEntry = (series: Series): MangaEntry => ({
  title: titleOf(series),
  path: series.path,
  posterUrl: coverOf(series, 384),
  chapters: series.chapters.slice(0, 2).map(toLink),
  author: authorOf(series),
  status: series.status || undefined,
  type: typeOf(series),
  anilistId: series.known?.anilistId,
  animeId: series.known?.animeId,
});

async function popular(shelf: Shelf): Promise<MangaEntry[]> {
  return [...(await getCatalogue())[shelf]]
    .sort((a, b) => b.views_count - a.views_count)
    .slice(0, MAX_PINNED)
    .map((series) => ({
      ...toEntry(series),
      posterUrl: coverOf(series, 512),
      largeCoverURL: coverOf(series, 768),
      description: series.synopsis || undefined,
      genres: series.genres ?? undefined,
    }));
}

const mostRead = async (shelf: Shelf): Promise<MangaEntry[]> =>
  [...(await getCatalogue())[shelf]]
    .sort((a, b) => b.views_count - a.views_count)
    .slice(0, PER_PAGE)
    .map(toEntry);

const latest = async (shelf: Shelf, page: number): Promise<MangaEntry[]> =>
  (await getCatalogue())[shelf]
    .slice((page - 1) * PER_PAGE, page * PER_PAGE)
    .map(toEntry);

/** `genre` is what it is called in English. */
const inGenre = async (
  shelf: Shelf,
  genre: string,
  page: number,
): Promise<MangaEntry[]> =>
  (await getCatalogue())[shelf]
    .filter(({ genres }) => genres?.some((one) => englishGenre(one) === genre))
    .sort((a, b) => b.views_count - a.views_count)
    .slice((page - 1) * PER_PAGE, page * PER_PAGE)
    .map(toEntry);

async function details(shelf: Shelf, path: string): Promise<MangaDetails> {
  const series = await getSeries(shelf, path);
  return {
    title: titleOf(series),
    // Under the English one, the title it has on its cover
    altTitle:
      shelf === 'novels' && titleOf(series) !== series.title_ar
        ? series.title_ar
        : undefined,
    posterURL: coverOf(series, 512),
    largeCoverURL: coverOf(series, 768),
    description: series.synopsis || '',
    genres: series.genres ?? [],
    type: typeOf(series),
    author: authorOf(series),
    status: series.status || undefined,
    pubYear: series.release_year ? String(series.release_year) : undefined,
    anilistId: series.known?.anilistId,
    anilistURL: anilistPage(
      series.known?.anilistKind ?? 'manga',
      series.known?.anilistId,
    ),
    animeId: series.known?.animeId,
    chapters: series.chapters.map(toLink),
  };
}

/** Progress saved before the site was rebuilt has paths like `name-chapter-51-2` */
function numberIn(path: string) {
  const old =
    path.match(/chapter-(\d+)(?:-(\d+))?$/) ?? path.match(/(\d+(?:\.\d+)?)$/);
  if (!old) return NaN;
  return Number(old[2] ? `${old[1]}.${old[2]}` : old[1]);
}

async function find(shelf: Shelf, work: string, path: string) {
  const { chapters } = await getSeries(shelf, work);
  const number = numberIn(path);
  const chapter = chapters.find((item) => item.chapter_number === number);
  if (!chapter) throw new Error(`Despair has no chapter ${path} of ${work}`);
  return chapter;
}

/** What the catalogue leaves out of a chapter: its pages or its text */
async function ask<T>(table: string, column: string, { id }: Chapter) {
  const res = await fetch(
    `${baseURL()}/supabase-api/rest/v1/${table}?select=${column}&id=eq.${encodeURIComponent(id)}`,
    { headers: { apikey: VISITOR_KEY } },
  );
  if (!res.ok) throw new Error(`Despair answered ${res.status}`);
  const [row]: Record<string, T | null>[] = await res.json();
  return row?.[column];
}

export async function getChapter(
  manga: string,
  path: string,
): Promise<ChapterPages> {
  const chapter = await find('manga', manga, path);
  const pages = await ask<string[]>('chapters', 'pages', chapter);
  return { title: toLink(chapter).title, pages: pages ?? [] };
}

export async function getNovelChapter(
  novel: string,
  path: string,
): Promise<ChapterPages> {
  const chapter = await find('novels', novel, path);
  const content = await ask<string>('novel_chapters', 'content', chapter);
  const { name, text } = readable(content ?? '');
  const { title } = toLink(chapter);
  return {
    // Most are only named in the text itself.
    title:
      name && title === toLink({ ...chapter, title: null }).title
        ? `${title} - ${name}`
        : title,
    pages: [],
    text,
  };
}

/** "One-Punch Man" also finds "One Punch Man", and "SPY x FAMILY" "SPY×FAMILY" */
const plain = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}'’‘]/gu, '')
    .replace(/×/g, ' x ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

async function search(shelf: Shelf, query: string): Promise<MangaEntry[]> {
  const words = plain(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return (await getCatalogue())[shelf]
    .filter((series) => {
      const text = plain(
        [
          titleOf(series),
          series.title_en,
          series.title_ar,
          series.path.replace(/-/g, ' '),
          ...(series.search_tags ?? []),
        ].join(' '),
      );
      return words.every((word) => text.includes(word));
    })
    .map(toEntry);
}

export const getPinnedEntries = () => popular('manga');
export const getLatestUpdates = (page = 1) => latest('manga', page);
export const getMostRead = () => mostRead('manga');
export const getMostReadNovels = () => mostRead('novels');
export const getGenre = (genre: string, page = 1) =>
  inGenre('manga', genre, page);
export const getDetailsDespair = (path: string) => details('manga', path);
export const getSearchResults = (query: string) => search('manga', query);

export const getPopularNovels = () => popular('novels');
export const getLatestNovels = (page = 1) => latest('novels', page);
export const getGenreOfNovels = (genre: string, page = 1) =>
  inGenre('novels', genre, page);
export const getNovel = (path: string) => details('novels', path);
export const searchNovels = (query: string) => search('novels', query);
