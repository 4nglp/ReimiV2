import { pickSeason } from '../renderer/lib/anilistAnime';

const media = (
  id: number,
  romaji: string,
  english = '',
  episodes = 12,
  synonyms: string[] = [],
) => ({ id, title: { romaji, english }, episodes, synonyms });
const pick = (title: string, list: ReturnType<typeof media>[], count = 12) =>
  pickSeason(title, count, list)?.id;

const overlord = [
  media(1, 'Overlord'),
  media(2, 'Overlord II'),
  media(3, 'Overlord III'),
];

test('the season that is meant, however its number is written', () => {
  expect(pick('Overlord', overlord)).toBe(1);
  expect(pick('Overlord Season 2', overlord)).toBe(2);
  expect(pick('Overlord 3rd Season', overlord)).toBe(3);
  expect(pick('Overlord IV', overlord)).toBeUndefined();
});

test('another part of the same series is not taken', () => {
  const list = [
    media(1, 'Seishun Buta Yarou wa Yumemiru Shoujo no Yume wo Minai'),
    media(2, 'Seishun Buta Yarou wa Bunny Girl Senpai no Yume wo Minai'),
  ];
  expect(
    pick('Seishun Buta Yarou wa Bunny Girl Senpai no Yume wo Minai', list),
  ).toBe(2);
  expect(
    pick('Seishun Buta Yarou wa Santa Claus no Yume wo Minai', list),
  ).toBeUndefined();
  const gates = [media(1, 'Steins;Gate'), media(2, 'Steins;Gate 0')];
  expect(pick('Steins,Gate Zero', gates)).toBe(2);
  expect(pick('Steins,Gate Zero', gates.slice(0, 1))).toBeUndefined();
});

test('a typo is forgiven', () => {
  const list = [
    media(1, 'Kaguya-sama wa Kokurasetai? Tensai-tachi no Renai Zunousen'),
  ];
  expect(
    pick('Kaguya-sama wa Kokurasetai? Tensai-tachi no Renai Zunousenn', list),
  ).toBe(1);
});

test('of two with one name, the one with as many episodes', () => {
  const list = [
    media(1, 'Fruits Basket', '', 26),
    media(2, 'Fruits Basket', '', 63),
  ];
  expect(pick('Fruits Basket', list, 63)).toBe(2);
  expect(pick('Fruits Basket', list, 25)).toBe(1);
});
