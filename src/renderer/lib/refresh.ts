import { useEffect } from 'react';
import { getSeasonOf, isSeasonSource } from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { catchUpAnime, catchUpManga } from './catchUp';
import { load } from './load';
import { syncChapters, syncEpisodes } from './marks';
import { online } from './online';
import { watching } from './store';

/** Once each time the app is open */
const checked = new Set<string>();

async function refresh(key: string) {
  const [group, ...rest] = key.split('/');
  const path = rest.join('/');
  if (group === 'movies') return;
  if (group === 'animes' || isSeasonSource(group)) {
    const { path: episode } = watching.get()[key];
    const season = await load(`season of:${path}/${episode}`, () =>
      getSeasonOf(path, episode),
    );
    if (!season) return;
    syncEpisodes(key, season);
    await catchUpAnime(season.key, season);
  } else if (mangaSources[group]) {
    const details = await load(`details:${key}`, () =>
      mangaSources[group].details(path),
    );
    syncChapters(key, details);
    await catchUpManga(key, details);
  }
}

/**
 * Looks for new chapters and episodes of these, and for how far one is on
 * AniList: one series after another, so
 * the sites aren't asked for everything at once.
 */
export default function useRefreshed(items: { key: string }[]) {
  const keys = items.map(({ key }) => key).join('|');
  const isOnline = online.use();
  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!isOnline) return;
      for (const key of keys ? keys.split('|') : []) {
        if (!active) return;
        if (!checked.has(key)) {
          checked.add(key);
          // eslint-disable-next-line no-await-in-loop
          await refresh(key).catch((error) => {
            checked.delete(key);
            console.error(error);
          });
        }
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [keys, isOnline]);
}
