import {
  There,
  catchUpManga,
  missing,
  placeOf,
  upTo,
} from '../renderer/lib/catchUp';
import { markChapters } from '../renderer/lib/marks';
import { removeFromHistory, removedKeys } from '../renderer/lib/past';
import { account, caught, progress } from '../renderer/lib/store';
import { MangaDetails } from '../renderer/types';

const items = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    path: `${from + i}`,
    title: `${from + i}`,
    number: from + i,
  }));
const there = (progressed: number, more: Partial<There> = {}): There => ({
  id: 1,
  malId: 1,
  status: 'CURRENT',
  progress: progressed,
  total: 12,
  ...more,
});

describe('where one is', () => {
  test('as far as there, or as far as the site goes', () => {
    expect(placeOf(items(1, 12), [there(5)])).toBe(5);
    expect(placeOf(items(1, 12), [there(0)])).toBe(0);
    expect(placeOf(items(1, 12), [])).toBe(0);
    expect(placeOf(items(1, 40), [there(90, { total: null })], true)).toBe(40);
  });

  test('completed means all of it', () => {
    const done = there(12, { status: 'COMPLETED' });
    expect(placeOf(items(1, 14), [done])).toBe(14);
  });

  test('a season numbered on, and one in parts', () => {
    expect(placeOf(items(13, 24), [there(3)])).toBe(15);
    expect(placeOf(items(13, 24), [there(0)])).toBe(0);
    const parts = [
      there(8, { status: 'COMPLETED', total: 8 }),
      there(3, { id: 2 }),
    ];
    expect(placeOf(items(1, 20), parts)).toBe(11);
    expect(placeOf(items(1, 20), [there(5, { total: 8 }), there(3)])).toBe(5);
  });

  test('chapters keep their numbers', () => {
    expect(placeOf(items(50, 90), [there(60, { total: 90 })], true)).toBe(60);
  });
});

describe('what to mark', () => {
  test('specials in between come along, later ones do not', () => {
    const list = [
      ...items(1, 2),
      { path: 'x', title: 'Extra', number: NaN },
      { path: '2.5', title: '2.5', number: 2.5 },
      ...items(3, 4),
    ];
    expect(upTo(list, 2).map(({ path }) => path)).toEqual(['1', '2', 'x']);
    expect(upTo(list, 3)).toHaveLength(5);
  });

  test('nothing when one is as far here, and gaps stay', () => {
    expect(missing(items(1, 12), ['1', '2', '5'], 5)).toEqual([]);
    expect(missing(items(1, 12), ['1'], 3).map(({ path }) => path)).toEqual([
      '2',
      '3',
    ]);
  });
});

describe('with an account', () => {
  const key = 'atsumaru/x';
  const details = {
    title: 'X',
    posterURL: '',
    description: '',
    genres: [],
    anilistId: 7,
    chapters: items(1, 20).reverse(),
  } as unknown as MangaDetails;
  let user = 0;
  const answer = (progressed: number, status = 'CURRENT') => {
    // Each one has a list of its own, so none is left from the test before.
    user += 1;
    account.set({ token: 'made-up', id: user, name: 'Tester' });
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        data: {
          MediaListCollection: {
            lists: [
              {
                entries: [
                  {
                    status,
                    progress: progressed,
                    media: { id: 7, idMal: 8, chapters: null, episodes: null },
                  },
                ],
              },
            ],
          },
        },
      }),
    })) as unknown as typeof fetch;
  };
  beforeEach(() => {
    localStorage.clear();
    // Not in jsdom
    AbortSignal.timeout = () => new AbortController().signal;
  });

  test('marks up to there, and continues after it', async () => {
    answer(8);
    await catchUpManga(key, details);
    expect(progress.get()[key].read).toHaveLength(8);
    expect(progress.get()[key].next?.path).toBe('9');
  });

  test('what is unmarked here stays so, until there is more there', async () => {
    answer(8);
    await catchUpManga(key, details);
    markChapters(key, details, ['7', '8'], false);
    await catchUpManga(key, details);
    expect(progress.get()[key].read).toHaveLength(6);
    answer(10);
    await catchUpManga(key, details);
    expect(progress.get()[key].read).toHaveLength(10);
  });

  test('marks what was taken out of the history, but leaves it out', async () => {
    markChapters(key, details, ['1', '2'], true);
    removeFromHistory(key);
    answer(8);
    await catchUpManga(key, details);
    expect(progress.get()[key].read).toHaveLength(8);
    expect(removedKeys().has(key)).toBe(true);
  });

  test('never takes marks away, and asks once', async () => {
    markChapters(key, details, ['1', '2', '3'], true);
    answer(2);
    await catchUpManga(key, details);
    await catchUpManga(key, details);
    expect(progress.get()[key].read).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('nobody logged in, nothing asked', async () => {
    answer(8);
    account.set(null);
    await catchUpManga(key, details);
    expect(progress.get()[key]).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    expect(caught.get()).toEqual({});
  });
});
