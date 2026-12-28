import {
  ChapterLink,
  ChapterPages,
  MangaDetails,
  MangaEntry,
} from '../../types';
import { anilistPage } from '../../lib/anilist';
import { load } from '../../lib/load';
import { readable } from '../../lib/novelText';
import { ChapterRow, chapterLists } from '../../lib/store';
import { dateOf, safeDecode } from '../../lib/text';
import { novelCalled } from '../despair-manga/novels';
import { originOf } from '../../lib/addresses';

const baseURL = () => `${originOf('kolnovel')}/`;
const MAX_PINNED = 10;

async function documentIn(res: Response) {
  if (!res.ok) throw new Error(`Kolnovel answered ${res.status}`);
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  // Links and pictures are read as if the page were open.
  doc.head.prepend(
    Object.assign(doc.createElement('base'), { href: res.url || baseURL() }),
  );
  return doc;
}

const page = async (address: string) =>
  documentIn(await fetch(baseURL() + address));

const textIn = (el: Document | Element | null, selector: string) =>
  el?.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const slugIn = (link: Element | null) =>
  safeDecode(
    link?.getAttribute('href')?.match(/\/series\/([^/?#]+)/)?.[1] ?? '',
  );

/** The smallest one that is wide enough; the site keeps each in a few sizes */
function pictureIn(img: Element | null, width: number) {
  if (!img) return '';
  const sizes = [
    ...(img.getAttribute('srcset') ?? '').matchAll(/(\S+)\s+(\d+)w/g),
  ]
    .map(([, url, wide]) => ({ url, wide: Number(wide) }))
    .sort((a, b) => a.wide - b.wide);
  const best = sizes.find(({ wide }) => wide >= width) ?? sizes.pop();
  return best?.url ?? img.getAttribute('src') ?? '';
}

/** Some are "Word^word^كول", with a mark for each space and the site's name */
export const tidyTitle = (title: string) => {
  const plain = title.replace(/&#0?38;/g, '&').trim();
  const spaced = /\s/.test(plain) ? plain : plain.replace(/[\^%&_-]+/g, ' ');
  return spaced.replace(/\s+كول$/, '').trim() || plain;
};

const LINK = '[data-kol-series-title-source]';

function toEntry(card: Element): MangaEntry {
  const link = card.querySelector(LINK);
  return {
    title: tidyTitle(link?.textContent ?? ''),
    path: slugIn(link),
    posterUrl: pictureIn(card.querySelector('img'), 384),
    status: textIn(card, '.kol-series-archive__status') || undefined,
    type: 'Novel',
  };
}

const listIn = (doc: Document) =>
  [...doc.querySelectorAll('.kol-series-archive__item')].map(toEntry);

const list = async (address: string) => listIn(await page(address));

export const getLatest = (n = 1) => list(`series/?order=update&paged=${n}`);

/** Those that have any of them */
export async function getGenre(genres: string[], n = 1) {
  const query = new URLSearchParams([
    ['order', 'update'],
    ['paged', String(n)],
    ...genres.map((genre) => ['genre[]', genre]),
  ]);
  const res = await fetch(`${baseURL()}series/?${query}`);
  // Past the last page
  if (res.status === 404 && n > 1) return [];
  return listIn(await documentIn(res));
}

export const search = (query: string) =>
  list(`?post_type=series&s=${encodeURIComponent(query)}`);

/* Chapters */

/** Without "Chapter 12:" and the like in front, which the number says already */
function nameOf(title: string, number: string) {
  const name = title
    .replace(/^(?:ا?لفصل|فصل|chapter)\s*[\d.]+\s*[:.–—-]*\s*/i, '')
    .trim();
  // "Legend of the Great Sage 12"
  const onlyNumbered =
    name === number || /^[A-Za-z][A-Za-z\s'’:,-]*\s\d[\d.]*$/.test(name);
  return onlyNumbered ? '' : name;
}

const labelOf = (number: string, title: string) => {
  const name = nameOf(title, number);
  if (!number) return name || title;
  return name ? `${number} - ${name}` : number;
};

/**
 * By its number on the site, which opens it too: the addresses have letters in
 * them that the site can change.
 */
const toLink = ([id, number, title, date]: ChapterRow): ChapterLink => ({
  title: labelOf(number, title),
  path: String(id),
  date: date && dateOf(date),
});

const rowsIn = (el: Document | Element) =>
  [...el.querySelectorAll('[data-kol-chapter-row]')].map(
    (row): ChapterRow => [
      Number(row.getAttribute('data-chapter-id')),
      row
        .querySelector('[data-kol-chapter-number]')
        ?.getAttribute('data-kol-chapter-number') ?? '',
      textIn(row, '[data-kol-chapter-title]'),
      row.querySelector('time')?.getAttribute('datetime') ?? '',
    ],
  );

/**
 * "나 혼자만 레벨업 , Solo Leveling" -> Solo Leveling. Of several, what they make
 * together comes second: "Mushoku Tensei , Jobless Reincarnation" is one name.
 */
export function latinNames(line: string) {
  const names = line
    .split(/\s*[,،|]\s*/)
    .filter((name) => /[A-Za-z]/.test(name) && !/[\u0600-\u06ff]/.test(name));
  return names.length > 1
    ? [names[0], names.join(', '), ...names.slice(1)]
    : names;
}

/** Popular ones that have only an Arabic name on the site */
const named: Record<string, string> = {
  'البداية بعد النهاية': 'The Beginning After the End',
  'الإمبراطور الشيطاني': 'Magic Emperor',
};

/** What a novel's page says, and what its list of chapters is asked for with */
type Novel = {
  id: string;
  key: string;
  details: MangaDetails;
};

const getNovel = (path: string) =>
  load(`page:kolnovel/${path}`, async (): Promise<Novel> => {
    const doc = await page(`series/${encodeURIComponent(path)}/`);
    const index = doc.querySelector('[data-kol-chapter-index]');
    const arabic = tidyTitle(textIn(doc, '.kol-series-dossier__title'));
    if (!index || !arabic) throw new Error(`Kolnovel has no ${path}`);
    const names = named[arabic]
      ? [named[arabic]]
      : latinNames(textIn(doc, '.kol-series-dossier__alt-title'));
    const known = novelCalled(names);
    const own = (url: string) =>
      // `Cover` falls back to what is after the `#`.
      known?.coverURL ? `${known.coverURL}#${url}` : url;
    const facts = new Map(
      [...doc.querySelectorAll('.kol-series-dossier__ledger > div')].map(
        (fact) => [textIn(fact, 'dt'), textIn(fact, 'dd')],
      ),
    );
    const cover = doc.querySelector('.kol-series-dossier__cover img');
    return {
      id: index.getAttribute('data-kol-series-id') ?? '',
      key: index.getAttribute('data-kol-volume-nonce') ?? '',
      details: {
        title: known?.title ?? names[0] ?? arabic,
        altTitle: names.length ? arabic : undefined,
        // One that is known without a number isn't on AniList.
        names: known ? undefined : names,
        anilistId: known?.anilistId,
        anilistURL: anilistPage(
          known?.anilistKind ?? 'manga',
          known?.anilistId,
        ),
        animeId: known?.animeId,
        posterURL: own(pictureIn(cover, 512)),
        largeCoverURL: own(pictureIn(cover, 768)),
        description: [...doc.querySelectorAll('[data-kol-synopsis-body] p')]
          .map((p) => p.textContent?.trim())
          .filter(Boolean)
          .join('\n\n'),
        genres: [...doc.querySelectorAll('.kol-series-dossier__genres a')].map(
          (a) => a.textContent?.trim() ?? '',
        ),
        author: textIn(doc, '.kol-series-dossier__byline a') || undefined,
        status: facts.get('الحالة'),
        pubYear: facts.get('صدر في')?.match(/\d{4}/)?.[0],
        type: 'Novel',
        // The newest ones; all of them take more requests.
        chapters: rowsIn(index).map(toLink),
      },
    };
  });

export const getDetails = async (path: string) =>
  (await getNovel(path)).details;

type Part = { rows: ChapterRow[]; pages: number; total: number };

/** As the site's own page asks for the rest of its list */
async function part(
  { id, key }: Novel,
  n: number,
  again = true,
): Promise<Part> {
  const query = new URLSearchParams({
    action: 'kol_series_volume_chapters',
    nonce: key,
    series_id: id,
    volume: '__kol_all__',
    page: String(n),
    anchor_id: '0',
    search: '',
    order: 'oldest',
    translators: '0',
  });
  try {
    const res = await fetch(`${baseURL()}wp-admin/admin-ajax.php?${query}`);
    if (!res.ok) throw new Error(`Kolnovel answered ${res.status}`);
    const { success, data } = await res.json();
    if (!success || data.page !== n) {
      throw new Error(`Kolnovel has no page ${n} of these chapters`);
    }
    const doc = new DOMParser().parseFromString(data.html, 'text/html');
    return { rows: rowsIn(doc), pages: data.pages, total: data.total };
  } catch (error) {
    // One failure among so many isn't the end.
    if (again) return part({ id, key } as Novel, n, false);
    throw error;
  }
}

const AT_ONCE = 6;
const KEEP = 7 * 24 * 60 * 60 * 1000;
/** Shorter lists are quick to ask for again */
const LONG = 4;
const MAX_KEPT = 10;
/** In all, so there is room left for everything else that is saved */
const MAX_ROWS = 12000;

function keep(path: string, at: number, pages: ChapterRow[][]) {
  let rows = 0;
  const all = Object.entries(chapterLists.get()).filter(
    ([other]) => other !== path,
  );
  const next = [[path, { at, pages }] as const, ...all]
    .slice(0, MAX_KEPT)
    .filter(([, kept]) => {
      rows += kept.pages.flat().length;
      return rows <= MAX_ROWS;
    });
  try {
    chapterLists.set(Object.fromEntries(next));
  } catch (error) {
    // No room; they are asked for again next time.
    console.error(error);
  }
}

/**
 * The site lists 24 chapters a page, and some novels have thousands. They are
 * asked for from the oldest on, so full pages stay as they are and are kept
 * for a week: only the last one is asked for again.
 */
async function allRows(path: string, fromKept = true): Promise<ChapterRow[]> {
  const novel = await getNovel(path);
  const hit = fromKept ? chapterLists.get()[path] : undefined;
  const kept = hit && Date.now() - hit.at < KEEP ? hit : undefined;
  const pages = [...(kept?.pages ?? [])];
  const from = pages.length + 1;
  const first = await part(novel, from).catch((error) => {
    if (kept) return null;
    throw error;
  });
  // There are fewer than there were.
  if (!first) return allRows(path, false);
  pages[from - 1] = first.rows;

  let next = from + 1;
  const work = async () => {
    while (next <= first.pages) {
      const n = next;
      next += 1;
      // One after another, on purpose
      // eslint-disable-next-line no-await-in-loop
      pages[n - 1] = (await part(novel, n)).rows;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  const rows = [...new Map(pages.flat().map((row) => [row[0], row])).values()];
  // One was added or taken away in the middle, which moved the others.
  if (kept && rows.length !== first.total) return allRows(path, false);
  if (first.pages > LONG) {
    keep(path, kept?.at ?? Date.now(), pages.slice(0, first.pages - 1));
  }
  return rows;
}

/** Newest first */
export const getChapters = async (path: string): Promise<ChapterLink[]> =>
  (await allRows(path)).reverse().map(toLink);

/**
 * The most read ones, then those read most this week, both from the home page.
 * The site's own list of popular ones is another one every time it is asked.
 */
async function mostRead(
  rankings = ['novel-rankings', 'secondary-discovery'],
): Promise<MangaEntry[]> {
  const home = await page('');
  const cards = rankings.flatMap((name) =>
    [...home.querySelectorAll(`[data-home-section="${name}"] ${LINK}`)].flatMap(
      (link) => {
        let card = link.parentElement;
        while (card && !card.querySelector('img')) card = card.parentElement;
        return card ?? [];
      },
    ),
  );
  const entries = cards.map(toEntry).filter(({ path }) => path);
  const once = new Map(entries.map((entry) => [entry.path, entry]));
  return [...once.values()];
}

export const getTrending = () => mostRead(['secondary-discovery']);
export const getMostRead = () => mostRead(['novel-rankings']);

/** Their English names are only on their own pages, so those are asked */
export async function getPopular(): Promise<MangaEntry[]> {
  const ranked = await mostRead();
  const entries = (
    ranked.length ? ranked : await list('series/?order=popular')
  ).slice(0, MAX_PINNED);
  const found = await Promise.allSettled(
    entries.map(({ path }) => getDetails(path)),
  );
  return entries.map((entry, i) => {
    const about = found[i];
    if (about.status === 'rejected') return entry;
    const { posterURL, chapters, ...details } = about.value;
    return {
      ...entry,
      ...details,
      posterUrl: posterURL,
      chapters: chapters.slice(0, 2),
    };
  });
}

/* Text */

const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, li, tr, blockquote, hr';
/** Under this much, the pictures are the chapter: a page of artwork */
const FEW_LETTERS = 600;

/** A line for each paragraph, however it was written */
function linesOf(content: Element) {
  content
    .querySelectorAll('script, style, iframe, template, .dlpdf')
    .forEach((el) => el.remove());
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { currentNode: node } = walker;
    node.nodeValue = (node.nodeValue ?? '').replace(/\s+/g, ' ');
  }
  content.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  content.querySelectorAll(BLOCKS).forEach((el) => {
    el.before('\n');
    el.after('\n');
  });
  return content.textContent ?? '';
}

export async function getChapter(
  _: string,
  path: string,
): Promise<ChapterPages> {
  const doc = await page(`?p=${encodeURIComponent(path)}`);
  const content = doc.querySelector('#kol_content');
  if (!content) throw new Error(`Kolnovel has no chapter ${path}`);
  const number =
    doc
      .querySelector('[data-chapter-number]')
      ?.getAttribute('data-chapter-number') ?? '';
  const heading = textIn(doc, '[data-kol-reader-title]');
  const pictures = [...content.querySelectorAll('img')]
    .map((img) => img.getAttribute('src') ?? '')
    .filter(Boolean)
    .map((src) => new URL(src, baseURL()).href);

  const { name, text } = readable(linesOf(content));
  // Many begin with the title that is over them already.
  while (text.length > 1 && [heading, name].includes(text[0])) text.shift();
  const title = labelOf(number, heading);
  if (pictures.length && text.join('').length < FEW_LETTERS) {
    return { title, pages: [...new Set(pictures)] };
  }
  return {
    title: name && title === number ? `${title} - ${name}` : title,
    pages: [],
    text,
  };
}
