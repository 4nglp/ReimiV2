import {
  isFavorite,
  setFavorite,
  syncFavorite,
} from '../renderer/lib/favorites';
import { adopt, withoutPage } from '../renderer/lib/given';
import {
  account,
  favorites,
  given,
  prefs,
  sent,
  waiting,
} from '../renderer/lib/store';
import { getFavorites } from '../renderer/lib/profile';
import { sendHeart } from '../renderer/lib/tracking';
import { Title } from '../renderer/types';

const item = (path: string, id?: number) => ({
  title: path,
  posterURL: 'x',
  path,
  anilistURL: id ? `https://anilist.co/anime/${id}` : undefined,
});
const paths = () => favorites.get().map(({ path }) => path);

/** What AniList has, instead of a real account */
let there: { type: string; format: string; isFavourite: boolean };
let changes: string[];

// jsdom doesn't have it.
AbortSignal.timeout ??= () => new AbortController().signal;

beforeEach(() => {
  favorites.set([]);
  sent.set([]);
  given.set([]);
  waiting.set({});
  prefs.update((prev) => ({ ...prev, track: true }));
  account.set({ token: 't', id: 1, name: 'x' });
  there = { type: 'ANIME', format: 'TV', isFavourite: false };
  changes = [];
  global.fetch = jest.fn(async (_: string, { body }: { body: string }) => {
    const { query } = JSON.parse(body);
    if (query.startsWith('mutation')) {
      changes.push(query.match(/ToggleFavourite\((\w+)/)[1]);
      there.isFavourite = !there.isFavourite;
    }
    const data = { Media: { id: 7, title: { romaji: 'X' }, ...there } };
    return { ok: true, status: 200, json: async () => ({ data }) };
  }) as unknown as typeof fetch;
});

test('given and taken away, with a way back to its place', () => {
  ['/a', '/b', '/c'].forEach((path) => setFavorite(item(path), true));
  setFavorite(item('/a'), true);
  expect(paths()).toEqual(['/a', '/b', '/c']);
  const undo = setFavorite(item('/b'), false);
  setFavorite(item('/d'), true);
  undo();
  expect(paths()).toEqual(['/a', '/b', '/c', '/d']);
});

test('a title with two pages has one heart', () => {
  setFavorite(item('/season'), true, ['/season', '/series']);
  expect(isFavorite(favorites.get(), ['/series', '/season'])).toBe(true);
  setFavorite(item('/series'), false, ['/series', '/season']);
  expect(paths()).toEqual([]);
});

test('keeps up with its page, but forgets nothing', () => {
  setFavorite(item('/a', 7), true);
  syncFavorite({ ...item('/a'), title: 'New' }, ['/a']);
  expect(favorites.get()[0]).toMatchObject({
    title: 'New',
    anilistURL: 'https://anilist.co/anime/7',
  });
});

const send = (path: string, id = 7) =>
  sendHeart(path, { title: path, anilistURL: item(path, id).anilistURL }, 't');

test('AniList is only told what it does not know', async () => {
  setFavorite(item('/a', 7), true);
  await send('/a');
  await send('/a');
  expect(changes).toEqual(['animeId']);
  setFavorite(item('/a'), false);
  await send('/a');
  expect(there.isFavourite).toBe(false);
  await send('/a');
  expect(changes).toHaveLength(2);
});

test('stays a favorite there while another site has it', async () => {
  there.isFavourite = true;
  setFavorite(item('/other', 7), true);
  await send('/a');
  expect(changes).toEqual([]);
});

test('a novel is not sent as its manga', async () => {
  there = { type: 'MANGA', format: 'MANGA', isFavourite: false };
  setFavorite(item('/kolnovel/manga/x', 7), true);
  await send('/kolnovel/manga/x');
  expect(changes).toEqual([]);
  there.format = 'NOVEL';
  await send('/kolnovel/manga/x');
  expect(changes).toEqual(['mangaId']);
});

const title = (id: number, more: Partial<Title> = {}): Title => ({
  id,
  type: 'ANIME',
  romaji: `Romaji ${id}`,
  name: `Name ${id}`,
  synonyms: [],
  coverURL: 'x',
  note: 'TV, 2020',
  total: 12,
  ...more,
});
const left = () =>
  withoutPage(given.get(), favorites.get(), waiting.get()).map(({ id }) => id);

test('those given on AniList get their heart once their page is opened', () => {
  given.set([title(7), title(70)]);
  expect(left()).toEqual([7, 70]);
  adopt(item('/shahiid/seasons/a', 7));
  expect(paths()).toEqual(['/shahiid/seasons/a']);
  expect(left()).toEqual([70]);
  // The same title on another site, and one without a heart
  adopt(item('/animerco/animes/a', 7));
  adopt(item('/animerco/animes/b', 8));
  expect(paths()).toHaveLength(1);
});

test('one taken away here does not come back', async () => {
  given.set([title(7)]);
  adopt(item('/a', 7));
  setFavorite(item('/a'), false);
  const favorite = { title: 'a', anilistURL: item('/a', 7).anilistURL };
  waiting.set({ 'favorite:/a': { at: 0, paths: [], favorite } });
  adopt(item('/a', 7));
  expect(left()).toEqual([]);
  expect(paths()).toEqual([]);
  there.isFavourite = true;
  await send('/a');
  expect(given.get()).toEqual([]);
});

test('none is adopted while AniList is not told', () => {
  given.set([title(7)]);
  prefs.update((prev) => ({ ...prev, track: false }));
  adopt(item('/a', 7));
  expect(paths()).toEqual([]);
});

test('a novel and its manga are two titles', () => {
  given.set([title(7, { type: 'MANGA', note: 'Manga, 2020' })]);
  const page = (path: string) => ({
    ...item(path),
    anilistURL: 'https://anilist.co/manga/7',
  });
  adopt(page('/kolnovel/manga/x'));
  expect(paths()).toEqual([]);
  adopt(page('/3asq/manga/x'));
  expect(paths()).toEqual(['/3asq/manga/x']);
});

test('a favorite whose AniList page is not known yet is told by name', () => {
  given.set([title(7)]);
  setFavorite({ ...item('/a'), title: 'name 7' }, true);
  expect(left()).toEqual([]);
});

test('all pages of favorites, and the old ones when a page fails', async () => {
  const media = (id: number) => ({
    id,
    type: 'ANIME',
    format: 'TV',
    title: { romaji: 'X', english: null },
    synonyms: [],
    coverImage: { large: 'x' },
    startDate: { year: 2020 },
  });
  let broken = false;
  global.fetch = jest.fn(async (_: string, { body }: { body: string }) => {
    const { page } = JSON.parse(body).variables;
    if (broken && page > 1) throw new Error('offline');
    const favourites = {
      anime: { pageInfo: { hasNextPage: page < 2 }, nodes: [media(page)] },
      manga: { pageInfo: { hasNextPage: false }, nodes: [] },
    };
    const data = { User: { favourites } };
    return { ok: true, status: 200, json: async () => ({ data }) };
  }) as unknown as typeof fetch;
  const ids = async () =>
    (await getFavorites(1, 't', [title(9)])).map(({ id }) => id);
  expect(await ids()).toEqual([1, 2]);
  broken = true;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(await ids()).toEqual([1, 9]);
});
