import {
  ChapterLink,
  ChapterPages,
  MangaDetails,
  MangaEntry,
  MangaInfo,
} from '../../types';
import { originOf } from '../../lib/addresses';

const baseURL = () => `${originOf('3asq')}/`;
const MAX_RANKED = 24;
const parser = new DOMParser();
const parseHTML = (html: string) => parser.parseFromString(html, 'text/html');

const text = (el?: Element | null) => el?.textContent?.trim() || '';
// Rows the site has nothing for are filled with a dash.
const orEmpty = (value: string) => (/[\p{L}\p{N}]/u.test(value) ? value : '');
const lastSegment = (url?: string | null) =>
  (url || '').split('/').filter(Boolean).pop() || '';

// The site lazy-loads images: the real URL is in data-src, while src is either
// missing or a placeholder.
const getImageURL = (img?: Element | null) =>
  (img?.getAttribute('data-src') || img?.getAttribute('src') || '').trim();

/** The smallest version of a cover that is still sharp at `width` pixels */
function getCoverURL(scope: Element, width: number) {
  const candidates = Array.from(scope.querySelectorAll('source, img'))
    .flatMap((el) =>
      (el.getAttribute('data-srcset') || el.getAttribute('srcset') || '').split(
        ', ',
      ),
    )
    .map((candidate) => candidate.trim().split(/\s+/))
    .filter((parts) => parts.length === 2)
    .map(([url, size]) => ({ url, width: parseInt(size, 10) }))
    // Some originals are listed too, thousands of pixels wide.
    .filter((c) => c.width <= 1200)
    .sort((a, b) => a.width - b.width);
  const best =
    candidates.find((c) => c.width >= width) ||
    candidates[candidates.length - 1];
  return best?.url || getImageURL(scope.querySelector('img'));
}

function getChapterLinks(scope: Element): ChapterLink[] {
  return Array.from(scope.querySelectorAll('.chapter-item')).flatMap((item) => {
    const date = text(item.querySelector('.timediff'));
    return Array.from(item.querySelectorAll('.chapter a')).map((a) => ({
      title: text(a),
      path: lastSegment(a.getAttribute('href')),
      date: date || undefined,
    }));
  });
}

async function fetchPage(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} responded with ${res.status}`);
  return parseHTML(await res.text());
}

const entriesIn = (doc: Document): MangaEntry[] =>
  Array.from(doc.querySelectorAll('.page-item-detail.manga'))
    .map((e) => {
      const link = e.querySelector('.item-thumb a');
      return {
        title: link?.getAttribute('title') || '',
        path: lastSegment(link?.getAttribute('href')),
        posterUrl: link ? getCoverURL(link, 350) : '',
        chapters: getChapterLinks(e),
      };
    })
    .filter((entry) => entry.title && entry.path && entry.posterUrl);

export const getEntries3asq = async (page = 1) =>
  entriesIn(await fetchPage(`${baseURL()}page/${page}`));

/** Those that are read the most come first. */
export async function getGenre(genre: string, page = 1): Promise<MangaEntry[]> {
  const address = `${baseURL()}manga-genre/${encodeURIComponent(genre)}/`;
  const res = await fetch(`${address}page/${page}/?m_orderby=views`);
  // Past the last page
  if (res.status === 404 && page > 1) return [];
  if (!res.ok) throw new Error(`${address} responded with ${res.status}`);
  return entriesIn(parseHTML(await res.text()));
}

const ranking = (order: string) => async () =>
  entriesIn(await fetchPage(`${baseURL()}manga/?m_orderby=${order}`)).slice(
    0,
    MAX_RANKED,
  );
export const getTrending = ranking('trending');
export const getPopular = ranking('views');

export async function getPinnedEntries(): Promise<MangaEntry[]> {
  const doc = await fetchPage(baseURL());
  return Array.from(doc.querySelectorAll('.slider__item .item__wrap'))
    .map((item) => {
      const link = item.querySelector('.post-title a');
      const thumb = item.querySelector('.slider__thumb_item');
      return {
        title: text(link),
        path: lastSegment(link?.getAttribute('href')),
        posterUrl: thumb ? getCoverURL(thumb, 480) : '',
        largeCoverURL: thumb ? getCoverURL(thumb, 1000) : undefined,
        chapters: getChapterLinks(item),
      };
    })
    .filter((entry) => entry.title && entry.path && entry.posterUrl);
}

async function fetchChaptersPage(manga: string, page: number) {
  const res = await fetch(
    `${baseURL()}manga/${manga}/ajax/chapters/?t=${page}`,
    {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    },
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch chapters page ${page}: ${res.status}`);
  }
  return parseHTML(await res.text());
}

async function getChapters(manga: string): Promise<ChapterLink[]> {
  const firstPage = await fetchChaptersPage(manga, 1);
  const pageNumbers = Array.from(
    firstPage.querySelectorAll('.pagination a[data-page]'),
  ).map((a) => Number(a.getAttribute('data-page')) || 1);
  const lastPage = Math.max(1, ...pageNumbers);
  const otherPages = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      fetchChaptersPage(manga, i + 2),
    ),
  );

  return [firstPage, ...otherPages]
    .flatMap((doc) => Array.from(doc.querySelectorAll('.wp-manga-chapter')))
    .map((item) => {
      const link = item.querySelector(':scope > a');
      return {
        title: text(link),
        path: lastSegment(link?.getAttribute('href')),
        date:
          text(
            item.querySelector(
              '.chapter-release-date .timediff, .chapter-release-date i',
            ),
          ) || undefined,
      };
    })
    .filter((chapter) => chapter.title && chapter.path);
}

export async function getInfo3asq(manga: string): Promise<MangaInfo> {
  const doc = await fetchPage(`${baseURL()}manga/${manga}/`);

  // Rows without a class of their own are only told apart by their heading.
  const row = (heading: string) =>
    orEmpty(
      text(
        Array.from(doc.querySelectorAll('.post-content_item'))
          .find((item) => text(item.querySelector('h5')) === heading)
          ?.querySelector('.summary-content'),
      ),
    );

  const cover = doc.querySelector('.tab-summary .summary_image');

  return {
    title: text(doc.querySelector('.post-title h1')),
    altTitle: row('أسماء أخرى'),
    posterURL: cover ? getCoverURL(cover, 480) : '',
    largeCoverURL: cover ? getCoverURL(cover, 1000) : undefined,
    description: text(doc.querySelector('.manga-excerpt')),
    author: orEmpty(text(doc.querySelector('.author-content a'))),
    artist: orEmpty(text(doc.querySelector('.artist-content a'))),
    status: row('الحالة'),
    pubYear: row('سنة الإصدار'),
    // "100%" and "3asq" are the site's own bookkeeping tags.
    genres: Array.from(doc.querySelectorAll('.genres-content a'))
      .map(text)
      .filter((genre) => genre && genre !== '100%' && genre !== '3asq'),
  };
}

export async function getDetails3asq(manga: string): Promise<MangaDetails> {
  const [info, chapters] = await Promise.all([
    getInfo3asq(manga),
    getChapters(manga),
  ]);
  return { ...info, chapters };
}

export async function getChapter(
  manga: string,
  chapter: string,
): Promise<ChapterPages> {
  const doc = await fetchPage(`${baseURL()}manga/${manga}/${chapter}/`);
  return {
    title: text(doc.querySelector('li.active')),
    pages: Array.from(doc.querySelectorAll('.page-break img'))
      .map(getImageURL)
      .filter(Boolean),
  };
}

export async function getResults(query: string): Promise<MangaEntry[]> {
  const doc = await fetchPage(
    `${baseURL()}?s=${encodeURIComponent(query)}&post_type=wp-manga`,
  );
  return Array.from(doc.querySelectorAll('.c-tabs-item__content'))
    .map((item) => {
      const link = item.querySelector('.post-title a[href*="/manga/"]');
      const thumb = item.querySelector('.tab-thumb');
      const latest = item.querySelector('.latest-chap .chapter a');
      return {
        title: text(link),
        path: lastSegment(link?.getAttribute('href')),
        posterUrl: thumb ? getCoverURL(thumb, 350) : '',
        author: text(item.querySelector('.mg_author .summary-content')),
        status: text(item.querySelector('.mg_status .summary-content')),
        chapters: latest
          ? [
              {
                title: text(latest),
                path: lastSegment(latest.getAttribute('href')),
              },
            ]
          : [],
      };
    })
    .filter((entry) => entry.title && entry.path);
}
