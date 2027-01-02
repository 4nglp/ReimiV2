import { load } from './load';
import { prefs } from './store';
import {
  getAniZoneFeatured,
  getFeatured,
  getLatest,
  getShahiidFeatured,
} from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { isOn } from '../sources/shown';

/** What the sources' pages open with, under the names they load it by */
const lists: [string, () => Promise<unknown>][] = [
  ['latest:atsumaru/1', () => mangaSources.atsumaru.latest(1)],
  ['latest:despair/1', () => mangaSources.despair.latest(1)],
  ['latest:despair-novels/1', () => mangaSources['despair-novels'].latest(1)],
  ['latest:kolnovel/1', () => mangaSources.kolnovel.latest(1)],
  ['latest:novelphoenix/1', () => mangaSources.novelphoenix.latest(1)],
  ['latest:3asq/1', () => mangaSources['3asq'].latest(1)],
  ['latest:anizone/1', () => getLatest('anizone', 1)],
  ['latest:shahiid/1', () => getLatest('shahiid', 1)],
  ['latest:animerco/1', () => getLatest('animerco', 1)],
];
/** These take many requests each, and AniList's */
const banners: [string, () => Promise<unknown>][] = [
  ['pinned:atsumaru', mangaSources.atsumaru.pinned],
  ['pinned:despair-novels', mangaSources['despair-novels'].pinned],
  ['pinned:despair', mangaSources.despair.pinned],
  ['pinned:3asq', mangaSources['3asq'].pinned],
  ['featured:anizone', getAniZoneFeatured],
  ['featured:shahiid', getShahiidFeatured],
  ['featured:animerco', getFeatured],
  // These look up all of their titles by name, which leaves the least for others.
  ['pinned:kolnovel', mangaSources.kolnovel.pinned],
  ['pinned:novelphoenix', mangaSources.novelphoenix.pinned],
];

/** One request each. Those for anime search the site, so they wait. */
const rankings = Object.entries(mangaSources).flatMap(([id, site]) =>
  (['trending', 'popular'] as const).flatMap(
    (ranking): [string, () => Promise<unknown>][] => {
      const fetcher = site[ranking];
      return fetcher ? [[`${ranking}:${id}`, fetcher]] : [];
    },
  ),
);

/**
 * Loads the page of every source that is on in the background, once the app is
 * open. One that fails says so on its own page, where it is tried again.
 */
export default async function warmSources() {
  const quietly = ([key, fetcher]: [string, () => Promise<unknown>]) =>
    load(key, fetcher).catch(() => undefined);
  // By "latest:<source>/1" or "pinned:<source>"
  const isWanted = ([key]: [string, unknown]) =>
    isOn(key.replace(/^\w+:|\/1$/g, '')) &&
    !prefs.get().sectionsOff.includes(key.split(':')[0]);
  await Promise.all(lists.filter(isWanted).map(quietly));
  // One after another, to leave room for the page that is open.
  const others = [...banners, ...rankings].filter(isWanted);
  await others.reduce<Promise<unknown>>(
    (before, list) => before.then(() => quietly(list)),
    Promise.resolve(),
  );
}
