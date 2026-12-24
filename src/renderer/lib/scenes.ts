import { useEffect, useState } from 'react';
import { Artwork, findArtwork } from './artwork';
import { Going } from './continue';
import { isIncomplete, load } from './load';
import { syncChapters, syncEpisodes } from './marks';
import { Scene, scenes } from './store';
import { countChapters, countEpisodes, safeDecode } from './text';
import { AnimeSeason, getMovie, getSeasonOf } from '../sources/anime';
import { mangaSources } from '../sources/manga';

const DAY = 24 * 60 * 60 * 1000;
const KEEP = 7 * DAY;
/** When AniList didn't answer */
const KEEP_INCOMPLETE = 10 * 60 * 1000;
const MAX_KEPT = 40;
const VERSION = 2;
/** AniList's banners are 1900 by 400. */
export const STRIP = 3;

const filled = (values: (string | undefined | false)[]) =>
  values.filter((value): value is string => !!value);

/** Too thin to fill the banner; so is one that can't be opened */
const isStrip = (url: string) =>
  new Promise<boolean>((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img.naturalWidth / img.naturalHeight > STRIP);
    img.onerror = () => resolve(true);
    img.src = url;
  });

const dated = (
  source: object,
  scene: Omit<Scene, 'at' | 'version'>,
): Scene => ({
  ...scene,
  version: VERSION,
  at: Date.now() - (isIncomplete(source) ? KEEP - KEEP_INCOMPLETE : 0),
});

async function describe(item: Going): Promise<Scene | null> {
  const [group, ...rest] = item.key.split('/');
  const path = rest.join('/');

  if (item.kind === 'manga') {
    const manga = await load(`details:${item.key}`, () =>
      mangaSources[group].details(path),
    );
    syncChapters(item.key, manga);
    const [art, strip] = await Promise.all([
      manga.animeId ? findArtwork(manga.animeId) : ({} as Artwork),
      // Nothing to choose from otherwise
      manga.animeId && manga.bannerURL ? isStrip(manga.bannerURL) : false,
    ]);
    return dated(manga, {
      // Its own art comes first, unless it is only a strip.
      pictures: strip
        ? filled([art.fanart, manga.bannerURL])
        : filled([manga.bannerURL, art.fanart]),
      coverURL: manga.largeCoverURL,
      logo: art.logo,
      description: manga.description,
      facts: filled([
        manga.type,
        manga.status,
        countChapters(manga.chapters.length),
        manga.pubYear,
        manga.score,
      ]),
      genres: manga.genres,
    });
  }

  const episode = safeDecode(item.path);
  const movie = group === 'movies';
  const anime = movie
    ? await load(`details:animerco/${item.key}`, () => getMovie(path))
    : await load(`season of:${path}/${episode}`, () =>
        getSeasonOf(path, episode),
      );
  if (!anime) return null;
  if (!movie) syncEpisodes(item.key, anime as AnimeSeason);
  const art = anime.malId ? await findArtwork(anime.malId) : {};
  return dated(anime, {
    pictures: filled([art.fanart, anime.bannerURL]),
    logo: art.logo,
    description: anime.description,
    facts: filled([
      anime.type || (movie && 'Movie'),
      anime.status,
      anime.episodes && !movie && countEpisodes(Number(anime.episodes)),
      anime.aired,
      anime.score,
    ]),
    genres: anime.genres,
  });
}

/** Seasons of one series are kept apart; its episodes are not */
const keyOf = ({ key, path }: Going) =>
  key.startsWith('animes/')
    ? `${key} ${safeDecode(path).split('-الحلقة')[0]}`
    : key;

/**
 * Pictures and facts for the open series and the one after it. They are kept
 * for a week, so the library has them the moment the app opens.
 */
export function useScene(item?: Going, after?: Going) {
  const kept = scenes.use();
  const [missing, setMissing] = useState('');
  const key = item && keyOf(item);

  useEffect(() => {
    let active = true;
    const prepare = async (wanted?: Going) => {
      if (!wanted || !active) return;
      const name = keyOf(wanted);
      const hit = scenes.get()[name];
      const current = hit?.version === VERSION;
      if (current && Date.now() - hit.at < KEEP) return;
      try {
        const scene = await describe(wanted);
        if (!scene) throw new Error(`Nothing is known about ${name}`);
        scenes.update((all) =>
          Object.fromEntries(
            [[name, scene] as [string, Scene]]
              .concat(Object.entries(all).filter(([other]) => other !== name))
              .slice(0, MAX_KEPT),
          ),
        );
      } catch (error) {
        console.error(error);
        if (active) setMissing(name);
      }
    };
    prepare(item).then(() => prepare(after));
    return () => {
      active = false;
    };
    // The keys identify them; the items are new objects every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, after && keyOf(after)]);

  const scene = key ? kept[key] : undefined;
  return { scene, settled: !!scene || missing === key };
}
