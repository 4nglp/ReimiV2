import {
  Old,
  Side,
  carry,
  chapterParts,
  episodeParts,
  moveTitle,
  planMove,
  shiftOf,
} from '../renderer/lib/move';
import {
  Progress,
  Watching,
  banners,
  caught,
  favorites,
  library,
  posters,
  progress,
  views,
  watching,
} from '../renderer/lib/store';
import { seasonFor } from '../renderer/sources/move';
import type { AnimeSeries } from '../renderer/sources/anime';

const numbers = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const listOf = (all: string[], name = 'n-') =>
  all.map((number) => ({ number, path: name + number }));

/** Newest first, as sites have them */
const chapters = (all: string[], name: string) =>
  chapterParts(
    [...all].reverse().map((n) => ({ title: `${n} - Name`, path: name + n })),
  );
const old = (parts: Old['parts']): Old => ({
  key: '3asq/kingdom',
  paths: ['/3asq/manga/kingdom'],
  parts,
});
const side = (all: string[]): Side => ({
  path: '/atsumaru/manga/k1',
  key: 'atsumaru/k1',
  title: 'Kingdom!',
  posterURL: 'new',
  anilistURL: 'https://anilist.co/manga/1',
  parts: chapters(all, ''),
});
const reading = (more: Partial<Progress> = {}) =>
  progress.set({
    '3asq/kingdom': {
      title: 'Kingdom',
      posterURL: 'old',
      chapterPath: 'ch-4',
      chapterTitle: '4',
      page: 7,
      total: 20,
      updatedAt: 5,
      read: ['ch-1', 'ch-2', 'ch-3'],
      ...more,
    },
  });
const everything = () =>
  JSON.stringify(
    [
      library,
      favorites,
      progress,
      watching,
      posters,
      banners,
      views,
      caught,
    ].map((store) => store.get()),
  );

beforeEach(() => {
  library.set([]);
  favorites.set([]);
  progress.set({});
  watching.set({});
  posters.set({});
  banners.set({});
  views.set({});
  caught.set({});
});

describe('what is found again', () => {
  it('goes by number, and gaps stay', () => {
    const { done, left } = carry(
      numbers(1, 10),
      ['1', '2', '5'],
      listOf(numbers(1, 12)),
    );
    expect(done).toEqual(['n-1', 'n-2', 'n-5']);
    expect(left).toEqual([]);
  });
  it('says what the other one lacks', () => {
    expect(carry(numbers(1, 5), ['1', '4.5'], listOf(['1', '2'])).left).toEqual(
      ['4.5'],
    );
  });
  it('passes over what only the new one has between two that are read', () => {
    const to = listOf(['0', '1', '1.5', '2', '2.5', '3']);
    expect(carry(numbers(1, 3), ['1', '2'], to).done).toEqual([
      'n-0',
      'n-1',
      'n-1.5',
      'n-2',
    ]);
    // Nothing can be said when the old one isn't known.
    expect(carry(null, ['1', '2'], to).done).toEqual(['n-1', 'n-2']);
  });
  it('only shifts seasons that have no number in common', () => {
    expect(shiftOf(numbers(13, 24), numbers(1, 12))).toBe(-12);
    expect(shiftOf(numbers(1, 12), numbers(13, 24))).toBe(12);
    expect(shiftOf(numbers(1, 24), numbers(13, 24))).toBe(0);
    expect(shiftOf([], numbers(13, 24))).toBe(0);
  });
});

describe('a manga', () => {
  it('goes on at the same page of the same chapter', () => {
    reading();
    const plan = planMove(
      old(chapters(numbers(1, 9), 'ch-')),
      side(numbers(1, 12)),
    );
    expect(plan.done).toEqual(['1', '2', '3']);
    moveTitle(plan);
    expect(progress.get()['3asq/kingdom']).toBeUndefined();
    expect(progress.get()['atsumaru/k1']).toMatchObject({
      title: 'Kingdom!',
      chapterPath: '4',
      page: 7,
      total: 20,
      next: { path: '5' },
      updatedAt: 5,
      read: ['1', '2', '3'],
    });
  });
  it('goes on after the last one read when that chapter is missing', () => {
    reading();
    const plan = planMove(
      old(chapters(numbers(1, 9), 'ch-')),
      side(['1', '2', '3', '5']),
    );
    expect(plan.place).toMatchObject({ path: '3', finished: true });
    moveTitle(plan);
    expect(progress.get()['atsumaru/k1']).toMatchObject({
      chapterPath: '3',
      page: 1,
      total: 1,
      next: { path: '5' },
    });
  });
  it('keeps the old one, out of sight, when not all could come along', () => {
    reading();
    const plan = planMove(
      old(chapters(numbers(1, 9), 'ch-')),
      side(['2', '3', '4']),
    );
    expect(plan.left).toBe(1);
    moveTitle(plan);
    expect(progress.get()['3asq/kingdom'].hidden).toBe(true);
    expect(progress.get()['3asq/kingdom'].read).toHaveLength(3);
  });
  it('never loses a place there is nothing for', () => {
    reading({ read: [] });
    const plan = planMove(
      old(chapters(numbers(1, 9), 'ch-')),
      side(['1', '2']),
    );
    expect(plan.place).toBeNull();
    moveTitle(plan);
    expect(progress.get()['atsumaru/k1']).toBeUndefined();
    expect(progress.get()['3asq/kingdom'].page).toBe(7);
  });
  it('counts all before the last one when the old site is gone', () => {
    reading();
    const plan = planMove(old(null), side(numbers(1, 12)));
    expect(plan).toMatchObject({ guessed: true, left: 0 });
    expect(plan.done).toEqual(['1', '2', '3']);
    reading({ page: 20, read: ['ch-1', 'ch-2', 'ch-3', 'ch-4'] });
    expect(planMove(old(null), side(numbers(1, 12))).done).toHaveLength(4);
  });
  it('does not step back where one is further already', () => {
    reading();
    const there = {
      ...progress.get()['3asq/kingdom'],
      chapterPath: '9',
      read: ['8'],
    };
    progress.update((all) => ({ ...all, 'atsumaru/k1': there }));
    moveTitle(
      planMove(old(chapters(numbers(1, 9), 'ch-')), side(numbers(1, 12))),
    );
    expect(progress.get()['atsumaru/k1']).toMatchObject({
      chapterPath: '9',
      read: ['8', '1', '2', '3'],
    });
  });
});

describe('everything else', () => {
  const setUp = () => {
    reading();
    library.set([
      { title: 'A', posterURL: '', path: '/3asq/manga/a' },
      {
        title: 'Kingdom',
        posterURL: 'old',
        path: '/3asq/manga/kingdom',
        categories: ['War'],
      },
      { title: 'B', posterURL: '', path: '/3asq/manga/b' },
      {
        title: 'Kingdom!',
        posterURL: 'new',
        path: '/atsumaru/manga/k1',
        categories: ['Best'],
      },
    ]);
    favorites.set([
      { title: 'Kingdom', posterURL: 'old', path: '/3asq/manga/kingdom' },
    ]);
    posters.set({ '/3asq/manga/kingdom': 'mine' });
    banners.set({ War: { path: '/3asq/manga/kingdom', picture: 'wide' } });
    caught.set({ '3asq/kingdom 1': 3 });
  };
  const plan = () =>
    planMove(old(chapters(numbers(1, 9), 'ch-')), side(numbers(1, 9)));

  it('takes the same place, with its categories, heart and poster', () => {
    setUp();
    moveTitle(plan());
    expect(library.get().map(({ path }) => path)).toEqual([
      '/3asq/manga/a',
      '/atsumaru/manga/k1',
      '/3asq/manga/b',
    ]);
    expect(library.get()[1].categories).toEqual(['Best', 'War']);
    expect(favorites.get()).toEqual([
      {
        title: 'Kingdom!',
        posterURL: 'new',
        path: '/atsumaru/manga/k1',
        anilistURL: 'https://anilist.co/manga/1',
      },
    ]);
    expect(posters.get()).toEqual({ '/atsumaru/manga/k1': 'mine' });
    expect(banners.get().War.path).toBe('/atsumaru/manga/k1');
    expect(caught.get()['atsumaru/k1 1']).toBe(3);
  });
  it('is all back after the undo, but not what changed since', () => {
    setUp();
    const before = everything();
    moveTitle(plan())();
    expect(everything()).toBe(before);

    const undo = moveTitle(plan());
    library.update((all) => [
      ...all.filter(({ title }) => title !== 'A'),
      { title: 'C', posterURL: '', path: '/3asq/manga/c' },
    ]);
    undo();
    expect(library.get().map(({ title }) => title)).toEqual([
      'Kingdom',
      'B',
      'Kingdom!',
      'C',
    ]);
  });
});

describe('an anime', () => {
  const eps = (from: number, to: number, name: string) =>
    episodeParts(
      numbers(from, to).map((n) => ({
        title: `Episode ${n}`,
        path: `${name}:${n}:x`,
        coverURL: `still ${n}`,
      })) as never,
      `${name}/seasons/x`,
    );
  const to: Side = {
    path: '/anizone/seasons/x',
    key: 'anizone/seasons/x',
    title: 'X',
    posterURL: 'cover',
    parts: eps(1, 12, 'anizone'),
  };
  const seen = (more: Partial<Watching>) =>
    ({
      title: 'X',
      posterURL: '',
      path: '',
      time: 300,
      duration: 1400,
      updatedAt: 5,
      watched: [],
      ...more,
    }) as Watching;

  it('needs no site to know its numbers', () => {
    watching.set({
      'shahiid/seasons/x': seen({
        path: 'shahiid:3:x',
        watched: ['shahiid:1:x', 'shahiid:2:x'],
      }),
    });
    const from = {
      key: 'shahiid/seasons/x',
      paths: ['/shahiid/seasons/x'],
      parts: null,
    };
    moveTitle(planMove(from, to));
    expect(watching.get()['shahiid/seasons/x']).toBeUndefined();
    expect(watching.get()['anizone/seasons/x']).toMatchObject({
      path: 'anizone:3:x',
      posterURL: 'still 3',
      time: 300,
      duration: 1400,
      next: 'anizone:4:x',
      watched: ['anizone:1:x', 'anizone:2:x'],
    });
  });
  it('takes the season one is in, and the others stay', () => {
    watching.set({
      'animes/x': seen({
        path: 'x-season-2-الحلقة-2',
        watched: ['x-الحلقة-1', 'x-الحلقة-2', 'x-season-2-الحلقة-1'],
      }),
    });
    const plan = planMove(
      { key: 'animes/x', paths: ['/animerco/animes/x'], parts: null },
      to,
    );
    expect(plan).toMatchObject({ done: ['anizone:1:x'], left: 2 });
    moveTitle(plan);
    expect(watching.get()['animes/x'].hidden).toBe(true);
  });
  it('is a movie on both, whatever it is called', () => {
    watching.set({
      'movies/x': seen({ path: 'x', time: 1300, watched: ['x'] }),
    });
    const key = 'anizone/movies/x';
    moveTitle(
      planMove(
        { key: 'movies/x', paths: ['/animerco/movies/x'], parts: null },
        {
          ...to,
          key,
          parts: episodeParts(
            [{ title: 'X', path: 'anizone:1:x' }] as never,
            key,
          ),
        },
      ),
    );
    expect(watching.get()).toEqual({
      [key]: expect.objectContaining({
        watched: ['anizone:1:x'],
        hidden: true,
      }),
    });
  });
  it('picks the season a name says', () => {
    const seasons = ['Season 1', 'Season 2'].map((label) => ({ label }));
    const pick = (title: string) =>
      seasonFor(seasons as AnimeSeries['seasons'], title).label;
    expect(pick('X Season 2')).toBe('Season 2');
    expect(pick('X 2nd Season')).toBe('Season 2');
    expect(pick('X')).toBe('Season 1');
  });
});
