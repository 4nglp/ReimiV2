import {
  ChapterLink,
  ChapterPages,
  MangaDetails,
  MangaEntry,
} from '../../types';

const baseURL = 'https://despair-world.com';
/** Not a secret: the site gives it to every visitor who isn't logged in */
const VISITOR_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzkwMzczMDE4LCJleHAiOjE5NDgwNTMwMTh9.xYgAlC_9SuUCdzdff6wBYGWzYFmAI9apP_mk4DCPaVI';

const KEEP_CATALOGUE = 10 * 60 * 1000;
const PER_PAGE = 24;
const MAX_PINNED = 10;
const MINUTE = 60 * 1000;

/** The site sends each table as column names and rows of values */
type Table = { c: string[]; r: unknown[][] };

type Work = {
  id: string;
  slug: string | null;
  type: string;
  title_ar: string;
  title_en: string;
  cover_url: string;
  genres: string[] | null;
  synopsis: string | null;
  status: string | null;
  author_or_studio: string | null;
  release_year: number | null;
  views_count: number;
  search_tags: string[] | null;
  hidden?: boolean;
};

type Chapter = {
  id: string;
  work_id: string;
  chapter_number: number;
  title: string | null;
  created_at: string;
  publish_at: string | null;
};

type Series = Work & {
  path: string;
  /** Newest first */
  chapters: Chapter[];
  updatedAt: number;
};

const rowsOf = <T>({ c, r }: Table) =>
  r.map((row) => Object.fromEntries(c.map((name, i) => [name, row[i]])) as T);

/**
 * A few chapters still carry a price in the data, but the site opens them for
 * everyone, so only the ones scheduled for later are left out.
 */
const isOut = ({ publish_at: date }: Chapter) =>
  !date || Date.parse(date) <= Date.now();

async function fetchCatalogue(): Promise<Series[]> {
  const res = await fetch(`${baseURL}/api/cache/media-tables?fmt=col`);
  if (!res.ok) throw new Error(`Despair answered ${res.status}`);
  const tables: { manga: Table; chapters: Table } = await res.json();

  // By number, because some chapters were uploaded twice.
  const byWork = new Map<string, Map<number, Chapter>>();
  rowsOf<Chapter>(tables.chapters)
    .filter(isOut)
    .forEach((chapter) => {
      const chapters = byWork.get(chapter.work_id) ?? new Map();
      if (!chapters.has(chapter.chapter_number)) {
        chapters.set(chapter.chapter_number, chapter);
      }
      byWork.set(chapter.work_id, chapters);
    });

  return rowsOf<Work>(tables.manga)
    .filter((work) => !work.hidden && byWork.has(work.id))
    .map((work) => {
      const chapters = [...byWork.get(work.id)!.values()].sort(
        (a, b) => b.chapter_number - a.chapter_number,
      );
      return {
        ...work,
        path: work.slug || work.id,
        chapters,
        updatedAt: Math.max(...chapters.map((c) => Date.parse(c.created_at))),
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

let saved: { at: number; catalogue: Promise<Series[]> } | undefined;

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

async function getSeries(path: string) {
  const series = (await getCatalogue()).find(
    (item) => item.path === path || item.id === path,
  );
  if (!series) throw new Error(`Despair has no ${path}`);
  return series;
}

function dateOf(createdAt: string) {
  const minutes = Math.floor((Date.now() - Date.parse(createdAt)) / MINUTE);
  const ago = (n: number, unit: string) =>
    `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (minutes < 60) return ago(Math.max(1, minutes), 'minute');
  if (minutes < 24 * 60) return ago(Math.floor(minutes / 60), 'hour');
  return new Date(createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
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
const coverOf = ({ cover_url: url }: Series, width: 384 | 512 | 768) =>
  url.includes('/storage/v1/object/public/')
    ? `${url}${url.includes('?') ? '&' : '?'}width=${width}`
    : url;

const typeOf = ({ type }: Series) => (type === 'manhwa' ? 'Manhwa' : 'Manga');

const titleOf = (series: Series) => series.title_en || series.title_ar;

const toEntry = (series: Series): MangaEntry => ({
  title: titleOf(series),
  path: series.path,
  posterUrl: coverOf(series, 384),
  chapters: series.chapters.slice(0, 2).map(toLink),
  author: series.author_or_studio || undefined,
  status: series.status || undefined,
  type: typeOf(series),
});

export async function getPinnedEntries(): Promise<MangaEntry[]> {
  return [...(await getCatalogue())]
    .sort((a, b) => b.views_count - a.views_count)
    .slice(0, MAX_PINNED)
    .map((series) => ({
      ...toEntry(series),
      posterUrl: coverOf(series, 512),
      largeCoverURL: coverOf(series, 768),
      description: series.synopsis || undefined,
    }));
}

export async function getLatestUpdates(page = 1): Promise<MangaEntry[]> {
  return (await getCatalogue())
    .slice((page - 1) * PER_PAGE, page * PER_PAGE)
    .map(toEntry);
}

export async function getDetailsDespair(path: string): Promise<MangaDetails> {
  const series = await getSeries(path);
  return {
    title: titleOf(series),
    posterURL: coverOf(series, 512),
    largeCoverURL: coverOf(series, 768),
    description: series.synopsis || '',
    genres: series.genres ?? [],
    type: typeOf(series),
    author: series.author_or_studio || undefined,
    status: series.status || undefined,
    pubYear: series.release_year ? String(series.release_year) : undefined,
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

export async function getChapter(
  manga: string,
  path: string,
): Promise<ChapterPages> {
  const { chapters } = await getSeries(manga);
  const number = numberIn(path);
  const chapter = chapters.find((item) => item.chapter_number === number);
  if (!chapter) throw new Error(`Despair has no chapter ${path} of ${manga}`);

  const res = await fetch(
    `${baseURL}/supabase-api/rest/v1/chapters?select=pages&id=eq.${encodeURIComponent(chapter.id)}`,
    { headers: { apikey: VISITOR_KEY } },
  );
  if (!res.ok) throw new Error(`Despair answered ${res.status}`);
  const [row]: { pages: string[] | null }[] = await res.json();
  return { title: toLink(chapter).title, pages: row?.pages ?? [] };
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

export async function getSearchResults(query: string): Promise<MangaEntry[]> {
  const words = plain(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return (await getCatalogue())
    .filter((series) => {
      const text = plain(
        [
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
