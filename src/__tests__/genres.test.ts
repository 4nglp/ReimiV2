import * as atsumaru from '../renderer/ext/atsumaru';
import * as kolnovel from '../renderer/ext/kolnovel';
import { getGenre, getSeasonsOf } from '../renderer/sources/anime';
import { genresOf, siteGenre } from '../renderer/sources/genres';
import { prefs } from '../renderer/lib/store';

const asked: string[] = [];
const answer = (body: string, status = 200) => {
  window.fetch = (async (address: string) => {
    asked.push(decodeURIComponent(String(address)));
    return {
      ok: status < 400,
      status,
      text: async () => body,
      json: async () => JSON.parse(body),
    };
  }) as unknown as typeof fetch;
};
beforeEach(() => {
  asked.length = 0;
});

const card = (path: string, title: string) => `
  <div class="one-poster"><div class="wrap-poster">
    <a href="https://shahiid-anime.net/${path}/"><img src="/a-200x283.jpg"></a>
    <h2>${title}</h2>
  </div></div>`;

test.each([
  'anizone',
  'shahiid',
  'animerco',
  'atsumaru',
  'despair',
  '3asq',
  'despair-novels',
  'kolnovel',
  'novelphoenix',
])('each genre of %s is there once', (source) => {
  const ids = genresOf(source).flatMap((name) => siteGenre(source, name));
  expect(ids.length).toBeGreaterThan(5);
  expect(ids.every(Boolean)).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
});

test('what a site has not is refused, and a site without any has none', () => {
  expect(() => siteGenre('3asq', 'toString')).toThrow();
  expect(genresOf('lekmanga')).toEqual([]);
  expect(genresOf('constructor')).toEqual([]);
});

test('a series on Shahiid leads to its seasons, a movie to its page', async () => {
  answer(card('series/bebop', 'Bebop') + card('anime/film', 'Film'));
  expect(
    (await getGenre('shahiid', 'Action', 1)).map(({ to, note }) => [to, note]),
  ).toEqual([
    ['/shahiid/series/bebop', 'Series'],
    ['/shahiid/movies/film', 'Movie'],
  ]);
  answer(
    `<h1 class="box-title-h">مواسم Bebop مترجم</h1>${card('seasons/bebop-1', 'Bebop')}`,
  );
  expect(await getSeasonsOf('bebop')).toMatchObject({
    title: 'Bebop',
    seasons: [{ to: '/shahiid/seasons/bebop-1' }],
  });
});

test('past the last page there is nothing, but a missing genre is an error', async () => {
  answer('', 404);
  expect(await getGenre('shahiid', 'Action', 99)).toEqual([]);
  expect(await getGenre('animerco', 'Action', 99)).toEqual([]);
  expect(await kolnovel.getGenre(['action'], 99)).toEqual([]);
  await expect(getGenre('shahiid', 'Action', 1)).rejects.toThrow();
});

test('Atsumaru asks for tags and genres apart, and never for adult titles', async () => {
  answer('{"hits":[]}');
  prefs.set({ ...prefs.get(), hideAdult: true });
  await atsumaru.getGenre('39');
  await atsumaru.getGenre('t94', 2);
  expect(asked[0]).toContain('genreIds:=[39]');
  expect(asked[1]).toContain('tagIds:=[94]');
  asked.forEach((address) => {
    expect(address.replace(/\+/g, ' ')).toContain(atsumaru.allowedOf(true));
  });
});
