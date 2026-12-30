import closedGroups from '../renderer/lib/sidebar';

const groups = [
  { kind: 'Anime', sources: [{ recommended: true }, {}, {}] },
  { kind: 'Manga', sources: [{ recommended: true }, {}, {}] },
  { kind: 'Novels', sources: [{}, {}] },
];
const closed = (
  categories: number,
  height: number,
  chosen: Record<string, boolean> = {},
) => [...closedGroups(groups, categories, height, chosen)];

test('all is open where there is room', () => {
  expect(closed(4, 1080)).toEqual([]);
});

test('the last ones close first, and only as many as needed', () => {
  expect(closed(0, 810)).toEqual(['Novels']);
  expect(closed(4, 810)).toEqual(['Novels', 'Manga', 'Anime']);
});

test('what someone chose stays', () => {
  expect(closed(4, 810, { Manga: false })).toEqual(['Novels', 'Anime']);
  expect(closed(0, 1080, { Anime: true })).toEqual(['Anime']);
});
