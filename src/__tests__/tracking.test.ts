import {
  ListMedia,
  changeFor,
  divide,
  inOne,
  reached,
} from '../renderer/lib/tracking';

const range = (from: number, to: number, done: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    number: from + i,
    done: from + i <= done,
  }));
const media = (
  entry?: { status: string; progress: number } | null,
  more: Partial<ListMedia> = {},
) =>
  ({
    id: 1,
    title: { romaji: 'X' },
    episodes: 12,
    status: 'FINISHED',
    mediaListEntry: entry
      ? { startedAt: { year: null }, completedAt: { year: null }, ...entry }
      : null,
    ...more,
  }) as ListMedia;

describe('how far one is', () => {
  test('up to the first that is not finished', () => {
    expect(reached(range(1, 20, 7)).last).toBe(7);
    expect(reached(range(1, 20, 0)).last).toBe(0);
    expect(reached(range(1, 20, 20)).last).toBe(20);
    const gap = range(1, 20, 9).map((item) =>
      item.number === 5 ? { ...item, done: false } : item,
    );
    expect(reached(gap).last).toBe(4);
  });

  test('specials do not count, and one of two alike is enough', () => {
    const items = [
      { number: NaN, done: false },
      { number: 1, done: true },
      { number: 2, done: false },
      { number: 2, done: true },
    ];
    expect(reached(items).last).toBe(2);
  });

  test('a season numbered on from the one before', () => {
    expect(divide(range(13, 24, 15), [12])).toEqual([3]);
    expect(divide(range(13, 24, 15), [null])).toEqual([3]);
    expect(divide(range(13, 24, 0), [12])).toEqual([0]);
  });

  test('a season in parts', () => {
    expect(divide(range(1, 20, 5), [8, 12])).toEqual([5, 0]);
    expect(divide(range(1, 20, 11), [8, 12])).toEqual([8, 3]);
  });

  test('chapters keep their numbers', () => {
    expect(divide(range(50, 90, 60), [null], true)).toEqual([60]);
    expect(divide([{ number: 10.5, done: true }], [null], true)).toEqual([10]);
  });
});

describe('what changes on AniList', () => {
  test('a new title is put on the list, with today', () => {
    expect(changeFor(media(), 0, { start: true })).toMatchObject({
      progress: 0,
      status: 'CURRENT',
      startedAt: { year: new Date().getFullYear() },
    });
    expect(changeFor(media(), 5, {})).toEqual({
      mediaId: 1,
      progress: 5,
      status: 'CURRENT',
    });
  });

  test('never down, and never what is completed', () => {
    expect(
      changeFor(media({ status: 'CURRENT', progress: 8 }), 5, { start: true }),
    ).toBeNull();
    expect(
      changeFor(media({ status: 'COMPLETED', progress: 12 }), 12, {}),
    ).toBeNull();
    expect(
      changeFor(media({ status: 'PLANNING', progress: 3 }), 0, { start: true }),
    ).toMatchObject({ progress: 3, status: 'CURRENT' });
  });

  test('the last one completes it, if no more are coming', () => {
    const at11 = { status: 'CURRENT', progress: 11 };
    expect(changeFor(media(at11), 12, {})).toMatchObject({
      status: 'COMPLETED',
      completedAt: { year: new Date().getFullYear() },
    });
    expect(
      changeFor(media(at11, { status: 'RELEASING' }), 12, {}),
    ).toMatchObject({ status: 'CURRENT' });
    // The site has more than AniList: numbered some other way
    expect(changeFor(media(at11), 14, {})).toMatchObject({
      progress: 12,
      status: 'CURRENT',
    });
  });

  test('old ones have no date and stay dropped', () => {
    expect(changeFor(media(), 12, { old: true })).toEqual({
      mediaId: 1,
      progress: 12,
      status: 'COMPLETED',
    });
    const dropped = media({ status: 'DROPPED', progress: 2 });
    expect(changeFor(dropped, 5, { old: true })?.status).toBe('DROPPED');
    expect(changeFor(dropped, 5, {})?.status).toBe('CURRENT');
  });
});

test('a film in parts is seen once all of them are', () => {
  expect(inOne(range(1, 4, 3), '1')).toEqual([{ number: 1, done: false }]);
  expect(inOne(range(1, 4, 4), '1')).toEqual([{ number: 1, done: true }]);
  expect(inOne(range(1, 4, 3), '4')).toHaveLength(4);
});
