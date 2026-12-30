import {
  Candidate,
  fit,
  lengthOf,
  partsOf,
  suggest,
} from '../renderer/lib/tonight';

const anime: Candidate = {
  path: '/a',
  kind: 'anime',
  movie: false,
  started: true,
  each: 24,
  share: 0,
  from: 5,
  newest: 12,
  updatedAt: 1,
};

describe('how much fits', () => {
  test('is whole episodes', () => {
    expect(fit(anime, 60)).toMatchObject({ count: 2, minutes: 48, all: false });
    expect(fit(anime, 30)).toMatchObject({ count: 1, minutes: 24 });
    expect(fit(anime, 20)).toBeNull();
  });

  test('begins with the rest of the one that is open', () => {
    expect(fit({ ...anime, share: 0.5 }, 60)).toMatchObject({
      count: 3,
      minutes: 60,
    });
  });

  test('ends with the newest', () => {
    expect(fit({ ...anime, from: 11 }, 180)).toMatchObject({
      count: 2,
      all: true,
    });
    // Nothing says that there are more.
    expect(fit({ ...anime, newest: undefined }, 180)?.count).toBe(1);
    expect(fit({ ...anime, from: undefined }, 180)?.count).toBe(1);
  });

  test('is a movie only as a whole', () => {
    const movie = { ...anime, movie: true, each: 110, from: undefined };
    expect(fit(movie, 60)).toBeNull();
    expect(fit(movie, 120)).toMatchObject({ count: 1, all: false });
    expect(fit({ ...movie, share: 0.6 }, 60)).toMatchObject({ minutes: 44 });
  });
});

test('watching and reading take turns, with something new in between', () => {
  const item = (path: string, change: Partial<Candidate>) => ({
    ...anime,
    path,
    ...change,
  });
  const all = [
    item('new', { started: false, from: undefined, updatedAt: 0 }),
    item('a1', { updatedAt: 9 }),
    item('a2', { updatedAt: 8 }),
    item('a3', { updatedAt: 7 }),
    item('m1', { kind: 'manga', each: 5, updatedAt: 1 }),
  ];
  expect(suggest(all, 60).map(({ path }) => path)).toEqual([
    'a1',
    'm1',
    'a2',
    'new',
    'a3',
  ]);
  expect(suggest([], 60)).toEqual([]);
});

test('says which ones', () => {
  expect(partsOf(anime, 1)).toBe('Episode 5');
  expect(partsOf(anime, 2)).toBe('Episodes 5 and 6');
  expect(partsOf(anime, 3)).toBe('Episodes 5 to 7');
  expect(partsOf({ ...anime, share: 0.5 }, 1)).toBe('The rest of episode 5');
  expect(partsOf({ ...anime, started: false }, 2)).toBe('The first 2 episodes');
  expect(partsOf({ ...anime, kind: 'manga', from: 5.5 }, 3)).toBe('3 chapters');
  expect(lengthOf(96)).toBe('1 h 35 min');
  expect(lengthOf(61)).toBe('1 h');
  expect(lengthOf(120)).toBe('2 h');
  expect(lengthOf(12)).toBe('12 min');
});
