import {
  Episode,
  EpisodeDetails,
  Server,
  SearchResults,
  EpisodesList,
  EpisodeControls,
  AnimesDetails,
  Season,
  Movie,
  M,
  SeasonDetails,
  Ep,
  Copy,
} from './types';
import { seasonTitle } from '../../lib/text';
import { sharp } from '../../lib/pictures';
import {
  megaPlayer,
  mp4uploadVideo,
  okVideo,
  vidmolyVideo,
} from '../../lib/videoHosts';
import { originOf } from '../../lib/addresses';

const baseURL = () => `${originOf('animerco')}/`;
const ext = 'animerco';
const parser = new DOMParser();
const parseHTML = (html: string) => parser.parseFromString(html, 'text/html');

/** Where an episode or movie can be watched on the site itself */
export const pageURL = (t: string, kind: 'episodes' | 'movies') =>
  `${baseURL()}${kind}/${t}/`;

/** Each server's button carries the address of a page holding its embed */
async function embedAt(page: string): Promise<string> {
  const doc = parseHTML(await (await fetch(page)).text());
  const src = doc.querySelector('iframe')?.getAttribute('src');
  if (!src) throw new Error('Server has no embed');
  return new URL(src, baseURL()).href;
}

const getEmbed = (server: Element | null) =>
  embedAt(server?.getAttribute('data-embed-url') ?? '');

const lastSegment = (url?: string | null) =>
  url?.split('/').filter(Boolean).pop() ?? '';

/** Paths of the seasons on the front page: the pinned ones, then the newest */
export async function getFeaturedSeasons(): Promise<string[]> {
  const doc = parseHTML(await (await fetch(baseURL())).text());
  const links = doc.querySelectorAll('.anime-card a.image[href*="/seasons/"]');
  return [
    ...new Set(
      [...links].map((a) =>
        decodeURIComponent(lastSegment(a.getAttribute('href'))),
      ),
    ),
  ];
}

export async function getLatestEpisodes(page = 1) {
  const res = await fetch(`${baseURL()}episodes/page/${page}`);
  const doc = parseHTML(await res.text());
  const episodes: Episode[] = [];

  doc.querySelectorAll('.episode-card').forEach((e) => {
    const title = e.querySelector('.info h3')?.textContent?.trim() || '';
    const href = e.querySelector('a')?.getAttribute('href') || '';
    const path =
      href
        .split('/')
        .filter((segment) => segment)
        .pop() || '';
    const coverURL = e.querySelector('a')?.getAttribute('data-src') || '';
    const season = e.querySelector('.info h4')?.textContent?.trim() || '';
    const episode = e.querySelector('.episode span')?.textContent?.trim() || '';

    if (title && path && coverURL) {
      episodes.push({
        ext,
        title,
        path,
        coverURL: sharp(coverURL),
        season,
        episode,
      });
    }
  });

  return episodes;
}

export async function getEpisode(t: string, nume: string) {
  const res = await fetch(`${baseURL()}episodes/${t}`);
  const doc = parseHTML(await res.text());
  const selectedServer = doc.querySelector(
    `ul.server-list li a[data-nume="${nume}"]`,
  );
  const type = selectedServer?.getAttribute('data-type') || '';
  const post = selectedServer?.getAttribute('data-post') || '';

  const src = await getEmbed(selectedServer);
  const details: EpisodeDetails = {
    type,
    post,
    nume,
    src,
  };
  return details;
}

export async function getEpisodesList(t: string) {
  const res = await fetch(`${baseURL()}episodes/${t}`);
  const doc = parseHTML(await res.text());

  const episodesList: EpisodesList[] = Array.from(
    doc.querySelectorAll('ul.episodes-list li a'),
  ).map((el) => {
    const title = el.querySelector('span')?.textContent?.trim() || '';
    const href = el.getAttribute('href') || '';
    const path =
      href
        .split('/')
        .filter((segment) => segment)
        .pop() || '';

    return { title, path };
  });

  return episodesList;
}

export async function getEpisodeControls(t: string): Promise<EpisodeControls> {
  const res = await fetch(`${baseURL()}episodes/${t}`);
  const html = await res.text();
  const doc = parseHTML(html);
  const controls = doc.querySelectorAll('.page-controls a');
  const e = doc.querySelector('.page-head .container');
  const epTitle = e?.querySelector('h1')?.textContent?.trim() || '';
  const posterURL =
    doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ??
    '';
  let nextEp = '';
  let backToDetails = '';
  let previousEp = '';
  controls.forEach((a) => {
    const href = a.getAttribute('href') ?? '';
    const spanText = a.querySelector('span')?.textContent?.trim();
    if (spanText === 'التالية') {
      nextEp =
        href
          .split('/')
          .filter((segment) => segment)
          .pop() || '';
    } else if (spanText === 'المواسم') {
      backToDetails =
        href
          .split('/')
          .filter((segment) => segment)
          .pop() || '';
    } else if (spanText === 'السابقة') {
      previousEp =
        href
          .split('/')
          .filter((segment) => segment)
          .pop() || '';
    }
  });
  const episodeControls: EpisodeControls = {
    epTitle,
    posterURL: sharp(posterURL),
    previousEp,
    backToDetails,
    nextEp,
  };
  return episodeControls;
}

export async function getServers(t: string) {
  const res = await fetch(`${baseURL()}episodes/${t}`);
  const doc = parseHTML(await res.text());
  const serverNume = Array.from(doc.querySelectorAll('ul.server-list li a'))
    .map((el) => el.getAttribute('data-nume') || '')
    .filter((nume) => nume);
  const serverName = Array.from(
    doc.querySelectorAll('ul.server-list li span.server'),
  )
    .map((el) => el.textContent?.trim() || '')
    .filter((name) => name);
  const servers: Server[] = serverNume.map((nume, index) => ({
    nume,
    name: serverName[index],
  }));
  return servers;
}

export async function getResults(s: string) {
  const res = await fetch(`${baseURL()}?s=${s}`);
  const doc = parseHTML(await res.text());
  const results: SearchResults[] = [];
  const elements = doc.querySelectorAll('.search-card');
  elements.forEach((e) => {
    const title = e.querySelector('a.image')?.getAttribute('title') || '';
    const posterURL =
      e.querySelector('a.image')?.getAttribute('data-src') || '';
    const href = e.querySelector('.info a')?.getAttribute('href') || '';
    const path =
      href
        .split('/')
        .filter((segment) => segment)
        .pop() || '';
    const releaseYear =
      e.querySelector('.info .search-statics span.anime-aired')?.textContent ||
      '';
    const type =
      e.querySelector('.info .search-statics span.anime-type')?.textContent ||
      '';
    const rating = e.querySelector('.info a.badge')?.textContent || '';
    if (title && path && posterURL) {
      results.push({
        title,
        path,
        posterURL: sharp(posterURL),
        releaseYear,
        type,
        rating,
      });
    }
  });
  return results;
}

/** Series and movies, the newest first */
export async function getGenre(genre: string, page = 1) {
  const res = await fetch(`${baseURL()}genre/${genre}/page/${page}/`);
  // Past the last page
  if (res.status === 404 && page > 1) return [];
  if (!res.ok) throw new Error(`Animerco answered ${res.status}`);
  const doc = parseHTML(await res.text());
  const textIn = (card: Element, name: string) =>
    card.querySelector(name)?.textContent?.trim() ?? '';
  return [...doc.querySelectorAll('.anime-card')].flatMap((card) => {
    const link = card.querySelector('a.image');
    const [, kind, path] =
      link?.getAttribute('href')?.match(/\/(animes|movies)\/([^/]+)/) ?? [];
    return kind
      ? {
          kind,
          path,
          title: textIn(card, 'h3'),
          posterURL: sharp(link?.getAttribute('data-src') ?? ''),
          type: textIn(card, '.anime-type'),
          year: textIn(card, '.anime-aired'),
        }
      : [];
  });
}

export async function getAnimes(a: string) {
  const res = await fetch(`${baseURL()}animes/${a}`);
  const doc = parseHTML(await res.text());

  const p = doc.querySelector('.anime-card');
  const title = p?.querySelector('.image')?.getAttribute('title')?.trim() || '';
  const posterURL =
    p?.querySelector('.image')?.getAttribute('data-src')?.trim() || '';
  const bannerURL =
    doc.querySelector('.banner')?.getAttribute('data-src')?.trim() || '';

  const genres = Array.from(doc.querySelectorAll('.genres a')).map(
    (element) => element.textContent?.trim() || '',
  );

  const description =
    doc.querySelector('.content p')?.textContent?.trim() || '';

  let type = '';
  let seasonsNumber = '';
  let eps = '';
  const mediaInfoItems = Array.from(doc.querySelectorAll('.media-info li'));

  mediaInfoItems.forEach((item) => {
    const span = item.querySelector('span');
    if (!span) return;
    const value = span.textContent?.trim() || '';
    const labelText = item.textContent?.replace(value, '').trim() || '';

    if (labelText.includes('النوع')) {
      type = value;
    } else if (labelText.includes('المواسم')) {
      seasonsNumber = value;
    } else if (labelText.includes('الحلقات')) {
      eps = value;
    }
  });

  const seasonsList = Array.from(doc.querySelectorAll('.episodes-lists li'));
  const seasons: Season[] = seasonsList.map((seasonEl) => {
    const posterAnchor = seasonEl.querySelector<HTMLAnchorElement>('a.poster');

    return {
      title: posterAnchor?.getAttribute('title')?.trim() || '',
      posterURL: sharp(posterAnchor?.getAttribute('data-src')?.trim() || ''),
      path:
        (posterAnchor?.getAttribute('href') || '')
          .split('/')
          .filter((segment) => segment)
          .pop() || '',
      status: seasonEl.querySelector('.badge')?.textContent?.trim() || '',
    };
  });

  const animeDetails: AnimesDetails = {
    title,
    posterURL: sharp(posterURL),
    bannerURL: sharp(bannerURL, 'w1280'),
    genres,
    description,
    type,
    eps,
    seasonsNumber,
    seasons,
  };

  return animeDetails;
}
export async function getMovie(a: string) {
  const res = await fetch(`${baseURL()}movies/${a}`);
  const doc = parseHTML(await res.text());
  const p = doc.querySelector('.anime-card');
  const title = p?.querySelector('.image')?.getAttribute('title') || '';
  const posterURL = p?.querySelector('.image')?.getAttribute('data-src') || '';
  const bannerURL =
    doc.querySelector('.banner')?.getAttribute('data-src')?.trim() || '';
  const description =
    doc.querySelector('.content p')?.textContent?.trim() || '';
  const genres = Array.from(doc.querySelectorAll('.genres a')).map(
    (element) => element.textContent?.trim() || '',
  );

  const altTitle =
    doc.querySelector('.head-box .media-title h3')?.textContent?.trim() || '';

  const movie: Movie = {
    title,
    altTitle,
    posterURL: sharp(posterURL),
    bannerURL: sharp(bannerURL, 'w1280'),
    description,
    genres,
  };

  return movie;
}

export async function getSeason(s: string) {
  const res = await fetch(`${baseURL()}seasons/${s}`);
  const doc = parseHTML(await res.text());

  const p = doc.querySelector('.head-box');
  const heading =
    p?.querySelector('.media-title h1')?.textContent?.trim() || '';
  const title = seasonTitle(heading);
  const mal = p
    ?.querySelector('a[href*="myanimelist.net/anime/"]')
    ?.getAttribute('href')
    ?.match(/anime\/(\d+)/)?.[1];
  const series = decodeURIComponent(
    lastSegment(p?.querySelector('a[href*="/animes/"]')?.getAttribute('href')),
  );
  const bannerURL =
    doc.querySelector('.banner')?.getAttribute('data-src')?.trim() || '';
  const posterURL =
    doc.querySelector('.anime-card a')?.getAttribute('data-src')?.trim() || '';
  const genres = Array.from(doc.querySelectorAll('.genres a')).map(
    (element) => element.textContent?.trim() || '',
  );

  const description =
    doc.querySelector('.content p')?.textContent?.trim() || '';
  const status =
    doc.querySelector('a.btn.large.fluid')?.textContent?.trim() || 'Unknown';
  const episodesList = Array.from(doc.querySelectorAll('.episodes-lists li'));
  const eps: Ep[] = episodesList.map((epEl) => {
    const posterAnchor = epEl.querySelector<HTMLAnchorElement>('a.image');

    return {
      title: posterAnchor?.getAttribute('title')?.trim() || '',
      coverURL: sharp(posterAnchor?.getAttribute('data-src')?.trim() || ''),
      path:
        (posterAnchor?.getAttribute('href') || '')
          .split('/')
          .filter((segment) => segment)
          .pop() || '',
    };
  });

  const seasonsDetails: SeasonDetails = {
    title,
    malId: mal ? Number(mal) : null,
    series,
    posterURL: sharp(posterURL),
    bannerURL: sharp(bannerURL, 'w1280'),
    genres,
    status,
    description,
    eps,
  };

  return seasonsDetails;
}

/** The servers whose video the player can open, the preferred one first */
const hosts = [
  { name: 'mp4upload', label: 'Mp4upload', video: mp4uploadVideo },
  { name: 'ok', label: 'OK', video: okVideo },
  { name: 'vidmoly', label: 'Vidmoly', video: vidmolyVideo },
  { name: 'mega', label: 'Mega', video: megaPlayer, embed: true },
];
const qualities = [
  { name: 'fhd', label: '1080p' },
  { name: 'hd', label: '720p' },
  { name: 'sd', label: '480p' },
];

/**
 * The playable copies of an episode or movie, best quality first. The ones that
 * need the host's own player come last, whatever their quality.
 */
export async function getCopies(
  t: string,
  kind: 'episodes' | 'movies',
): Promise<Copy[]> {
  const res = await fetch(`${baseURL()}${kind}/${t}`);
  const doc = parseHTML(await res.text());
  const found = [...doc.querySelectorAll('ul.server-list li a')].map((el) => {
    const [host, quality] = (
      el.querySelector('.server')?.textContent?.trim().toLowerCase() ?? ''
    ).split(/\s+/);
    return {
      host: hosts.findIndex(({ name }) => name === host),
      quality: qualities.findIndex(({ name }) => name === quality),
      page: el.getAttribute('data-embed-url') ?? '',
    };
  });
  const last = (quality: number) =>
    quality === -1 ? qualities.length : quality;

  const copies = found
    .filter(({ host, page }) => host !== -1 && page)
    .sort(
      (a, b) =>
        Number(!!hosts[a.host].embed) - Number(!!hosts[b.host].embed) ||
        last(a.quality) - last(b.quality) ||
        a.host - b.host,
    )
    .map(({ host, quality, page }) => ({
      label: [hosts[host].label, qualities[quality]?.label]
        .filter(Boolean)
        .join(' '),
      host: hosts[host].name,
      embed: !!hosts[host].embed,
      page,
    }));
  // The label is how a copy is picked, so each needs its own
  return copies.filter(
    ({ label }, i) => copies.findIndex((copy) => copy.label === label) === i,
  );
}

/** Fails when the copy was removed, which is common for older ones */
export async function getVideo({ host, page }: Copy) {
  const { video } = hosts.find(({ name }) => name === host)!;
  return video(await embedAt(page));
}

export async function getM(t: string, nume: string) {
  const res = await fetch(`${baseURL()}movies/${t}`);
  const doc = parseHTML(await res.text());
  const selectedServer = doc.querySelector(
    `ul.server-list li a[data-nume="${nume}"]`,
  );
  const type = selectedServer?.getAttribute('data-type') || '';
  const post = selectedServer?.getAttribute('data-post') || '';

  const src = await getEmbed(selectedServer);
  const m: M = {
    type,
    post,
    nume,
    src,
  };
  return m;
}

export async function getMovieServers(t: string) {
  const res = await fetch(`${baseURL()}movies/${t}`);
  const doc = parseHTML(await res.text());
  const serverNume = Array.from(doc.querySelectorAll('ul.server-list li a'))
    .map((el) => el.getAttribute('data-nume') || '')
    .filter((nume) => nume);
  const serverName = Array.from(
    doc.querySelectorAll('ul.server-list li span.server'),
  )
    .map((el) => el.textContent?.trim() || '')
    .filter((name) => name);
  const servers: Server[] = serverNume.map((nume, index) => ({
    nume,
    name: serverName[index],
  }));
  return servers;
}
