import {
  ChapterLink,
  ChapterPages,
  MangaDetails,
  MangaEntry,
} from '../../types';
import { originOf } from '../../lib/addresses';
import { anilistPage } from '../../lib/anilist';
import { forgetLists, load, markIncomplete } from '../../lib/load';
import keepPages from '../../lib/longLists';
import { linesOf, readable } from '../../lib/novelText';
import createSignal from '../../lib/signal';
import {
  ChapterRow,
  chapterLists,
  phoenixForAll,
  prefs,
} from '../../lib/store';
import { dateOf, safeDecode } from '../../lib/text';
import { novelCalled } from '../despair-manga/novels';
import paced, { When } from './paced';

/* In English, and with more than 20,000 novels the largest source of them */

const baseURL = () => `${originOf('novelphoenix')}/`;
const MAX_PINNED = 10;

async function page(address: string, when?: When) {
  const res = await paced(baseURL() + address, when);
  if (!res.ok) throw new Error(`Novel Phoenix answered ${res.status}`);
  return new DOMParser().parseFromString(await res.text(), 'text/html');
}

const textIn = (el: Document | Element | null, selector: string) =>
  el?.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const slugIn = (link: Element | null) =>
  safeDecode(
    link?.getAttribute('href')?.match(/\/novel\/([^/?#]+)/)?.[1] ?? '',
  );

/** Its own addresses have no site in front, and most come with the page */
function pictureIn(img: Element | null) {
  const src = img?.getAttribute('data-src') ?? img?.getAttribute('src');
  return src ? new URL(src, baseURL()).href : '';
}

/* For adults. Lists can leave genres out; what a search finds only has names,
   and some say it in no other place. */

/** Adult and Smut, by their numbers on the site. "Mature" has Reverend Insanity. */
const ADULT_GENRES = ['28', '29'];
const ADULT = /^(?:adult|smut)$/i;
const SAYS_ADULT =
  /\b(?:r-?18|18\+|hentai|ntr|netorare|smut|milfs?|cuck\w*|porn\w*|sex|sexual|erotica?|lust(?:ful)?|impregnat\w*)(?![\w])|18\+/i;

const isForAll = (title: string, genres: string[] = []) =>
  !SAYS_ADULT.test(title) && !genres.some((genre) => ADULT.test(genre));

const shown = (entries: MangaEntry[]) =>
  prefs.get().hideAdult
    ? entries.filter(({ title }) => isForAll(title))
    : entries;

let { hideAdult: wasHiding } = prefs.get();
prefs.subscribe(() => {
  const { hideAdult } = prefs.get();
  if (hideAdult === wasHiding) return;
  wasHiding = hideAdult;
  forgetLists('novelphoenix');
});

/* Chapters. They are numbered from 1 on without a gap, and a chapter's address
   is that number, so how many there are says where all of them are. */

const PER_PAGE = 100;
const NEWEST = 24;

const toLink = ([n, number, name, date]: ChapterRow): ChapterLink => ({
  title: name ? `${number} - ${name}` : number,
  path: `chapter-${n}`,
  date: date ? dateOf(date) : undefined,
});
const bare = (n: number): ChapterRow => [n, String(n), '', ''];

const HOUR = 60 * 60 * 1000;
const LENGTHS: Record<string, number> = {
  second: HOUR / 3600,
  minute: HOUR / 60,
  hour: HOUR,
  day: 24 * HOUR,
  week: 7 * 24 * HOUR,
  month: 30.5 * 24 * HOUR,
  year: 365.25 * 24 * HOUR,
};

/** "3 weeks ago" -> when that was, as lists are kept for a while */
function dayOf(ago: string) {
  const [, n, unit] = ago.match(/^(\d+) ([a-z]+?)s? ago$/) ?? [];
  const length = LENGTHS[unit];
  return length ? new Date(Date.now() - Number(n) * length).toISOString() : '';
}

/**
 * "Chapter 12 - 12: Name", "Chapter 12 Name", "12. Name" -> Name. Some count
 * from 0 on, so the number in it may be another one than the site's.
 */
export function nameOf(title: string, n: number) {
  let name = title.replace(/\s+/g, ' ').trim();
  let before;
  do {
    before = name;
    name = name
      .replace(/^(?:chapter|ch\.?)\s*\d+(?:\.\d+)?(?![\w.])[\s:.–—-]*/i, '')
      .replace(new RegExp(`^${n}(?!\\d)\\s*[:.–—-]\\s*`), '');
  } while (name !== before);
  return name === String(n) ? '' : name;
}

function rowsIn(doc: Document): ChapterRow[] {
  return [...doc.querySelectorAll('.chapter-list a')].flatMap((link) => {
    const n = Number(
      link.getAttribute('href')?.match(/\/chapter-(\d+)\/?$/)?.[1],
    );
    return n
      ? [
          [
            n,
            String(n),
            nameOf(textIn(link, '.chapter-title'), n),
            dayOf(textIn(link, 'time')),
          ] as ChapterRow,
        ]
      : [];
  });
}

/* Lists */

function toEntry(card: Element): MangaEntry {
  const facts = [...card.querySelectorAll('.novel-stats span')].map(
    (el) => el.textContent?.trim() ?? '',
  );
  const find = (pattern: RegExp) =>
    facts.map((fact) => fact.match(pattern)?.[1]).find(Boolean);
  const newest = Number(find(/^(\d+) Chapters?$/) ?? find(/^Ch\. (\d+)/));
  return {
    title: textIn(card, '.novel-title'),
    path: slugIn(card.querySelector('a[href*="/novel/"]')),
    posterUrl: pictureIn(card.querySelector('img')),
    status: textIn(card, '.status') || find(/·\s*(\w+)$/),
    type: 'Novel',
    chapters: newest
      ? [{ ...toLink(bare(newest)), date: find(/^(\d+ \w+ ago)$/) }]
      : undefined,
  };
}

/** Of the first list alone: under what was found are others it suggests. */
const listIn = (doc: Document, selector: string) =>
  [...(doc.querySelector(selector)?.querySelectorAll('.novel-item') ?? [])]
    .map(toEntry)
    .filter(({ path, title }) => path && title);

/** The site's advanced search; it finds nothing when one of these is missing. */
async function list(sort: string, n: number, genre?: string) {
  const query = new URLSearchParams([
    ['ctgcon', 'and'],
    ...(genre ? [['categories[]', genre]] : []),
    ...(prefs.get().hideAdult
      ? ADULT_GENRES.map((id) => ['categories_excluded[]', id])
      : []),
    ['country_id', '-1'],
    ['content_rating', '-1'],
    ['latest_release_date', '-1'],
    ['ratcon', 'min'],
    ['rating', '0'],
    ['status', '-1'],
    ['sort', sort],
    ['chapter_min', '0'],
    ['chapter_max', '15000'],
    ['tagcon', 'and'],
    ['page', String(n)],
  ]);
  return shown(
    listIn(await page(`search-adv?${query}`), '#adv-result .novel-list'),
  );
}

export const getLatest = (n = 1) => list('date', n);
export const getTrending = () => list('monthly-view', 1);
export const getMostRead = () => list('total-view', 1);
export const getGenre = (genre: string, n = 1) => list('total-view', n, genre);

export const search = async (query: string) =>
  shown(
    listIn(
      await page(`search?keyword=${encodeURIComponent(query)}`),
      '.novel-list',
    ),
  );

/* A novel */

type Novel = { count: number; details: MangaDetails };

const getNovel = (path: string, when?: When) =>
  load(`page:novelphoenix/${path}`, async (): Promise<Novel> => {
    const doc = await page(`novel/${encodeURIComponent(path)}`, when);
    const title = textIn(doc, 'h1.novel-title');
    if (!title) throw new Error(`Novel Phoenix has no ${path}`);
    const stats = new Map(
      [...doc.querySelectorAll('.header-stats > span')].map((el) => [
        textIn(el, 'small'),
        textIn(el, 'strong'),
      ]),
    );
    const genres = [
      ...doc.querySelectorAll('.categories a[href*="/genre-"]'),
    ].map((a) => a.textContent?.trim() ?? '');
    const last = textIn(doc, '.chapter-latest-container .latest');
    const count = Number(
      last.match(/^Chapter (\d+)/)?.[1] ??
        stats.get('Chapters')?.replace(/\D/g, ''),
    );
    const since = textIn(doc, '.chapter-latest-container .update');
    const newest = Array.from({ length: Math.min(count, NEWEST) }, (_, i) =>
      bare(count - i),
    );
    if (newest.length) {
      newest[0][2] = nameOf(last, count);
      newest[0][3] = dayOf(since.replace(/^Updated\s*/, ''));
    }
    const about = doc.querySelector('.summary .content');
    about?.querySelector('.expand')?.remove();
    const known = novelCalled([title]);
    const cover = pictureIn(doc.querySelector('.cover img'));
    const own = known?.coverURL ? `${known.coverURL}#${cover}` : cover;
    const fine = isForAll(title, genres);
    if (phoenixForAll.get()[path] !== fine) {
      phoenixForAll.update((all) => ({ ...all, [path]: fine }));
    }
    return {
      count,
      details: {
        title,
        // One that is known without a number isn't on AniList.
        names: known ? undefined : [title],
        anilistId: known?.anilistId,
        anilistURL: anilistPage(
          known?.anilistKind ?? 'manga',
          known?.anilistId,
        ),
        animeId: known?.animeId,
        posterURL: own,
        largeCoverURL: own,
        // Some break off before a dash, in the middle of a sentence.
        description: about
          ? linesOf(about)
              .trim()
              .replace(/\s*\n\s*(?=[–—])/g, ' ')
              .replace(/\s*\n\s*/g, '\n\n')
          : '',
        genres,
        author: textIn(doc, '.author [itemprop="author"]') || undefined,
        status: stats.get('Status'),
        type: 'Novel',
        // All of them take more requests.
        chapters: newest.map(toLink),
      },
    };
  });

export const getDetails = async (path: string) =>
  (await getNovel(path)).details;

/** Those of them that are for everyone, whatever the settings say */
export async function suitable(paths: string[]) {
  const answers = await Promise.all(
    paths.map(async (path) => {
      if (phoenixForAll.get()[path] === undefined) {
        // Left out when it can't be known
        await getNovel(path, 'later').catch(console.error);
      }
      return phoenixForAll.get()[path] === true;
    }),
  );
  return new Set(paths.filter((_, i) => answers[i]));
}

/* All chapters. Popular novels have up to 40 pages of them, which takes half a
   minute here. Only their names are missing until then. */

const KEEP = 30 * 24 * 60 * 60 * 1000;
/** So few are waited for. */
const AT_ONCE = 5;
const SHOWN_EVERY = 8;

/** The novel of which more names are here now, for its page to show them */
export const named = createSignal<{ path: string } | null>(null);

type Known = { at: number; pages: (ChapterRow[] | null)[] };
const known = new Map<string, Known>();
const filling = new Set<string>();
const keyOf = (path: string) => `novelphoenix/${path}`;

const getPart = async (path: string, n: number, when?: When) =>
  rowsIn(
    await page(`novel/${encodeURIComponent(path)}/chapters?page=${n}`, when),
  );

function knownOf(path: string): Known {
  const hit = known.get(path) ?? chapterLists.get()[keyOf(path)];
  // Names seldom change, but they can.
  const fresh = hit && Date.now() - hit.at < KEEP;
  const value = fresh ? hit : { at: Date.now(), pages: [] };
  known.set(path, value);
  return value;
}

/** What is here already stays when one of them fails. */
async function fill(path: string, missing: number[], when: When) {
  const { at, pages } = knownOf(path);
  let arrived = 0;
  await Promise.all(
    missing.map(async (n) => {
      pages[n - 1] = await getPart(path, n, when);
      arrived += 1;
      if (when === 'soon' && arrived % SHOWN_EVERY === 0) named.set({ path });
    }),
  );
  keepPages(
    keyOf(path),
    at,
    pages.map((rows) => rows ?? []),
  );
}

async function fillLater(path: string, missing: number[]) {
  if (filling.has(path)) return;
  filling.add(path);
  try {
    await fill(path, missing, 'soon');
    named.set({ path });
  } catch (error) {
    // They are asked for again when it is opened the next time.
    console.error(error);
  } finally {
    filling.delete(path);
  }
}

/** Newest first. Without the names of some at first, if there are many */
export async function getChapters(path: string): Promise<ChapterLink[]> {
  const { count } = await getNovel(path);
  if (!count) return [];
  const last = Math.ceil(count / PER_PAGE);
  const end = await load(`part:novelphoenix/${path}/${count}`, () =>
    getPart(path, last),
  );
  const isMissing = (n: number) => !knownOf(path).pages[n - 1]?.length;
  const missing = Array.from(
    { length: last - 1 },
    (_, i) => last - 1 - i,
  ).filter(isMissing);
  if (missing.length && missing.length <= AT_ONCE) {
    await fill(path, missing, 'now');
  } else if (missing.length) {
    // The first and the newest ones are seen first.
    fillLater(path, [1, ...missing.filter((n) => n !== 1)]);
  }

  const rows = new Map(
    [
      ...knownOf(path)
        .pages.slice(0, last - 1)
        .flatMap((part) => part ?? []),
      ...end,
    ].map((row) => [row[0], row]),
  );
  const total = Math.max(count, end.at(-1)?.[0] ?? 0);
  const chapters = Array.from({ length: total }, (_, i) =>
    toLink(rows.get(total - i) ?? bare(total - i)),
  );
  return missing.length > AT_ONCE ? markIncomplete(chapters) : chapters;
}

/** With more about them from their own pages */
export async function getPopular(): Promise<MangaEntry[]> {
  const entries = (await list('rank-top', 1)).slice(0, MAX_PINNED);
  const found = await Promise.allSettled(
    entries.map(({ path }) => getNovel(path, 'later')),
  );
  return entries.map((entry, i) => {
    const about = found[i];
    if (about.status === 'rejected') return entry;
    const { posterURL, chapters, ...details } = about.value.details;
    return {
      ...entry,
      ...details,
      posterUrl: posterURL,
      chapters: chapters.slice(0, 2),
    };
  });
}

/* Text */

/** Who translated it, over the first paragraph or under the last */
const CREDITS =
  /^(?:translator|editor|translated by|edited by|tl|proofreader)\s*:/i;
/** Under this much, the pictures are the chapter */
const FEW_LETTERS = 600;

export async function getChapter(
  novel: string,
  path: string,
): Promise<ChapterPages> {
  const doc = await page(
    `novel/${encodeURIComponent(novel)}/${encodeURIComponent(path)}`,
  );
  // Without a number it is the page that says it isn't there.
  const content = doc.querySelector('#content[data-chapter-id]');
  const n = Number(path.match(/^chapter-(\d+)$/)?.[1]);
  if (!content || !n) throw new Error(`Novel Phoenix has no chapter ${path}`);
  const pictures = [...content.querySelectorAll('img')]
    .map(pictureIn)
    .filter((url) => url && !url.startsWith('data:'));
  const { name, text } = readable(linesOf(content));
  const heading = nameOf(textIn(doc, '.chapter-title'), n) || name || '';
  while (
    text.length > 1 &&
    (CREDITS.test(text[0]) || (heading && text[0] === heading))
  ) {
    text.shift();
  }
  const { title } = toLink([n, String(n), heading, '']);
  if (pictures.length && text.join('').length < FEW_LETTERS) {
    return { title, pages: [...new Set(pictures)] };
  }
  return { title, pages: [], text };
}
