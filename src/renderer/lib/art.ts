import { useEffect, useState } from 'react';
import { anilistPage } from './anilist';
import { findArtwork, widePictures } from './artwork';
import { isAnime } from './continue';
import { isIncomplete, load } from './load';
import { SeriesItem, art } from './store';
import { safeDecode } from './text';
import * as animerco from '../ext/animerco';
import {
  getMovie,
  getSeason,
  getTitle,
  isSeasonSource,
} from '../sources/anime';
import { mangaSources } from '../sources/manga';

const KEEP = 7 * 24 * 60 * 60 * 1000;
const MAX_KEPT = 300;
/** Raise it when other pictures are chosen */
const VERSION = 7;

type Known = {
  bannerURL?: string;
  malId?: number | null;
  anilistURL?: string;
};

/** What its page says. Fails if AniList couldn't be asked. */
export async function about(item: SeriesItem): Promise<Known> {
  const [, source, kind, ...rest] = safeDecode(item.path).split('/');
  const slug = rest.join('/');
  if (!isAnime(item)) {
    const manga = await load(`details:${source}/${slug}`, () =>
      mangaSources[source].details(slug),
    );
    const known = {
      bannerURL: manga.bannerURL,
      malId: manga.animeId,
      anilistURL: manga.anilistURL,
    };
    if (isIncomplete(manga)) throw new Error('AniList did not answer');
    return known;
  }
  if (isSeasonSource(source)) {
    const anime = await getTitle(
      source,
      slug,
      kind === 'movies' ? kind : 'seasons',
    );
    if (isIncomplete(anime)) throw new Error('AniList did not answer');
    return { ...anime, anilistURL: anilistPage('anime', anime.id) };
  }
  if (kind === 'movies') {
    const movie = await load(`details:animerco/movies/${slug}`, () =>
      getMovie(slug),
    );
    if (isIncomplete(movie)) throw new Error('AniList did not answer');
    return {
      bannerURL: movie.bannerURL,
      anilistURL: anilistPage('anime', movie.id),
    };
  }
  let path = slug;
  if (kind === 'animes') {
    const series = await load(`scraped:animerco/animes/${slug}`, () =>
      animerco.getAnimes(slug),
    );
    if (!series.seasons[0]) return { bannerURL: series.bannerURL };
    path = series.seasons[0].path;
  }
  const season = await getSeason(path);
  if (isIncomplete(season)) throw new Error('AniList did not answer');
  return { ...season, anilistURL: anilistPage('anime', season.id) };
}

/** The wide pictures of a title, best first. Kept for a week. */
async function findPictures(item: SeriesItem): Promise<string[]> {
  const { bannerURL, malId } = await about(item);
  const artwork = malId ? await findArtwork(malId) : {};
  const pictures = isAnime(item)
    ? await widePictures(artwork, bannerURL)
    : [bannerURL, artwork.fanart].filter((url): url is string => !!url);
  if (isIncomplete(pictures)) return pictures;
  art.update((all) =>
    Object.fromEntries(
      [
        [item.path, { at: Date.now(), version: VERSION, pictures }] as const,
        ...Object.entries(all).filter(([path]) => path !== item.path),
      ].slice(0, MAX_KEPT),
    ),
  );
  return pictures;
}

/** Those that are kept, or else found now */
export async function picturesOf(item: SeriesItem) {
  const hit = art.get()[item.path];
  return hit?.version === VERSION && Date.now() - hit.at < KEEP
    ? hit.pictures
    : findPictures(item);
}

/**
 * The wide pictures of these titles, by path, as they come in. It stops once
 * `enough` titles have one, and asks for `atOnce` at a time.
 */
export function useArt(
  items: SeriesItem[],
  { enough = Infinity, atOnce = 3 } = {},
) {
  const kept = art.use();
  const [failed, setFailed] = useState<Record<string, true>>({});
  const key = items.map(({ path }) => path).join('\n');

  useEffect(() => {
    let active = true;
    const waiting = [...items];
    let having = 0;
    const work = async () => {
      while (active && having < enough && waiting.length) {
        const item = waiting.shift()!;
        try {
          // One after another, on purpose
          // eslint-disable-next-line no-await-in-loop
          const pictures = await picturesOf(item);
          if (pictures.length) having += 1;
        } catch (error) {
          console.error(error);
          if (active) setFailed((all) => ({ ...all, [item.path]: true }));
        }
      }
    };
    for (let i = 0; i < atOnce; i += 1) work();
    return () => {
      active = false;
    };
    // The paths identify them; the items are new objects every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enough, atOnce]);

  const having = items.filter(({ path }) => kept[path]?.pictures.length);
  return {
    pictures: kept,
    settled:
      having.length >= enough ||
      items.every(({ path }) => kept[path] || failed[path]),
  };
}
