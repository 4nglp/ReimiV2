import { renderHook } from '@testing-library/react';
import {
  markChapters,
  markEpisodes,
  readUpTo,
  syncChapters,
  syncEpisodes,
} from '../renderer/lib/marks';
import { readNext, usePlaces, withNewest } from '../renderer/lib/continue';
import {
  Progress,
  Watching,
  library,
  progress,
  watching,
} from '../renderer/lib/store';
import { resumeTime, saveWatching, upNext } from '../renderer/lib/watching';
import { MangaDetails } from '../renderer/types';

const KEY = '3asq/kingdom';
const manga = (count: number) =>
  ({
    title: 'Kingdom',
    posterURL: 'cover',
    // Newest first, as the sites list them
    chapters: Array.from({ length: count }, (_, i) => ({
      title: String(count - i),
      path: `ch-${count - i}`,
    })),
  }) as MangaDetails;
const range = (from: number, to: number, name = 'ch-') =>
  Array.from({ length: to - from + 1 }, (_, i) => `${name}${from + i}`);
const at = () => progress.get()[KEY] as Progress | undefined;
const place = () => readNext(at()!).chapterPath;
const readCount = () => at()?.read.length ?? 0;
const mark = (from: number, to: number, on = true) =>
  markChapters(KEY, manga(200), range(from, to), on);
/** In the middle of a chapter */
const readingAt = (chapter: number, read: string[] = []) =>
  progress.set({
    [KEY]: {
      title: 'Kingdom',
      posterURL: 'cover',
      chapterPath: `ch-${chapter}`,
      chapterTitle: String(chapter),
      page: 4,
      total: 20,
      updatedAt: 1,
      read,
    },
  });

const SERIES = 'animes/bleach';
const season = (n: number, count: number) => ({
  title: `Bleach ${n}`,
  posterURL: 'poster',
  eps: Array.from({ length: count }, (_, i) => ({
    title: `Episode ${i + 1}`,
    coverURL: `picture-${i + 1}`,
    path: `bleach-season-${n}-ep-${i + 1}`,
  })),
});
const eps = (n: number, from: number, to: number) =>
  range(from, to, `bleach-season-${n}-ep-`);
const seen = () => watching.get()[SERIES] as Watching | undefined;

beforeEach(() => localStorage.clear());

describe('marking chapters', () => {
  test('up to one: continues with the next', () => {
    expect(mark(1, 100).count).toBe(100);
    expect(place()).toBe('ch-101');
    expect(at()!.newest).toBe('200');
  });

  test('all: caught up', () => {
    mark(1, 200);
    expect(readCount()).toBe(200);
    expect(readNext(at()!)).toMatchObject({ page: 1, total: 1 });
  });

  test('only one ahead leaves the place alone', () => {
    readingAt(14);
    mark(150, 150);
    expect(at()!.read).toEqual(['ch-150']);
    expect(place()).toBe('ch-14');
    expect(at()!.page).toBe(4);
  });

  test('only the one being read moves on, over what is read already', () => {
    readingAt(14, ['ch-15', 'ch-16']);
    mark(14, 14);
    expect(place()).toBe('ch-17');
  });

  test('the one up next moves on too', () => {
    mark(1, 100);
    mark(101, 101);
    expect(place()).toBe('ch-102');
  });

  test('a range around the place moves past it', () => {
    readingAt(14);
    mark(10, 20);
    expect(readCount()).toBe(11);
    expect(place()).toBe('ch-21');
  });

  test('a range behind the place does not move it', () => {
    readingAt(150);
    mark(1, 100);
    expect(place()).toBe('ch-150');
  });
});

describe('unmarking chapters', () => {
  test('from one on: goes back to it', () => {
    mark(1, 100);
    expect(mark(91, 200, false).count).toBe(10);
    expect(place()).toBe('ch-91');
  });

  test('one in the middle leaves a gap and the place', () => {
    mark(1, 100);
    mark(50, 50, false);
    expect(readCount()).toBe(99);
    expect(place()).toBe('ch-101');
  });

  test('all: forgets the series', () => {
    mark(1, 100);
    mark(1, 200, false);
    expect(at()).toBeUndefined();
  });

  test('earlier ones keep a chapter that is being read', () => {
    readingAt(14, range(1, 13));
    mark(1, 13, false);
    expect(readCount()).toBe(0);
    expect(place()).toBe('ch-14');
    expect(at()!.page).toBe(4);
  });
});

test('undo puts everything back', () => {
  mark(1, 5).undo();
  expect(at()).toBeUndefined();
  mark(1, 5);
  const before = at();
  mark(2, 200, false).undo();
  expect(at()).toEqual(before);
  mark(1, 200, false).undo();
  expect(at()).toEqual(before);
});

describe('finishing a chapter', () => {
  test('takes the earlier ones along when starting there', () => {
    expect(readUpTo(manga(200), [], 'ch-100')).toHaveLength(100);
  });

  test('fills gaps before it too', () => {
    const read = range(1, 100).filter((path) => path !== 'ch-50');
    const after = readUpTo(manga(200), read, 'ch-101');
    expect(after).toHaveLength(101);
    expect(after).toContain('ch-50');
  });

  test('its last page alone does not finish it', () => {
    readingAt(5);
    progress.update((all) => ({
      [KEY]: { ...all[KEY], page: 20, next: { path: 'ch-6', title: '6' } },
    }));
    expect(readNext(at()!)).toMatchObject({
      chapterPath: 'ch-5',
      page: 20,
      caughtUp: false,
    });
    progress.update((all) => ({ [KEY]: { ...all[KEY], read: ['ch-5'] } }));
    expect(place()).toBe('ch-6');
  });

  test('the first one is only itself', () => {
    expect(readUpTo(manga(200), [], 'ch-1')).toEqual(['ch-1']);
  });
});

test('a new chapter comes up next, and gaps stay', () => {
  markChapters(KEY, manga(10), range(1, 10), true);
  markChapters(KEY, manga(10), ['ch-4'], false);
  syncChapters(KEY, manga(11));
  expect(place()).toBe('ch-11');
  expect(readCount()).toBe(9);
  expect(at()!.newest).toBe('11');
});

test('a new title and cover reach what is saved, and nothing else', () => {
  const other = { title: 'Other', posterURL: 'x', path: '/3asq/manga/other' };
  library.set([
    { title: 'Old', posterURL: 'old', path: '/3asq/manga/kingdom' },
    other,
  ]);
  markChapters(KEY, manga(10), ['ch-1'], true);
  progress.update((all) => ({
    [KEY]: { ...all[KEY], title: 'Old', posterURL: 'old' },
  }));
  syncChapters(KEY, manga(10));
  expect(at()).toMatchObject({ title: 'Kingdom', posterURL: 'cover' });
  expect(library.get()).toEqual([
    { title: 'Kingdom', posterURL: 'cover', path: '/3asq/manga/kingdom' },
    other,
  ]);
  expect(place()).toBe('ch-2');
});

describe('episodes', () => {
  test('up to one: continues with the next', () => {
    expect(markEpisodes(SERIES, season(1, 24), eps(1, 1, 12), true).count).toBe(
      12,
    );
    expect(upNext(seen()!).path).toBe('bleach-season-1-ep-13');
    expect(seen()!.newest).toBe('24');
  });

  test('a finished season leaves the list until an episode comes out', () => {
    markEpisodes(SERIES, season(1, 12), eps(1, 1, 12), true);
    expect(seen()!.hidden).toBe(true);
    syncEpisodes(SERIES, season(1, 13));
    expect(seen()!.hidden).toBe(false);
    expect(upNext(seen()!).path).toBe('bleach-season-1-ep-13');
  });

  test('an earlier season does not move the place, a later one does', () => {
    markEpisodes(SERIES, season(2, 12), eps(2, 1, 3), true);
    markEpisodes(SERIES, season(1, 12), eps(1, 1, 12), true);
    expect(upNext(seen()!).path).toBe('bleach-season-2-ep-4');
    expect(seen()!.watched).toHaveLength(15);
    markEpisodes(SERIES, season(3, 12), eps(3, 1, 1), true);
    expect(upNext(seen()!).path).toBe('bleach-season-3-ep-2');
    markEpisodes(SERIES, season(3, 12), eps(3, 1, 12), false);
    expect(upNext(seen()!).path).toBe('bleach-season-3-ep-1');
    expect(seen()!.watched).toHaveLength(15);
  });

  test('watching one to the end takes the earlier ones along', () => {
    const item = { title: 'Bleach', posterURL: '', path: 'c', next: 'd' };
    const all = ['a', 'b', 'c', 'd'];
    saveWatching(SERIES, { ...item, time: 5, duration: 100, season: all });
    expect(seen()!.watched).toEqual([]);
    saveWatching(SERIES, { ...item, time: 79, duration: 100, season: all });
    expect(seen()!.watched).toEqual([]);
    saveWatching(SERIES, { ...item, time: 80, duration: 100, season: all });
    expect(seen()!.watched).toEqual(['a', 'b', 'c']);
    expect(seen()).not.toHaveProperty('season');
  });

  test('opened again before 90%, it goes on where it was left', () => {
    const item = { title: 'Bleach', posterURL: '', path: 'c' };
    saveWatching(SERIES, { ...item, time: 85, duration: 100 });
    expect(resumeTime('c')).toBe(85);
    saveWatching(SERIES, { ...item, time: 90, duration: 100 });
    expect(resumeTime('c')).toBe(0);
  });

  test('without its season only itself', () => {
    saveWatching('movies/x', {
      title: 'X',
      posterURL: '',
      path: 'x',
      time: 95,
      duration: 100,
    });
    expect(watching.get()['movies/x'].watched).toEqual(['x']);
  });
});

describe('completed', () => {
  const placeAt = (path: string) =>
    renderHook(() => usePlaces()).result.current({
      title: '',
      posterURL: '',
      path,
    });
  const key = 'shahiid/seasons/x';
  const anime = (count: number, status = 'Completed', episodes = '') => ({
    ...season(1, count),
    status,
    episodes,
    eps: Array.from({ length: count }, (_, i) => ({
      title: `Episode ${i + 1}`,
      coverURL: '',
      path: `shahiid:${i + 1}:x`,
    })),
  });
  const all = (count: number) =>
    Array.from({ length: count }, (_, i) => `shahiid:${i + 1}:x`);
  const watched = (what: ReturnType<typeof anime>, picked: string[]) => {
    markEpisodes(key, what, picked, true);
    return placeAt(`/${key}`);
  };

  test('once every episode is watched and no more are coming', () => {
    expect(watched(anime(13), all(13))?.completed).toBe(true);
  });

  test('not while it goes on, or while the site is missing some', () => {
    const going = watched(anime(5, 'Ongoing'), all(5));
    expect(going).toMatchObject({ caughtUp: true, completed: false });
    localStorage.clear();
    expect(watched(anime(5, 'Completed', '13'), all(5))?.completed).toBe(false);
  });

  test('not with a gap, until that is watched too', () => {
    expect(watched(anime(5), all(5).slice(1))?.completed).toBe(false);
    expect(watched(anime(5), all(5))?.completed).toBe(true);
  });

  test('what was watched before gets it from its page', () => {
    watched(anime(5, 'Ongoing'), all(5));
    syncEpisodes(key, anime(5));
    expect(placeAt(`/${key}`)?.completed).toBe(true);
  });

  test('chapters too', () => {
    const details = { ...manga(20), status: 'Completed' } as MangaDetails;
    markChapters(KEY, details, range(1, 20), true);
    expect(placeAt('/3asq/manga/kingdom')?.completed).toBe(true);
    syncChapters(KEY, { ...details, totalChapters: '40' });
    expect(placeAt('/3asq/manga/kingdom')?.completed).toBe(false);
  });

  test('the last episode shows both numbers', () => {
    const last = { label: 'Episode 13 (final)', newest: '13' };
    expect(withNewest(last as Parameters<typeof withNewest>[0])).toBe(
      'Ep. 13 / 13',
    );
  });
});
