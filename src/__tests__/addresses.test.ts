import { readFileSync } from 'fs';
import {
  HOMES,
  originOf,
  lookForAddresses,
  movedTo,
  readList,
} from '../renderer/lib/addresses';
import { peek, remember } from '../renderer/lib/load';
import { addresses } from '../renderer/lib/store';
import { sourcesOf } from '../renderer/lib/pictures';
import { getResults, pageURL } from '../renderer/ext/animerco';

const answer = (value: unknown, ok = true) => {
  const ask = jest.fn((url: string) =>
    Promise.resolve({
      ok,
      url,
      json: async () => value,
      text: async () => '',
    }),
  );
  global.fetch = ask as never;
  return ask;
};

beforeEach(() => {
  localStorage.clear();
  AbortSignal.timeout ??= () => new AbortController().signal;
});

test('the list on the website can be read, and has every site', () => {
  const list = JSON.parse(readFileSync('docs/sources.json', 'utf8'));
  expect(Object.keys(readList(list)).sort()).toEqual(Object.keys(HOMES).sort());
});

test('only whole sites that the app knows are taken', () => {
  expect(
    readList({
      '3asq': 'https://3asq.new/',
      kolnovel: 'http://kolnovel.com',
      shahiid: 'https://a.b/path',
      despair: 'https://user@evil.com',
      animerco: 5,
      other: 'https://other.com',
    }),
  ).toEqual({ '3asq': 'https://3asq.new' });
  expect(readList(null)).toEqual({});
  expect(readList('x')).toEqual({});
});

test('an old list does not bring back an address the app knows is gone', () => {
  expect(readList({ anizone: 'https://anizone.to/' })).toEqual({});
  addresses.set({ anizone: 'https://anizone.to' });
  expect(originOf('anizone')).toBe(HOMES.anizone);
});

test('a site that moved is asked at its new address at once', async () => {
  expect(pageURL('x', 'movies')).toBe('https://jet.animerco.org/movies/x/');
  remember('latest:animerco/1', ['old']);
  remember('latest:3asq/1', ['old']);
  answer({ ...HOMES, animerco: 'https://moon.animerco.org' });
  await lookForAddresses();
  expect(pageURL('x', 'movies')).toBe('https://moon.animerco.org/movies/x/');
  expect(peek('latest:animerco/1')).toBeUndefined();
  expect(peek('latest:3asq/1')).toEqual(['old']);
  const ask = answer({});
  await getResults('solo');
  expect(ask.mock.calls[0][0]).toBe('https://moon.animerco.org/?s=solo');
});

test('what was known stays when the list is out of reach', async () => {
  addresses.set({ '3asq': 'https://3asq.new' });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  answer({}, false);
  await lookForAddresses();
  expect(originOf('3asq')).toBe('https://3asq.new');
  global.fetch = jest.fn(() => Promise.reject(new Error('off'))) as never;
  await lookForAddresses();
  expect(originOf('3asq')).toBe('https://3asq.new');
});

test('pictures from before are looked for at the new address too', () => {
  const cover = 'https://3asq.online/a/b.jpg';
  expect(movedTo(cover)).toBeUndefined();
  expect(sourcesOf(cover)).toEqual([cover]);
  addresses.set({ '3asq': 'https://3asq.new' });
  expect(sourcesOf(cover)).toEqual(['https://3asq.new/a/b.jpg', cover]);
  expect(movedTo('https://3asq.online.evil.com/a.jpg')).toBeUndefined();
  // From before the address in the app was changed
  expect(movedTo('https://anizone.to/a.jpg')).toBe('https://anizone.st/a.jpg');
});
