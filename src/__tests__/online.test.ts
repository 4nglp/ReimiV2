import {
  checkOnline,
  online,
  opensOffline,
  whenOnline,
} from '../renderer/lib/online';
import { sourcesOf } from '../renderer/lib/pictures';
import { downloads, pictures } from '../renderer/lib/store';

const answer = (reached: (url: string) => boolean) => {
  global.fetch = (async (url: string) => {
    if (!reached(url)) throw new TypeError('Failed to fetch');
    return {};
  }) as unknown as typeof fetch;
};

beforeEach(() => {
  localStorage.clear();
  online.set(true);
});

test('it is offline only when nothing at all answers', async () => {
  answer((url) => url.includes('anilist'));
  expect(await checkOnline()).toBe(true);
  answer(() => false);
  expect(await checkOnline()).toBe(false);
  expect(online.get()).toBe(false);
});

test('it comes back after there was no network at all', async () => {
  const network = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  answer(() => false);
  expect(await checkOnline()).toBe(false);
  network.mockReturnValue(true);
  answer(() => true);
  expect(await checkOnline()).toBe(true);
  // Windows can be late to notice, or wrong.
  network.mockReturnValue(false);
  expect(await checkOnline()).toBe(true);
  network.mockRestore();
});

test('what waits for a connection goes on once it is back', async () => {
  online.set(false);
  let back = false;
  const waiting = whenOnline().then(() => {
    back = true;
  });
  await Promise.resolve();
  expect(back).toBe(false);
  answer(() => true);
  await checkOnline();
  await waiting;
  expect(back).toBe(true);
});

test('the app itself and what is downloaded open without one', () => {
  downloads.set({
    'atsumaru/one piece': {
      title: 'One Piece',
      posterURL: '',
      chapters: { '1': { title: '1', place: 1, bytes: 1, at: 1 } },
    },
  });
  [
    '/',
    '/?q=one',
    '/favorites',
    '/category/Watching',
    '/downloads',
    '/settings',
    '/atsumaru/manga/one%20piece',
    '/atsumaru/read/one%20piece/1',
  ].forEach((path) => expect([path, opensOffline(path)]).toEqual([path, true]));
  [
    '/atsumaru',
    '/atsumaru/search?q=one',
    '/atsumaru/read/one%20piece/2',
    '/atsumaru/manga/naruto',
    '/anizone/seasons/abc',
    '/es/anizone:1:abc',
    '/profile',
    'https://anilist.co/manga/1',
  ].forEach((path) =>
    expect([path, opensOffline(path)]).toEqual([path, false]),
  );
});

test('kept pictures stand in, and come first without a connection', () => {
  pictures.set({ 'https://b': 'reimi-download://b' });
  expect(sourcesOf('https://a#https://b')).toEqual([
    'https://a',
    'https://b',
    'reimi-download://b',
  ]);
  online.set(false);
  expect(sourcesOf('https://a#https://b')[0]).toBe('reimi-download://b');
  expect(sourcesOf(undefined)).toEqual([]);
});
