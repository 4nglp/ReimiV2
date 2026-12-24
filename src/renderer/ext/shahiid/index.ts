import { Copy, Ep, EpisodeControls } from '../animerco/types';
import { load } from '../../lib/load';
import { safeDecode } from '../../lib/text';

const baseURL = 'https://shahiid-anime.net/';
const parser = new DOMParser();
const parseHTML = (html: string) => parser.parseFromString(html, 'text/html');

/**
 * Paths of its episodes are `shahiid:<number>:<slug>`, which tells them from
 * Animerco's; a movie has `movie` for a number. Slugs are cut off at a length,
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
  eps: Ep[];
};

async function page(address: string) {
  const res = await fetch(`${baseURL}${address}`);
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
    .replace(/[\s:–-]+$/, '')
    .trim();
  if (!/[A-Za-z0-9]/.test(latin)) return text;
  const at = ordinals.findIndex((word) => text.includes(`الموسم ${word}`));
  const said = /\bseason\b|\b\d+(?:st|nd|rd|th)\b|\s(?:\d+|I{2,}|IV)$|:/i;
  return at < 0 || said.test(latin) ? latin : `${latin} Season ${at + 2}`;
}

/** "الحلقة 07 مترجمة" -> "7" */
const numberIn = (title: string) =>
  title.match(/الحلقة\s*0*(\d+(?:\.\d+)?)/)?.[1] ?? '';

function entriesIn(doc: Document | Element): ShahiidEntry[] {
  const found = new Map<string, ShahiidEntry>();
  doc
    .querySelectorAll('.wrap-poster-caros, .search-grid .wrap-poster')
    .forEach((card) => {
      const href = card.querySelector('a')?.getAttribute('href') ?? '';
      const folder = href.match(/net\/(seasons|anime)\/./)?.[1];
      const name =
        card.querySelector('h2')?.textContent ||
        card.querySelector('img')?.getAttribute('alt') ||
        '';
      if (!folder || !name) return;
      found.set(href, {
        kind: folder === 'anime' ? 'movies' : 'seasons',
        path: slugIn(href),
        title: plainTitle(name.replace(/^الملصق الرسمي (?:ل)/, '')),
        posterURL: posterIn(card),
        dubbed: name.includes('مدبلج'),
      });
    });
  return [...found.values()];
}

/** The ones it puts forward */
export const getFeatured = async () => entriesIn(await page(''));

export const getResults = async (query: string) =>
  entriesIn(await page(`?s=${encodeURIComponent(query)}`));

/** How many the site puts on a page */
export const LATEST_ON_PAGE = 54;

/** With a `null` for what isn't an episode, so they can be counted */
export async function getLatestEpisodes(
  number: number,
): Promise<(ShahiidEpisode | null)[]> {
  const res = await fetch(`${baseURL}episodes/page/${number}/`);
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
      title: plainTitle(name.replace(/\s*الحلقة.*$/, '')),
      label: `Episode ${episode}`,
      path: pathOf(episode, slug),
      coverURL: posterIn(card),
    };
  });
}

export async function getAnime(
  path: string,
  kind: Kind,
): Promise<ShahiidAnime> {
  const doc = await page(`${folders[kind]}/${encodeURIComponent(path)}/`);
  const facts = doc.querySelector('.head-s-meta-first')?.textContent ?? '';
  const heading = doc.querySelector('h1')?.textContent ?? '';
  const posterURL = posterIn(doc.querySelector('.head-s-movie-thumb'));

  const eps = new Map<string, Ep>();
  if (kind === 'movies') {
    eps.set('movie', {
      title: 'Movie',
      path: pathOf('movie', path),
      coverURL: posterURL,
    });
  } else {
    doc.querySelectorAll('nav.navbar p a[href*="/episodes/"]').forEach((a) => {
      const number = numberIn(a.textContent ?? '');
      if (!number || eps.has(number)) return;
      eps.set(number, {
        title: `Episode ${number}`,
        path: pathOf(number, slugIn(a.getAttribute('href'))),
        coverURL: posterURL,
      });
    });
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
    eps: [...eps.values()].sort(
      (a, b) => Number(a.path.split(':')[1]) - Number(b.path.split(':')[1]),
    ),
  };
}

const addressOf = (episode: string) =>
  `${isFilm(episode) ? 'anime' : 'episodes'}/${encodeURIComponent(slugOf(episode))}/`;

/** Where it can be watched on the site itself */
export const pageURL = (episode: string) => `${baseURL}${addressOf(episode)}`;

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

type Mirror = { driver: string; link: string };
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
        `${baseURL}wp-admin/admin-ajax.php?${new URLSearchParams({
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
    mirrors.map(({ driver, link }) => ({
      host: driver.toLowerCase(),
      page: absolute(link),
      // "source" is the quality its name says
      quality: Number(
        resolution(label) ?? resolution(app.props?.video?.name) ?? 0,
      ),
    })),
  );
}

/** Best quality first */
export async function getCopies(episode: string): Promise<Copy[]> {
  const doc = await episodePage(episode);
  const buttons = [...doc.querySelectorAll<HTMLElement>('.buttosn')];
  const answers = await Promise.allSettled(
    buttons.map(async (button) => {
      const name = button.textContent?.trim() ?? '';
      if (/^mega\s*max/i.test(name)) return mirrorsOf(await embedOf(button));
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
