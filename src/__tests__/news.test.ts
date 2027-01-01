import { compared, inCommon } from '../renderer/lib/common';
import { readTips } from '../renderer/lib/people';
import { onlineAs } from '../renderer/lib/news';
import { newsIn, readAround } from '../renderer/lib/presence';
import { offersOf } from '../renderer/lib/tips';

const entry = (title: string, path: string, note = '') => ({
  title,
  path,
  note,
  coverURL: '',
});

test('who is further', () => {
  expect(compared('Episode 7', 'Episode 5')).toBe('You are 2 ahead');
  expect(compared('Chapter 10', 'Chapter 12.5')).toBe('2 ahead of you');
  expect(compared('Episode 5', 'Episode 5')).toBe('Both at Episode 5');
  expect(compared('Movie', 'Movie')).toBe('');
  expect(compared('Episode 5', '')).toBe('');
  expect(compared('Episode 5', 'Chapter 5')).toBe('');
});

test('what two have both is found by page and by name', () => {
  const mine = [
    { title: 'Solo Leveling', path: '/3asq/manga/solo' },
    { title: 'Solo Leveling', path: '/3asq/manga/solo', label: 'Chapter 9' },
    { title: 'Frieren', path: '/anizone/seasons/f1', label: 'Episode 7' },
    { title: 'Mine', path: '/3asq/manga/mine' },
  ];
  const both = inCommon(
    [
      entry('Another name', '/anizone/seasons/f1', 'Episode 5'),
      entry('Solo Leveling', '/atsumaru/manga/ab', 'Chapter 12'),
      entry('Solo Leveling', '/despair/manga/solo'),
      // The anime of it is another thing.
      entry('Mine', '/anizone/seasons/mine'),
      entry('Theirs', '/3asq/manga/theirs'),
    ],
    mine,
  );
  expect(both.map(({ path, note }) => [path, note])).toEqual([
    ['/anizone/seasons/f1', 'You are 2 ahead'],
    ['/atsumaru/manga/ab', '3 ahead of you'],
  ]);
});

test('recommendations can have anything in them', () => {
  const good = {
    id: 3,
    title: 'Frieren',
    path: '/anizone/seasons/f1',
    coverURL: 'https://my.own/track.jpg',
    username: 'odlan',
    name: 'Odlan',
    new: true,
  };
  const all = readTips([
    good,
    {
      ...good,
      id: 4,
      username: 'mika',
      name: 'Mika',
      new: false,
      note: 'You will cry',
    },
    { ...good, path: 'https://my.own/' },
    { ...good, path: '/settings' },
    { ...good, username: '../x' },
    { ...good, id: 'x' },
    null,
  ]);
  expect(all).toHaveLength(2);
  // Whoever sent it isn't told who looks.
  expect(all[0].coverURL).toBe('');
  // Most come without a message, and none is longer than that.
  expect(all.map(({ note }) => note)).toEqual(['', 'You will cry']);
  expect(readTips([{ ...good, note: 'a'.repeat(999) }])[0].note).toHaveLength(
    200,
  );
  expect(readTips([{ ...good, note: { a: 1 } }])[0].note).toBe('');
  expect(offersOf(all)).toEqual([
    {
      title: 'Frieren',
      path: '/anizone/seasons/f1',
      coverURL: '',
      fresh: true,
      note: 'You will cry',
      ids: [3, 4],
      names: ['Odlan', 'Mika'],
    },
  ]);
  expect(readTips('no')).toEqual([]);
});

test('the mark comes before who is online', () => {
  const rows = [{ news: 'abc' }, { username: 'odlan', doing: null }];
  expect(newsIn(rows)).toBe('abc');
  expect([...readAround(rows).keys()]).toEqual(['odlan']);
  expect(newsIn([])).toBe('');
});

test('who comes online, and what they are at', () => {
  const doing = {
    kind: 'watching' as const,
    title: 'Frieren',
    path: '/anizone/seasons/f1',
    note: 'Episode 5',
  };
  expect(onlineAs(doing)).toBe('Online, watching Frieren, Episode 5');
  expect(onlineAs({ ...doing, note: '' })).toBe('Online, watching Frieren');
  expect(onlineAs(null)).toBe('Is online now');
});
