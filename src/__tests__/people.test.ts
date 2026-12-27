import {
  closePage,
  keepPage,
  openPage,
  pageOf,
  problemOf,
  readPerson,
  usernameFrom,
  usernameProblem,
} from '../renderer/lib/people';
import { CloudError } from '../renderer/lib/cloud';
import {
  cloudUser,
  favorites,
  me,
  posters,
  progress,
  publicPage,
  watching,
} from '../renderer/lib/store';

const mockAsk = jest.fn();
jest.mock('../renderer/lib/cloud', () => ({
  ...jest.requireActual('../renderer/lib/cloud'),
  askCloud: (...all: unknown[]) => mockAsk(...all),
}));
jest.mock('../renderer/ext/atsumaru', () => ({
  // Whatever is called "adult" is left out.
  suitable: async (ids: string[]) =>
    new Set(ids.filter((id) => !id.startsWith('adult'))),
}));

const mockPictures = jest.fn();
jest.mock('../renderer/lib/art', () => ({
  picturesOf: (item: { title: string }) => mockPictures(item.title),
}));

const CHARACTER =
  'https://s4.anilist.co/file/anilistcdn/character/large/b1-a.jpg';
const COVER = 'https://cdn.atsu.moe/static/posters/a.jpg';
const answer = (more = {}) => ({
  username: 'someone',
  listed: true,
  hidden: false,
  shows: ['favorites'],
  ...more,
});
const heart = (id: string, posterURL = COVER) => ({
  title: id,
  path: `/atsumaru/manga/${id}`,
  posterURL,
});

beforeEach(() => {
  localStorage.clear();
  mockAsk.mockReset();
  mockPictures.mockReset().mockResolvedValue([]);
  cloudUser.set({
    id: 'me',
    token: 't',
    refresh: 'r',
    until: 0,
    email: 'secret@example.com',
    name: 'Real Name',
    picture: 'https://lh3.googleusercontent.com/me=s96-c',
  } as never);
});

test('a username is made from the name, and checked', () => {
  expect(usernameFrom('4ngel ( Hamid Jr ).')).toBe('4ngel_hamid_jr');
  expect(usernameFrom('Ünï  çode')).toMatch(/^[a-z0-9_]+$/);
  expect(usernameFrom('مرحبا')).toBe('');
  expect(usernameProblem('4ngel_jr')).toBe('');
  ['ab', 'A b', 'x'.repeat(21), 'a-b', ''].forEach((name) =>
    expect(usernameProblem(name)).not.toBe(''),
  );
});

test("nothing from Google is shown, nor pictures of one's own", async () => {
  me.set({ picture: 'data:image/webp;base64,AAAA', banner: 'https://a.b/c' });
  const page = await pageOf('someone', ['favorites', 'stats', 'last']);
  expect(page).toMatchObject({ name: 'someone', bio: '' });
  expect(page.picture).toBeUndefined();
  expect(page.banner).toBeUndefined();
  expect(JSON.stringify(page)).not.toMatch(/Real|secret|google|AAAA|a\.b/);
});

test('only what was chosen is sent, and nothing for adults', async () => {
  me.set({ name: 'Me', picture: CHARACTER });
  favorites.set([heart('one'), heart('adult1'), heart('two', 'https://x.y/z')]);
  posters.set({ '/atsumaru/manga/one': 'https://my.own/poster.jpg' });
  progress.set({
    'atsumaru/adult2': {
      title: 'adult2',
      posterURL: COVER,
      chapterPath: '3',
      chapterTitle: 'Chapter 3',
      page: 1,
      total: 9,
      read: ['1', '2'],
      updatedAt: 1,
    },
  } as never);
  watching.set({
    'anizone/seasons/abc': {
      title: 'Show',
      posterURL: '',
      coverURL: 'https://anizone.to/a.jpg',
      path: 'anizone:3:abc',
      time: 10,
      duration: 1440,
      watched: ['anizone:1:abc'],
      updatedAt: 2,
    },
  } as never);
  const all = await pageOf('someone', ['favorites', 'stats', 'last']);
  expect(all.favorites).toEqual([
    expect.objectContaining({ title: 'two', coverURL: '' }),
    expect.objectContaining({ title: 'one', coverURL: COVER }),
  ]);
  expect(all.last).toEqual({
    watched: [
      expect.objectContaining({
        path: '/anizone/seasons/abc',
        note: 'Episode 3',
      }),
    ],
    read: [],
  });
  expect(all.stats).toMatchObject({ minutes: 24, manga: { parts: 2 } });
  expect(JSON.stringify(all)).not.toMatch(/adult|my\.own|updatedAt/);
  expect(Object.keys(await pageOf('someone', []))).toEqual([
    'name',
    'bio',
    'picture',
    'banner',
  ]);
});

test('the banner is of a title that others are shown', async () => {
  const wide = (name: string) =>
    `https://artworks.thetvdb.com/banners/${name}.jpg`;
  mockPictures.mockImplementation(async (title: string) => {
    if (title === 'broken') throw new Error('AniList did not answer');
    return title === 'none' ? [] : ['https://x.y/own.jpg', wide(title)];
  });
  favorites.set([heart('loved'), heart('none'), heart('broken')]);
  watching.set({
    'anizone/seasons/abc': {
      title: 'Show',
      posterURL: '',
      coverURL: '',
      path: 'anizone:3:abc',
      time: 10,
      duration: 1440,
      watched: [],
      updatedAt: 2,
    },
  } as never);
  const bannerOf = async (...shows: ('favorites' | 'last' | 'stats')[]) =>
    (await pageOf('someone', shows)).banner;
  expect(await bannerOf('favorites', 'last')).toBe(wide('Show'));
  expect(await bannerOf('favorites')).toBe(wide('loved'));
  expect(await bannerOf('stats')).toBeUndefined();

  me.set({ banner: wide('chosen') });
  expect(await bannerOf('last')).toBe(wide('chosen'));
  // One's own picture isn't sent, so it is as if there was none.
  me.set({ banner: 'data:image/webp;base64,AAAA' });
  expect(await bannerOf('last')).toBe(wide('Show'));
});

test('what others send is never trusted', () => {
  const entry = (more: object) => ({
    title: 'T',
    path: '/atsumaru/manga/ok',
    coverURL: COVER,
    note: 'n',
    ...more,
  });
  const person = readPerson({
    username: 'someone',
    name: 'x'.repeat(99),
    picture: 'https://evil.com/a.jpg',
    banner: 'https://artworks.thetvdb.com/banners/../../x.jpg',
    favorites: [
      entry({ coverURL: 'https://evil.com/?https://cdn.atsu.moe/a.jpg' }),
      entry({ path: '/settings' }),
      entry({ path: 'https://evil.com' }),
      entry({ path: '/anizone/movies/b', title: { a: 1 } }),
      null,
      5,
    ],
    last: 'no',
    stats: { minutes: 'NaN', anime: { parts: -4, titles: 1e999 } },
  })!;
  expect(person.name).toHaveLength(40);
  expect(person.picture).toBeUndefined();
  expect(person.banner).toBeUndefined();
  expect(person.favorites).toEqual([
    entry({ coverURL: '' }),
    { title: '', path: '/anizone/movies/b', coverURL: COVER, note: 'n' },
  ]);
  expect(person.watched).toEqual([]);
  expect(person.stats).toMatchObject({
    minutes: 0,
    anime: { parts: 0, titles: 0 },
  });
  [null, [], 'a', {}, { username: '../x' }].forEach((value) =>
    expect(readPerson(value)).toBeNull(),
  );
});

test('it follows what changes, but only while it is public', async () => {
  await keepPage();
  expect(mockAsk).not.toHaveBeenCalled();

  mockAsk.mockResolvedValue(answer());
  await openPage('someone', ['favorites']);
  await keepPage();
  expect(mockAsk).toHaveBeenCalledTimes(1);

  me.set({ name: 'New' });
  await keepPage();
  await keepPage();
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(mockAsk).toHaveBeenLastCalledWith('/rest/v1/rpc/update_page', {
    page: expect.objectContaining({ name: 'New' }),
  });

  mockAsk.mockResolvedValue(answer({ listed: false }));
  await closePage();
  me.set({ name: 'Newer' });
  await keepPage();
  expect(mockAsk).toHaveBeenCalledTimes(3);
  expect(publicPage.get()?.listed).toBe(false);
});

test('made private on another computer, it is so here too', async () => {
  mockAsk.mockResolvedValue(answer());
  await openPage('someone', []);
  me.set({ name: 'New' });
  mockAsk.mockResolvedValue(answer({ listed: false }));
  await keepPage();
  expect(publicPage.get()?.listed).toBe(false);
});

test('what went wrong is told apart', () => {
  expect(problemOf(new CloudError(409, '{"code":"23505"}'))).toBe('taken');
  expect(problemOf(new CloudError(404, '{"code":"PGRST202"}'))).toBe('missing');
  expect(problemOf(new CloudError(500, ''))).toBe('other');
  expect(problemOf(new TypeError('Failed to fetch'))).toBe('other');
});
