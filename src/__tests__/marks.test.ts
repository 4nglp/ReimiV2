import {
  markChapter,
  markEpisode,
  readUpTo,
  syncChapters,
  syncEpisodes,
} from '../renderer/lib/marks';
import { readNext } from '../renderer/lib/continue';
import { Progress, Watching, progress, watching } from '../renderer/lib/store';
import { saveWatching, upNext } from '../renderer/lib/watching';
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
const at = () => progress.get()[KEY] as Progress | undefined;
const place = () => readNext(at()!).chapterPath;
const readCount = () => at()?.read.length ?? 0;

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
const seen = () => watching.get()[SERIES] as Watching | undefined;

beforeEach(() => localStorage.clear());

describe('chapters', () => {
  test('marking one marks the ones before it and moves on to the next', () => {
    expect(markChapter(KEY, manga(200), 'ch-100', true).count).toBe(100);
    expect(readCount()).toBe(100);
    expect(at()!.read).toContain('ch-1');
    expect(at()!.read).not.toContain('ch-101');
    expect(place()).toBe('ch-101');
    expect(at()!.newest).toBe('200');
  });

  test('unmarking one unmarks the ones after it and goes back to it', () => {
    markChapter(KEY, manga(200), 'ch-100', true);
    expect(markChapter(KEY, manga(200), 'ch-91', false).count).toBe(10);
    expect(readCount()).toBe(90);
    expect(place()).toBe('ch-91');
  });

  test('unmarking the first forgets the series', () => {
    markChapter(KEY, manga(10), 'ch-5', true);
    markChapter(KEY, manga(10), 'ch-1', false);
    expect(at()).toBeUndefined();
  });

  test('undo puts everything back', () => {
    const { undo } = markChapter(KEY, manga(10), 'ch-5', true);
    undo();
    expect(at()).toBeUndefined();
    markChapter(KEY, manga(10), 'ch-5', true);
    const before = at();
    markChapter(KEY, manga(10), 'ch-2', false).undo();
    expect(at()).toEqual(before);
  });

  test('marking an earlier one keeps a place further on', () => {
    markChapter(KEY, manga(200), 'ch-1', true);
    progress.update((all) => ({
      ...all,
      [KEY]: { ...all[KEY], chapterPath: 'ch-150', page: 4, total: 20 },
    }));
    markChapter(KEY, manga(200), 'ch-100', true);
    expect(place()).toBe('ch-150');
    expect(at()!.page).toBe(4);
  });

  test('finishing one takes the ones before it along', () => {
    expect(readUpTo(manga(200), [], 'ch-100')).toHaveLength(100);
  });

  test('a new chapter comes up next, and old gaps are filled', () => {
    markChapter(KEY, manga(10), 'ch-10', true);
    expect(place()).toBe('ch-10');
    progress.update((all) => ({
      ...all,
      [KEY]: { ...all[KEY], read: ['ch-10'] },
    }));
    syncChapters(KEY, manga(11));
    expect(place()).toBe('ch-11');
    expect(readCount()).toBe(10);
    expect(at()!.newest).toBe('11');
  });
});

describe('episodes', () => {
  test('marking one marks the ones before it and moves on to the next', () => {
    expect(
      markEpisode(SERIES, season(1, 24), 'bleach-season-1-ep-12', true).count,
    ).toBe(12);
    expect(upNext(seen()!).path).toBe('bleach-season-1-ep-13');
    expect(seen()!.newest).toBe('24');
  });

  test('a finished season leaves the list until an episode comes out', () => {
    markEpisode(SERIES, season(1, 12), 'bleach-season-1-ep-12', true);
    expect(seen()!.hidden).toBe(true);
    syncEpisodes(SERIES, season(1, 13));
    expect(seen()!.hidden).toBe(false);
    expect(upNext(seen()!).path).toBe('bleach-season-1-ep-13');
  });

  test('an earlier season does not move the place, a later one does', () => {
    markEpisode(SERIES, season(2, 12), 'bleach-season-2-ep-3', true);
    markEpisode(SERIES, season(1, 12), 'bleach-season-1-ep-12', true);
    expect(upNext(seen()!).path).toBe('bleach-season-2-ep-4');
    expect(seen()!.watched).toHaveLength(15);
    markEpisode(SERIES, season(3, 12), 'bleach-season-3-ep-1', true);
    expect(upNext(seen()!).path).toBe('bleach-season-3-ep-2');
    markEpisode(SERIES, season(3, 12), 'bleach-season-3-ep-1', false);
    expect(upNext(seen()!).path).toBe('bleach-season-3-ep-1');
    expect(seen()!.watched).toHaveLength(15);
  });

  test('watching one to the end takes the ones before it along', () => {
    const item = { title: 'Bleach', posterURL: '', path: 'c', next: 'd' };
    saveWatching(SERIES, { ...item, time: 5, duration: 100, earlier: ['a'] });
    expect(seen()!.watched).toHaveLength(0);
    saveWatching(SERIES, {
      ...item,
      time: 95,
      duration: 100,
      earlier: ['a', 'b'],
    });
    expect(seen()!.watched.sort()).toEqual(['a', 'b', 'c']);
  });
});
