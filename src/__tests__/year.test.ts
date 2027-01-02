import {
  Kept,
  atYearsEnd,
  genresOf,
  inOtherWords,
  isSeason,
  nextLook,
  yearOf,
} from '../renderer/lib/year';

const on = (year: number, month: number, day = 1) =>
  new Date(year, month - 1, day).getTime();
const item = (key: string, done: number, updatedAt: number, more = {}): Kept =>
  ({
    kind: key.startsWith('anizone') ? 'anime' : 'manga',
    key,
    title: key,
    coverURL: '',
    done,
    minutes: 0,
    updatedAt,
    ...more,
  }) as Kept;
const keysOf = (items: Kept[]) => items.map(({ key, done }) => [key, done]);

test('shown for the first month of the next year', () => {
  expect(isSeason(on(2026, 12, 31))).toBe(false);
  expect(isSeason(on(2027, 1, 1) - 1)).toBe(false);
  expect(isSeason(on(2027, 1, 1))).toBe(true);
  expect(isSeason(on(2027, 1, 31))).toBe(true);
  expect(isSeason(on(2027, 2, 1))).toBe(false);
});

test('looks again right at midnight', () => {
  const midnight = on(2027, 1, 1);
  expect(nextLook(midnight - 90_000)).toBe(30_000);
  expect(nextLook(midnight - 1234)).toBe(1234);
  expect(nextLook(midnight)).toBe(0);
});

test('only what was done in the year', () => {
  const now = [
    item('atsumaru/a', 5, on(2026, 3)),
    item('atsumaru/old', 5, on(2025, 12, 31)),
    item('atsumaru/opened', 0, on(2026, 3)),
  ];
  expect(keysOf(atYearsEnd(now, null))).toEqual([['atsumaru/a', 5]]);
});

test('what goes on in January counts as it was before', () => {
  const kept = [
    item('atsumaru/a', 5, on(2026, 12, 30)),
    item('atsumaru/b', 2, on(2026, 6)),
  ];
  const now = [
    item('atsumaru/a', 9, on(2027, 1, 3)),
    item('atsumaru/b', 2, on(2026, 6)),
    item('atsumaru/new', 4, on(2027, 1, 2)),
  ];
  expect(keysOf(atYearsEnd(now, kept))).toEqual([
    ['atsumaru/b', 2],
    ['atsumaru/a', 5],
  ]);
});

test('what was taken out of the history since isn’t in it', () => {
  const kept = [
    item('atsumaru/a', 5, on(2026, 12, 30)),
    item('atsumaru/b', 2, on(2026, 6)),
  ];
  expect(keysOf(atYearsEnd([kept[1]], kept, new Set(['atsumaru/a'])))).toEqual([
    ['atsumaru/b', 2],
  ]);
});

test('empty without anything', () => {
  expect(yearOf([]).empty).toBe(true);
  expect(yearOf([item('anizone/seasons/a', 1, on(2026, 5))]).empty).toBe(false);
});

test('genres count by how much was watched of them', () => {
  expect(
    genresOf([
      { weight: 10, genres: ['Action', 'Drama'] },
      { weight: 30, genres: ['Action'] },
      { weight: 2, genres: ['Comedy'] },
    ]),
  ).toEqual([
    { name: 'Action', share: 1 },
    { name: 'Drama', share: 0.25 },
    { name: 'Comedy', share: 0.05 },
  ]);
  expect(genresOf([])).toEqual([]);
});

test('what the time amounts to', () => {
  expect(inOtherWords(30)).toBe('Every one of them counts.');
  expect(inOtherWords(1100)).toBe('That’s as long as 10 films.');
  expect(inOtherWords(60 * 24 * 5)).toBe('That’s 5 days, without any sleep.');
});
