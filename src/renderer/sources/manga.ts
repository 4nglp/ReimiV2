import { ChapterPages, MangaDetails, MangaEntry } from '../types';
import * as asq from '../ext/3asq';
import * as despair from '../ext/despair-manga';
import * as lekmanga from '../ext/lekmanga';
import { anilistTitle, findOnAniList, getFromAniList } from '../lib/anilist';
import { Artwork, findArtwork } from '../lib/artwork';
import { markIncomplete } from '../lib/load';
import {
  englishDetails,
  englishEntry,
  withAniListDetails,
  withAniListEntry,
  withNovelInfo,
} from '../lib/english';

/** Adding a manga site to the app means adding an entry to `sites`. */
export type MangaSource = {
  name: string;
  /** Take everything but titles and chapters from AniList, in English */
  anilist?: boolean;
  /** Its chapters are text, and open in the text reader */
  novel?: boolean;
  pinned: () => Promise<MangaEntry[]>;
  latest: (page: number) => Promise<MangaEntry[]>;
  details: (manga: string) => Promise<MangaDetails>;
  chapter: (manga: string, chapter: string) => Promise<ChapterPages>;
  search?: (query: string) => Promise<MangaEntry[]>;
};

type OldLatest = {
  title: string;
  path: string;
  posterUrl: string;
  latestChapter: string;
};

/** Sources that only give the newest chapter's title, without a link to it */
const toEntry = ({ latestChapter, ...entry }: OldLatest): MangaEntry => ({
  ...entry,
  chapters: [{ title: latestChapter, path: '' }],
});

/** AniList answers 30 titles a minute; the shelf shows no more than this. */
const MAX_PINNED = 10;

const sites: Record<string, MangaSource> = {
  '3asq': {
    name: '3asq',
    anilist: true,
    pinned: asq.getPinnedEntries,
    latest: asq.getEntries3asq,
    details: asq.getDetails3asq,
    chapter: asq.getChapter,
    search: asq.getResults,
  },
  despair: {
    name: 'Despair',
    anilist: true,
    pinned: despair.getPinnedEntries,
    latest: despair.getLatestUpdates,
    details: despair.getDetailsDespair,
    chapter: despair.getChapter,
    search: despair.getSearchResults,
  },
  'despair-novels': {
    name: 'Despair novels',
    novel: true,
    pinned: despair.getPopularNovels,
    latest: despair.getLatestNovels,
    details: despair.getNovel,
    chapter: despair.getNovelChapter,
    search: despair.searchNovels,
  },
  lekmanga: {
    name: 'Lek Manga',
    pinned: async () => lekmanga.getPinnedEntries(),
    latest: async (page) =>
      (await lekmanga.getEntriesLekManga(page)).map(toEntry),
    details: lekmanga.getDetailsLek,
    chapter: async (manga, chapter) => {
      const { title, pages } = await lekmanga.getChapter(manga, chapter);
      return { title: title ?? '', pages };
    },
  },
};

const inEnglish = (site: MangaSource): MangaSource => ({
  ...site,
  pinned: async () => (await site.pinned()).map(englishEntry),
  latest: async (page) => (await site.latest(page)).map(englishEntry),
  details: async (manga) => englishDetails(await site.details(manga)),
  search:
    site.search &&
    (async (query) => (await site.search!(query)).map(englishEntry)),
});

/** Goes over a source that is already in English. */
const withAniList = (site: MangaSource): MangaSource => ({
  ...site,
  pinned: async () => {
    const entries = (await site.pinned()).slice(0, MAX_PINNED);
    const { found, complete } = await findOnAniList(
      entries.map(({ title, type }) => anilistTitle(title, type)),
    );
    const result = entries.map((entry, i) => withAniListEntry(entry, found[i]));
    return complete ? result : markIncomplete(result);
  },
  latest: async (page) =>
    (await site.latest(page)).map((entry) => withAniListEntry(entry, null)),
  details: async (manga) => {
    const details = await site.details(manga);
    const { found, complete } = await findOnAniList([
      anilistTitle(details.title, details.type),
    ]);
    const result = withAniListDetails(details, found[0]);
    return complete ? result : markIncomplete(result);
  },
  search:
    site.search &&
    (async (query) =>
      (await site.search!(query)).map((entry) =>
        withAniListEntry(entry, null),
      )),
});

/** Novels say themselves which one they are there, if they are known. */
const withNovels = (site: MangaSource): MangaSource => ({
  ...site,
  pinned: async () => {
    const entries = await site.pinned();
    const { found, complete } = await getFromAniList(
      entries.map(({ anilistId }) => anilistId),
    );
    const result = entries.map((entry, i) => withNovelInfo(entry, found[i]));
    return complete ? result : markIncomplete(result);
  },
  details: async (novel) => {
    const details = await site.details(novel);
    const { animeId } = details;
    const [{ found, complete }, art] = await Promise.all([
      getFromAniList([details.anilistId]),
      // Without it the page still has everything but its banner.
      animeId ? findArtwork(animeId).catch(() => null) : ({} as Artwork),
    ]);
    const result = withNovelInfo(details, found[0]);
    result.bannerURL ||= art?.fanart;
    return complete && art ? result : markIncomplete(result);
  },
});

const complete = (site: MangaSource) => {
  if (site.novel) return withNovels(inEnglish(site));
  return site.anilist ? withAniList(inEnglish(site)) : inEnglish(site);
};

export const mangaSources: Record<string, MangaSource> = Object.fromEntries(
  Object.entries(sites).map(([id, site]) => [id, complete(site)]),
);

/** Of a source, or of a key or a route that begins with one */
export const isNovel = (path: string) =>
  !!mangaSources[path.replace(/^\//, '').split('/')[0]]?.novel;
