import { Copy, Ep, EpisodeControls } from '../animerco/types';
import { load } from '../../lib/load';
import { longLists } from '../../lib/store';
import { safeDecode } from '../../lib/text';
import { originOf } from '../../lib/addresses';

const baseURL = () => `${originOf('shahiid')}/`;
const parser = new DOMParser();
const parseHTML = (html: string) => parser.parseFromString(html, 'text/html');

/**
 * Paths of its episodes are `shahiid:<number>:<slug>`, which tells them from
 * Animerco's; a movie has `movie` for a number, and specials `special-1` or
 * `ova-1`. Slugs are cut off at a length,
 * often before the number, so it can't be read from them.
 */
const PREFIX = 'shahiid:';

export const isShahiid = (episode: string) => episode.startsWith(PREFIX);

const slugOf = (episode: string) => episode.split(':').slice(2).join(':');
const isFilm = (episode: string) => episode.startsWith(`${PREFIX}movie:`);
const pathOf = (number: string, slug: string) => `${PREFIX}${number}:${slug}`;

/** A season's address says `seasons`, a movie's `anime` */
export type Kind = 'seasons' | 'movies';
const folders = { seasons: 'seasons', movies: 'anime' };

export type ShahiidEntry = {
  kind: Kind;
  path: string;
  title: string;
  posterURL: string;
  /** Spoken in Arabic; the same movie is often there with subtitles too */
  dubbed: boolean;
};
export type ShahiidEpisode = Ep & { label: string };
export type ShahiidAnime = {
  title: string;
  posterURL: string;
  description: string;
  genres: string[];
  status: string;
  malId: number | null;
  /** Said of movies only */
  english?: string;
  year?: number;
  /** "1 h 49 min" */
  length?: string;
  eps: Ep[];
};

async function page(address: string) {
  const res = await fetch(`${baseURL()}${address}`);
  if (!res.ok) throw new Error(`Shahiid answered ${res.status}`);
  return parseHTML(await res.text());
}

const malIn = (doc: Document) => {
  const id = doc
    .querySelector('a[href*="myanimelist.net/anime/"]')
    ?.getAttribute('href')
    ?.match(/anime\/(\d+)/)?.[1];
  return id ? Number(id) : null;
};

const slugIn = (href?: string | null) =>
  safeDecode(href?.split('/').filter(Boolean).pop() ?? '');

/** The largest it has; the one shown there follows for `Cover` */
function posterIn(el?: Element | null) {
  const img = el?.querySelector('img');
  const small = img?.getAttribute('src') ?? '';
  const full = small.replace(/-\d+x\d+(?=\.\w+$)/, '');
  return full === small ? small : `${full}#${small}`;
}

const ARABIC = '[\\u0600-\\u06ff]+';
const ordinals = [
  'الثاني',
  'الثالث',
  'الرابع',
  'الخامس',
  'السادس',
  'السابع',
  'الثامن',
];

/** "أنمي Ao no Hako Season 2 الموسم الثاني مترجم" -> "Ao no Hako Season 2" */
export function plainTitle(title: string) {
  const text = title
    .trim()
    .replace(/^(?:جميع حلقات\s+)?(?:[أا]نمي|فيلم)\s+/, '')
    // Not the title's own: "كونان 29 Meitantei Conan Movie 29"
    .replace(new RegExp(`${ARABIC}\\s+\\d+\\s+(?=[A-Za-z])`, 'g'), '');
  const latin = text
    .replace(new RegExp(ARABIC, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .replace(/(?:[\s:–-]|\s\+)+$/, '')
    .trim();
  if (!/[A-Za-z0-9]/.test(latin)) return text;
  const says = (part: string) =>
    ordinals.findIndex((word) => text.includes(`${part} ${word}`));
  const at = text.includes('الموسم') ? says('الموسم') : says('الجزء');
  const said = /\bseason\b|\b\d+(?:st|nd|rd|th)\b|\s(?:\d+|I{2,}|IV)$|:/i;
  return at < 0 || said.test(latin) ? latin : `${latin} Season ${at + 2}`;
}

/**
 * "الحلقة 07 مترجمة" -> "7", "الحلقة الخاصة 16" -> "special-16". Empty for
 * what doesn't call itself an episode.
 */
function numberIn(title: string) {
  const number = title.match(/الحلقة\s*0*(\d+(?:\.\d+)?)/)?.[1];
  if (number) return number;
  const special = title.match(/(خاصة|[أا]وفا|\bOVA\b)\s*0*(\d+)?/i);
  if (special) {
    const kind = special[1] === 'خاصة' ? 'special' : 'ova';
    return [kind, special[2]].filter(Boolean).join('-');
  }
  // "الحلقة Dragon Ball Heroes 32 مترجمة"
  return title.match(/الحلقة.*?\s0*(\d+)\s+مترجم/)?.[1] ?? '';
}

/** "7" -> "Episode 7", "special-16" -> "Special 16" */
export function labelOf(number: string) {
  if (number === 'movie') return 'Movie';
  const [kind, nth = ''] = number.split('-');
  const name = { special: 'Special', ova: 'OVA' }[kind];
  return name ? `${name} ${nth}`.trim() : `Episode ${number}`;
}

type Card = Omit<ShahiidEntry, 'kind'> & {
  kind: ShahiidEntry['kind'] | 'series';
};

const KIND_OF: Record<string, Card['kind']> = {
  anime: 'movies',
  seasons: 'seasons',
  series: 'series',
};

function cardsIn(doc: Document, selector: string) {
  const found = new Map<string, Card>();
  doc.querySelectorAll(selector).forEach((card) => {
    const href = card.querySelector('a')?.getAttribute('href') ?? '';
    const folder = href.match(/net\/(seasons|anime|series)\/./)?.[1];
    const name =
      card.querySelector('h2')?.textContent ||
      card.querySelector('img')?.getAttribute('alt') ||
      '';
    if (!folder || !name) return;
    found.set(href, {
      kind: KIND_OF[folder],
      path: slugIn(href),
      title: plainTitle(name.replace(/^الملصق الرسمي (?:ل)/, '')),
      posterURL: posterIn(card),
      dubbed: name.includes('مدبلج'),
    });
  });
  return [...found.values()];
}

const isEntry = (card: Card): card is ShahiidEntry => card.kind !== 'series';

const FOUND = '.wrap-poster-caros, .search-grid .wrap-poster';
const LISTED = '.one-poster .wrap-poster';

/** The ones it puts forward */
export const getFeatured = async () =>
  cardsIn(await page(''), FOUND).filter(isEntry);

export const getResults = async (query: string) =>
  cardsIn(await page(`?s=${encodeURIComponent(query)}`), FOUND).filter(isEntry);

/**
 * Few seasons say their genres, but the series they are in do. Those are pages
 * of their own, with nothing but the seasons on them.
 */
const KINDS = 'post_type%5B%5D=series&post_type%5B%5D=anime';

export async function getGenre(genre: string, number = 1) {
  const res = await fetch(
    `${baseURL()}series-cats/${encodeURIComponent(genre)}/page/${number}/?${KINDS}`,
  );
  // Past the last page
  if (res.status === 404 && number > 1) return [];
  if (!res.ok) throw new Error(`Shahiid answered ${res.status}`);
  return cardsIn(parseHTML(await res.text()), LISTED);
}

/** The first season comes first. */
export async function getSeasonsOf(series: string) {
  const doc = await page(`series/${encodeURIComponent(series)}/`);
  return {
    title: plainTitle(doc.querySelector('h1.box-title-h')?.textContent ?? ''),
    seasons: cardsIn(doc, LISTED).filter(isEntry),
  };
}

/** How many the site puts on a page */
export const LATEST_ON_PAGE = 54;

/** With a `null` for what isn't an episode, so they can be counted */
export async function getLatestEpisodes(
  number: number,
): Promise<(ShahiidEpisode | null)[]> {
  const res = await fetch(`${baseURL()}episodes/page/${number}/`);
  // Past the last page
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Shahiid answered ${res.status}`);
  const doc = parseHTML(await res.text());
  return [...doc.querySelectorAll('.wrap-poster')].map((card) => {
    const name = card.querySelector('h2')?.textContent?.trim() ?? '';
    const slug = slugIn(card.querySelector('a')?.getAttribute('href'));
    const episode = numberIn(name);
    if (!slug || !episode) return null;
    return {
      title: plainTitle(name.replace(/\s*(?:الحلقة|حلقة خاصة).*$/, '')),
      label: labelOf(episode),
      path: pathOf(episode, slug),
      coverURL: posterIn(card),
    };
  });
}

/** "1 سا 49 د", or only the minutes: "120" */
function lengthIn(facts: string) {
  const text = facts.match(/مدة الفيلم\s*:\s*([^\n]+)/)?.[1] ?? '';
  const hours = Number(text.match(/(\d+)\s*سا/)?.[1] ?? 0);
  const rest = Number(text.replace(/\d+\s*سا/, '').match(/\d+/)?.[0] ?? 0);
  const minutes = hours * 60 + rest;
  return [
    minutes >= 60 && `${Math.floor(minutes / 60)} h`,
    minutes % 60 && `${minutes % 60} min`,
  ]
    .filter(Boolean)
    .join(' ');
}

type Listed = [number: string, slug: string];

const listedIn = (doc: Document): Listed[] =>
  [...doc.querySelectorAll('nav.navbar p a[href*="/episodes/"]')].map((a) => [
    numberIn(a.textContent ?? '') || 'special',
    slugIn(a.getAttribute('href')),
  ]);

const hasNext = (doc: Document) =>
  !!doc.querySelector('#pagination .next-page');

const AT_ONCE = 10;
const KEEP = 7 * 24 * 60 * 60 * 1000;
/** Shorter lists are quick to ask for again */
const LONG = 5;
const MAX_KEPT = 10;

/**
 * The site lists 20 episodes a page, and doesn't say how many pages there are.
 * They come several at once until one is the last. Full pages of long lists
 * are kept for a week, but for the last of them: One Piece has 61.
 */
async function allListed(path: string, first: Document): Promise<Listed[]> {
  if (!hasNext(first)) return listedIn(first);
  const kept = longLists.get()[path];
  const fresh = kept && Date.now() - kept.at < KEEP ? kept : undefined;
  const pages: Listed[][] = [listedIn(first), ...(fresh?.pages ?? [])];
  const address = `seasons/${encodeURIComponent(path)}/?epp=`;

  let next = pages.length + 1;
  let last = Infinity;
  const work = async () => {
    while (next <= last) {
      const n = next;
      next += 1;
      // One after another, on purpose; one failure in so many isn't the end
      // eslint-disable-next-line no-await-in-loop
      const doc = await page(address + n).catch(() => page(address + n));
      pages[n - 1] = listedIn(doc);
      if (!hasNext(doc)) last = Math.min(last, n);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  if (last > LONG) {
    longLists.update((all) =>
      Object.fromEntries(
        [
          [
            path,
            { at: fresh?.at ?? Date.now(), pages: pages.slice(1, last - 1) },
          ] as const,
          ...Object.entries(all).filter(([other]) => other !== path),
        ].slice(0, MAX_KEPT),
      ),
    );
  }
  return pages.flat();
}

/** In order; a special stays after the one it is listed after */
function episodesFrom(listed: Listed[], coverURL: string): Ep[] {
  const seen = new Set<string>();
  let place = 0;
  return listed
    .flatMap(([number, slug]) => {
      const numbered = /^\d/.test(number);
      if (numbered) place = Number(number);
      // Some are listed twice.
      const key = numbered ? number : slug;
      if (!slug || seen.has(key)) return [];
      seen.add(key);
      return { number, slug, place };
    })
    .sort((a, b) => a.place - b.place)
    .map(({ number, slug }) => ({
      title: labelOf(number),
      path: pathOf(number, slug),
      coverURL,
    }));
}

/** Without `listing`, `eps` is empty if there are several pages of them */
export async function getAnime(
  path: string,
  kind: Kind,
  listing = true,
): Promise<ShahiidAnime> {
  const address = `${folders[kind]}/${encodeURIComponent(path)}/`;
  const doc = await load(`page:shahiid/${address}`, () => page(address));
  const facts = doc.querySelector('.head-s-meta-first')?.textContent ?? '';
  const heading = doc.querySelector('h1')?.textContent ?? '';
  const posterURL = posterIn(doc.querySelector('.head-s-movie-thumb'));

  let eps: Ep[] = [];
  if (kind === 'movies') {
    eps = [
      { title: 'Movie', path: pathOf('movie', path), coverURL: posterURL },
    ];
  } else if (listing || !hasNext(doc)) {
    eps = episodesFrom(await allListed(path, doc), posterURL);
  }
  return {
    title: plainTitle(heading),
    posterURL,
    description:
      doc.querySelector('.head-s-story p')?.textContent?.trim() ?? '',
    genres: [...doc.querySelectorAll('.head-s-meta-ctas a')].map(
      (a) => a.textContent?.trim() ?? '',
    ),
    status: facts.match(/حالة الأنمي:\s*([^\n]+)/)?.[1].trim() ?? '',
    malId: malIn(doc),
    ...(kind === 'movies' && {
      english: facts.match(/الاسم الإنجليزي\s*:\s*([^\n]+)/)?.[1].trim(),
      year: Number(facts.match(/سنة الإنتاج\s*:\s*(\d{4})/)?.[1]) || undefined,
      length: lengthIn(facts),
    }),
    eps,
  };
}

const addressOf = (episode: string) =>
  `${isFilm(episode) ? 'anime' : 'episodes'}/${encodeURIComponent(slugOf(episode))}/`;

/** Where it can be watched on the site itself */
export const pageURL = (episode: string) => `${baseURL()}${addressOf(episode)}`;

/** One page tells its season, its number on MyAnimeList and its servers */
const episodePage = (episode: string) =>
  load(`page of:${episode}`, () => page(addressOf(episode)));

export const malIdOf = async (episode: string) =>
  malIn(await episodePage(episode));

/** The season or movie an episode belongs to */
export async function homeOf(
  episode: string,
): Promise<{ kind: Kind; path: string }> {
  if (isFilm(episode)) return { kind: 'movies', path: slugOf(episode) };
  const doc = await episodePage(episode);
  const path = slugIn(
    doc
      .querySelector('.breadcrumb-list a[href*="/seasons/"]')
      ?.getAttribute('href'),
  );
  if (!path) throw new Error('Shahiid does not say which season it is');
  return { kind: 'seasons', path };
}

export function controlsFrom(
  { title, eps }: Pick<ShahiidAnime, 'title' | 'eps'>,
  episode: string,
): Omit<EpisodeControls, 'backToDetails'> {
  const at = eps.findIndex(({ path }) => path === episode);
  return {
    epTitle: title,
    posterURL: eps[at]?.coverURL ?? '',
    previousEp: eps[at - 1]?.path ?? '',
    nextEp: at < 0 ? '' : (eps[at + 1]?.path ?? ''),
  };
}

/* The servers. Most are inside one called Megamax, which lists several hosts. */

/** One that is still being uploaded may have no link yet */
type Mirror = { driver: string; link: string | null };
type Stream = { label: string; mirrors: Mirror[] };

/** The hosts whose video the player can open, the preferred one first */
const hosts = [
  { name: 'mp4upload', label: 'Mp4upload' },
  { name: 'ok', label: 'OK' },
  { name: 'lulustream', label: 'Lulustream' },
  { name: 'vidmoly', label: 'Vidmoly' },
];

const absolute = (link: string) =>
  link.startsWith('//') ? `https:${link}` : link;

/** A server's button names it; one more request gives its embed */
async function embedOf(button: HTMLElement) {
  const { frameserver, post, serverId, serv } = button.dataset;
  const html =
    frameserver ??
    (await (
      await fetch(
        `${baseURL()}wp-admin/admin-ajax.php?${new URLSearchParams({
          action: 'codecanal_ajax_request',
          post: post ?? '',
          server_id: serverId ?? '',
          serv: serv ?? '',
        })}`,
      )
    ).text());
  const src = parseHTML(html).querySelector('iframe')?.getAttribute('src');
  if (!src) throw new Error('Server has no embed');
  return absolute(src);
}

/** Asks for its list as its own page does, in a second request */
async function mirrorsOf(embedURL: string) {
  const doc = parseHTML(await (await fetch(embedURL)).text());
  const app = JSON.parse(
    doc.querySelector('script[type="application/json"]')?.textContent ?? '{}',
  );
  const res = await fetch(embedURL, {
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      'X-Inertia': 'true',
      'X-Inertia-Version': app.version,
      'X-Inertia-Partial-Component': app.component,
      'X-Inertia-Partial-Data': 'streams',
    },
  });
  if (!res.ok) throw new Error(`Megamax answered ${res.status}`);
  const { props } = await res.json();
  const streams: Stream[] = props?.streams?.data ?? [];
  const resolution = (text = '') => text.match(/(\d{3,4})p/)?.[1];
  return streams.flatMap(({ label, mirrors }) =>
    mirrors.flatMap(({ driver, link }) =>
      link
        ? {
            host: driver.toLowerCase(),
            page: absolute(link),
            // "source" is the quality its name says
            quality: Number(
              resolution(label) ?? resolution(app.props?.video?.name) ?? 0,
            ),
          }
        : [],
    ),
  );
}

const isMegamax = (button: HTMLElement) =>
  /^mega\s*max/i.test(button.textContent?.trim() ?? '');

/**
 * Megamax checks its copies when one opens the episode, and uploads the ones
 * that were removed again: within a minute or so there are new ones.
 */
export const renews = async (episode: string) =>
  [
    ...(await episodePage(episode)).querySelectorAll<HTMLElement>('.buttosn'),
  ].some(isMegamax);

/** Best quality first */
export async function getCopies(episode: string): Promise<Copy[]> {
  const doc = await episodePage(episode);
  const buttons = [...doc.querySelectorAll<HTMLElement>('.buttosn')];
  const answers = await Promise.allSettled(
    buttons.map(async (button) => {
      const name = button.textContent?.trim() ?? '';
      if (isMegamax(button)) return mirrorsOf(await embedOf(button));
      if (/^ok/i.test(name)) {
        const quality = /fhd/i.test(name) ? 1080 : 0;
        return [{ host: 'ok', page: await embedOf(button), quality }];
      }
      return [];
    }),
  );
  const failed = answers.find((answer) => answer.status === 'rejected');
  const found = answers.flatMap((answer) =>
    answer.status === 'fulfilled' ? answer.value : [],
  );
  if (!found.length && failed) throw failed.reason;

  const rank = (host: string) => hosts.findIndex(({ name }) => name === host);
  const copies = found
    .filter(({ host }) => rank(host) >= 0)
    .sort((a, b) => b.quality - a.quality || rank(a.host) - rank(b.host))
    .map(({ host, page: address, quality }) => ({
      label: [hosts[rank(host)].label, quality && `${quality}p`]
        .filter(Boolean)
        .join(' '),
      host,
      page: address,
      embed: false,
      direct: true,
    }));
  // The label is how a copy is picked, so each needs its own
  return copies.filter(
    ({ label }, i) => copies.findIndex((copy) => copy.label === label) === i,
  );
}

/**
 * A frame of the episode itself. Lulustream keeps one under the name of the
 * file, for old ones too; Mp4upload's page has one while the file exists.
 */
export async function frameOf(episode: string) {
  const copies = await getCopies(episode);
  const pageOn = (name: string) =>
    copies.find(({ host }) => host === name)?.page;

  const name = pageOn('lulustream')?.split('/').pop();
  const frame = `https://img.lulustream.co/${name}.jpg`;
  if (name && (await fetch(frame).catch(() => null))?.ok) return frame;

  const other = pageOn('mp4upload');
  if (!other) return '';
  const html = await (await fetch(other)).text();
  return (
    html.match(/https:\/\/\w+\.mp4upload\.com\/i\/[^"'\s]+\.jpg/)?.[0] ?? ''
  );
}
