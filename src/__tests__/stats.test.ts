import { Going } from '../renderer/lib/continue';
import { largePicture, sinceText } from '../renderer/lib/me';
import { statsOf, timeText } from '../renderer/lib/stats';

const going = (key: string, title: string, more: Partial<Going>) =>
  ({
    key,
    kind: key.includes('seasons') ? 'anime' : 'manga',
    title,
    label: 'Chapter 1',
    done: 0,
    minutes: 0,
    updatedAt: 0,
    completed: false,
    caughtUp: false,
    ...more,
  }) as Going;

test('a title from two sites counts once, by the one that is further', () => {
  const { manga } = statsOf([
    going('despair/a', 'One Piece', { done: 3, completed: true }),
    going('atsumaru/b', 'ONE PIECE', { done: 10 }),
    going('atsumaru/c', 'Berserk', { done: 4 }),
  ]);
  expect(manga).toMatchObject({ titles: 2, parts: 14, completed: 1 });
  expect(manga.most.map(({ key }) => key)).toEqual([
    'atsumaru/b',
    'atsumaru/c',
  ]);
});

test('a novel and its anime are apart, and titles in Arabic too', () => {
  const stats = statsOf([
    going('despair-novels/a', 'Re:ZERO', { done: 5 }),
    going('anizone/seasons/a', 'Re:ZERO', { done: 2, minutes: 48 }),
    going('3asq/a', 'ون بيس', { done: 1 }),
    going('3asq/b', 'ناروتو', { done: 1 }),
  ]);
  expect(stats.novels.parts).toBe(5);
  expect(stats.anime.parts).toBe(2);
  expect(stats.manga.titles).toBe(2);
  expect(stats.minutes).toBe(48);
});

test('a movie is completed once it is watched', () => {
  const movie = { label: 'Movie', caughtUp: true, done: 1 };
  expect(
    statsOf([going('anizone/seasons/m', 'Film', movie)]).anime.completed,
  ).toBe(1);
});

test('how long is said in the unit that fits', () => {
  expect(timeText(1)).toBe('1 minute');
  expect(timeText(60)).toBe('1 hour');
  expect(timeText(47 * 60)).toBe('47 hours');
  expect(timeText(60 * 24 * 3.5)).toBe('3.5 days');
  expect(timeText(60 * 24 * 1200)).toBe('1,200 days');
});

test("the account's date and picture", () => {
  expect(sinceText('2026-12-20T10:00:00Z')).toBe('December 2026');
  expect(sinceText(undefined)).toBe('');
  expect(largePicture('https://a/b=s96-c')).toBe('https://a/b=s384-c');
});
