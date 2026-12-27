import { pickResult } from '../renderer/lib/rankedAnime';

const media = (romaji: string, english: string, year: number) => ({
  id: 1,
  title: { romaji, english },
  synonyms: [],
  episodes: 12,
  seasonYear: year,
  startDate: { year },
});
const result = (title: string, note: string) => ({
  to: `/x/${title}/${note}`,
  title,
  posterURL: '',
  note,
});
const titleOf = (found: ReturnType<typeof pickResult>) => found?.title;

const second = media(
  'Jujutsu Kaisen 2nd Season',
  'Jujutsu Kaisen Season 2',
  2023,
);

test('the same season, by either name', () => {
  const list = [
    result('Jujutsu Kaisen', 'TV, 2020'),
    result('Jujutsu Kaisen Season 2', 'TV, 2023'),
  ];
  expect(titleOf(pickResult(second, list, false))).toBe(
    'Jujutsu Kaisen Season 2',
  );
});

test('another season is another anime, unless the site has them in one', () => {
  const list = [
    result('Jujutsu Kaisen', 'Movie, 2021'),
    result('Jujutsu Kaisen', 'TV, 2020'),
  ];
  expect(pickResult(second, list, false)).toBeNull();
  expect(pickResult(second, list, true)?.note).toBe('TV, 2020');
});

test('the same name from another year is another one', () => {
  const remake = media('Fruits Basket', 'Fruits Basket', 2019);
  expect(
    pickResult(remake, [result('Fruits Basket', 'TV, 2001')], false),
  ).toBeNull();
});

test('what has nothing of the name is left', () => {
  expect(pickResult(second, [result('Naruto', 'TV, 2002')], true)).toBeNull();
});
