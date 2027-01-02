import { ChapterLink, ChapterPages, MangaDetails, MangaEntry } from '../types';
import * as asq from '../ext/3asq';
import * as atsumaru from '../ext/atsumaru';
import * as despair from '../ext/despair-manga';
import * as kolnovel from '../ext/kolnovel';
import * as lekmanga from '../ext/lekmanga';
import * as novelphoenix from '../ext/novelphoenix';
import {
  anilistPage,
  anilistTitle,
  findOnAniList,
  getFromAniList,
} from '../lib/anilist';
import { Artwork, findArtwork } from '../lib/artwork';
import { keepDetails, savedChapter, savedDetails } from '../lib/downloaded';
import { isIncomplete, load, markIncomplete } from '../lib/load';
import { online } from '../lib/online';
import { downloads } from '../lib/store';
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
  /** Read the most now, and ever, where the site says it */
  trending?: () => Promise<MangaEntry[]>;
  popular?: () => Promise<MangaEntry[]>;
  /** By what the site calls it, see `genres.ts` */
  genre?: (names: string[], page: number) => Promise<MangaEntry[]>;
  details: (manga: string) => Promise<MangaDetails>;
  /**
   * All of them, where they take long to get. `details` then has only the
   * newest here, and becomes `about` in `mangaSources`.
   */
  chapters?: (manga: string) => Promise<ChapterLink[]>;
  /** Says of which the names of all chapters came, where they come later */
  named?: {
    subscribe: (listener: () => void) => () => void;
    get: () => { path: string } | null;
  };
  /** All but its chapters, to show while those load; as `about:<id>/<manga>` */
  about?: (manga: string) => Promise<MangaDetails>;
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
    trending: asq.getTrending,
    popular: asq.getPopular,
    genre: ([name], page) => asq.getGenre(name, page),
    details: asq.getDetails3asq,
    chapter: asq.getChapter,
    search: asq.getResults,
  },
  despair: {
    name: 'Despair',
    anilist: true,
    pinned: despair.getPinnedEntries,
    latest: despair.getLatestUpdates,
    popular: despair.getMostRead,
    genre: ([name], page) => despair.getGenre(name, page),
    details: despair.getDetailsDespair,
    chapter: despair.getChapter,
    search: despair.getSearchResults,
  },
  atsumaru: {
    name: 'Atsumaru',
    anilist: true,
    pinned: atsumaru.getPopular,
    latest: atsumaru.getLatest,
    trending: atsumaru.getTrending,
    popular: atsumaru.getMostRead,
    genre: ([name], page) => atsumaru.getGenre(name, page),
    details: atsumaru.getDetails,
    chapter: atsumaru.getChapter,
    search: atsumaru.search,
  },
  'despair-novels': {
    name: 'Despair novels',
    novel: true,
    pinned: despair.getPopularNovels,
    latest: despair.getLatestNovels,
    popular: despair.getMostReadNovels,
    genre: ([name], page) => despair.getGenreOfNovels(name, page),
    details: despair.getNovel,
    chapter: despair.getNovelChapter,
    search: despair.searchNovels,
  },
  kolnovel: {
    name: 'Kolnovel',
    novel: true,
    pinned: kolnovel.getPopular,
    latest: kolnovel.getLatest,
    trending: kolnovel.getTrending,
    popular: kolnovel.getMostRead,
    genre: kolnovel.getGenre,
    details: kolnovel.getDetails,
    chapters: kolnovel.getChapters,
    chapter: kolnovel.getChapter,
    search: kolnovel.search,
  },
  novelphoenix: {
    name: 'Novel Phoenix',
    novel: true,
    pinned: novelphoenix.getPopular,
    latest: novelphoenix.getLatest,
    trending: novelphoenix.getTrending,
    popular: novelphoenix.getMostRead,
    genre: ([name], page) => novelphoenix.getGenre(name, page),
    details: novelphoenix.getDetails,
    chapters: novelphoenix.getChapters,
    named: novelphoenix.named,
    chapter: novelphoenix.getChapter,
    search: novelphoenix.search,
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
  trending:
    site.trending && (async () => (await site.trending!()).map(englishEntry)),
  popular:
    site.popular && (async () => (await site.popular!()).map(englishEntry)),
  genre:
    site.genre &&
    (async (names, page) => (await site.genre!(names, page)).map(englishEntry)),
  details: async (manga) => englishDetails(await site.details(manga)),
  search:
    site.search &&
    (async (query) => (await site.search!(query)).map(englishEntry)),
});

/** By their number where the source knows it, and by their name otherwise */
async function findEach(
  list: Pick<MangaEntry, 'title' | 'type' | 'anilistId'>[],
) {
  const byId = await getFromAniList(list.map(({ anilistId }) => anilistId));
  const others = list.filter(({ anilistId }) => !anilistId);
  const byName = await findOnAniList(
    others.map(({ title, type }) => anilistTitle(title, type)),
  );
  return {
    found: list.map((item, i) =>
      item.anilistId ? byId.found[i] : byName.found[others.indexOf(item)],
    ),
    complete: byId.complete && byName.complete,
  };
}

/** Goes over a source that is already in English. */
const withAniList = (site: MangaSource): MangaSource => ({
  ...site,
  pinned: async () => {
    const entries = (await site.pinned()).slice(0, MAX_PINNED);
    const { found, complete } = await findEach(entries);
    const result = entries.map((entry, i) => withAniListEntry(entry, found[i]));
    return complete ? result : markIncomplete(result);
  },
  latest: async (page) =>
    (await site.latest(page)).map((entry) => withAniListEntry(entry, null)),
  trending:
    site.trending &&
    (async () =>
      (await site.trending!()).map((entry) => withAniListEntry(entry, null))),
  popular:
    site.popular &&
    (async () =>
      (await site.popular!()).map((entry) => withAniListEntry(entry, null))),
  genre:
    site.genre &&
    (async (names, page) =>
      (await site.genre!(names, page)).map((entry) =>
        withAniListEntry(entry, null),
      )),
  details: async (manga) => {
    const details = await site.details(manga);
    const { found, complete } = await findEach([details]);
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

type Novel = Pick<MangaDetails, 'anilistId' | 'names'>;

/**
 * Some novels say themselves which one they are there. The others are looked
 * for by their names, the likelier one first.
 */
async function findNovels(novels: Novel[]) {
  const { found, complete } = await getFromAniList(
    novels.map(({ anilistId }) => anilistId),
  );
  let whole = complete;
  const search = async (nth: number) => {
    const missing = novels.flatMap(({ anilistId, names }, i) =>
      !anilistId && !found[i] && names?.[nth] ? [{ i, name: names[nth] }] : [],
    );
    if (!missing.length || !whole) return;
    const answer = await findOnAniList(
      missing.map(({ name }) => anilistTitle(name, 'Novel')),
    );
    whole &&= answer.complete;
    missing.forEach(({ i }, n) => {
      found[i] = answer.found[n];
    });
  };
  await search(0);
  await search(1);
  return { found, complete: whole };
}

const withNovels = (site: MangaSource): MangaSource => ({
  ...site,
  pinned: async () => {
    const entries = await site.pinned();
    const { found, complete } = await findNovels(entries);
    const result = entries.map((entry, i) => withNovelInfo(entry, found[i]));
    return complete ? result : markIncomplete(result);
  },
  details: async (novel) => {
    const details = await site.details(novel);
    // Without it the page still has everything but its banner.
    const artOf = (animeId?: number) =>
      animeId ? findArtwork(animeId).catch(() => null) : ({} as Artwork);
    const known = artOf(details.animeId);
    const {
      found: [media],
      complete,
    } = await findNovels([details]);
    const result = withNovelInfo(details, media);
    result.anilistURL ||= anilistPage('manga', media?.id);
    const art = await (details.animeId ? known : artOf(result.animeId));
    result.bannerURL ||= art?.fanart;
    return complete && art ? result : markIncomplete(result);
  },
});

/** Its chapters come on their own, so the rest can be shown before them. */
const inTwoSteps = (id: string, site: MangaSource): MangaSource => ({
  ...site,
  about: site.details,
  details: async (manga) => {
    const [about, chapters] = await Promise.all([
      load(`about:${id}/${manga}`, () => site.details(manga)),
      site.chapters!(manga),
    ]);
    const result = { ...about, chapters };
    return isIncomplete(about) || isIncomplete(chapters)
      ? markIncomplete(result)
      : result;
  },
});

/**
 * What is saved is read from the computer. The title's page is only taken from
 * there when the site can't be reached, as new chapters come out.
 */
const withDownloads = (id: string, site: MangaSource): MangaSource => ({
  ...site,
  details: async (manga) => {
    const key = `${id}/${manga}`;
    // Some networks lead nowhere without saying so, which takes long to tell.
    const known = online.get() ? null : await savedDetails(key);
    if (known) return markIncomplete(known);
    try {
      const details = await site.details(manga);
      if (downloads.get()[key]) keepDetails(key, details).catch(console.error);
      return details;
    } catch (error) {
      const saved = await savedDetails(key);
      if (!saved) throw error;
      return markIncomplete(saved);
    }
  },
  chapter: async (manga, chapter) =>
    (await savedChapter(`${id}/${manga}`, chapter)) ??
    site.chapter(manga, chapter),
});

const complete = (id: string, site: MangaSource) => {
  const english = inEnglish(site);
  if (site.novel) {
    const novels = withNovels(english);
    return site.chapters ? inTwoSteps(id, novels) : novels;
  }
  return site.anilist ? withAniList(english) : english;
};

export const mangaSources: Record<string, MangaSource> = Object.fromEntries(
  Object.entries(sites).map(([id, site]) => [
    id,
    withDownloads(id, complete(id, site)),
  ]),
);

/** Of a source, or of a key or a route that begins with one */
/** Its chapters and status alone, without asking AniList */
export async function getChaptersOf(id: string, manga: string) {
  const { chapters, status } = englishDetails(await sites[id].details(manga));
  return { parts: chapters, done: status === 'Completed' };
}

export const isNovel = (path: string) =>
  !!mangaSources[path.replace(/^\//, '').split('/')[0]]?.novel;
