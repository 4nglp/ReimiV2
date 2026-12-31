import {
  dropNotices,
  notify,
  seeNotices,
  alerts,
} from '../renderer/lib/notices';
import {
  compare,
  isDue,
  linesOf,
  pageOpen,
  textOf,
} from '../renderer/lib/releases';
import { Release, notices } from '../renderer/lib/store';

const chapters = (...numbers: (number | string)[]) => ({
  parts: numbers.map((n) => ({ path: `c${n}`, title: `Chapter ${n}` })),
  done: false,
});
const look = (
  before: Release | undefined,
  found: Parameters<typeof compare>[1],
  read: string[] = [],
) => compare(before, found, false, read, 1000);

test('the first look only remembers', () => {
  expect(look(undefined, chapters(3, 2, 1))).toMatchObject({
    newest: 3,
    label: 'Chapter 3',
    fresh: 0,
    at: 1000,
  });
});

test('what came out since adds up until the title is opened', () => {
  const first = look(undefined, chapters(3, 2, 1));
  const second = look(first, chapters(5, 4, 3, 2, 1));
  expect(second).toMatchObject({ newest: 5, fresh: 2 });
  expect(look(second, chapters(5, 4, 3))).toMatchObject({ fresh: 2 });
  const third = look(second, chapters(6, 5, 4));
  expect(third).toMatchObject({ fresh: 3, label: 'Chapter 6' });
  // Whoever opened it saw what is there now.
  const opened = { ...third, fresh: 0, opened: 900 };
  const quiet = look(opened, chapters(8, 7));
  expect(quiet).toMatchObject({ newest: 8, fresh: 0 });
  expect(quiet.opened).toBeUndefined();
  // Opened long ago, so what came since is news.
  expect(look({ ...opened, opened: -4e6 }, chapters(8, 7)).fresh).toBe(2);
  expect(look(quiet, chapters(9, 8))).toMatchObject({ fresh: 1 });
});

test('older ones, read ones and ones put up again are not new', () => {
  const known = look(undefined, chapters(10, 9));
  expect(look(known, chapters(10, 9, 4.5)).fresh).toBe(0);
  expect(look(known, chapters(12, 11, 10), ['c11']).fresh).toBe(1);
  const gone = look(known, chapters(9));
  expect(look(gone, chapters(10, 9)).fresh).toBe(0);
  // Two groups with the same chapter
  expect(look(known, chapters(11, 11)).fresh).toBe(1);
  // A page that came without its list
  expect(look(known, chapters())).toMatchObject({ newest: 10, fresh: 0 });
});

test('another season starts at 1 again', () => {
  const eps = (of: string, ...numbers: number[]) => ({
    of,
    done: false,
    parts: numbers.map((n) => ({ path: `${of}${n}`, title: `الحلقة ${n}` })),
  });
  const first = compare(undefined, eps('s1', 1, 12), true, [], 1);
  expect(compare(first, eps('s2', 1, 2), true, [], 2)).toMatchObject({
    newest: 2,
    fresh: 2,
    label: 'Episode 2',
  });
});

test('what it says', () => {
  expect(textOf({ at: 0, fresh: 1, label: 'Chapter 41' }, false)).toBe(
    'Chapter 41 is out',
  );
  expect(textOf({ at: 0, fresh: 3, label: 'Episode 7' }, true)).toBe(
    '3 new episodes, up to 7',
  );
});

test('several titles have a line each, and the rest are counted', () => {
  const one = { title: 'One Piece', label: 'Episode 7' };
  expect(linesOf([one, { title: 'Bleach' }, one])).toBe(
    'Episode 7: One Piece\nBleach\nEpisode 7: One Piece',
  );
  expect(linesOf([one, one, one, one, one])).toBe(
    'Episode 7: One Piece\nEpisode 7: One Piece\nand 3 more',
  );
  expect(linesOf([{ title: 'a'.repeat(80) }])).toHaveLength(42);
});

test('finished series are looked at less often', () => {
  const HOUR = 3_600_000;
  expect(isDue(undefined, 0)).toBe(true);
  expect(isDue({ at: 0, fresh: 0 }, 3 * HOUR)).toBe(true);
  expect(isDue({ at: 0, fresh: 0, done: true }, 3 * HOUR)).toBe(false);
  expect(isDue({ at: 0, fresh: 0, done: true }, 49 * HOUR)).toBe(true);
});

test('which title is open', () => {
  expect(pageOpen('/3asq/manga/a')).toBe('/3asq/manga/a');
  expect(pageOpen('/3asq/read/a/1')).toBe('/3asq/manga/a');
  expect(pageOpen('/es/anizone:1:x', '/anizone/seasons/x')).toBe(
    '/anizone/seasons/x',
  );
  expect(pageOpen('/people/odlan')).toBeUndefined();
  expect(pageOpen('/')).toBeUndefined();
});

test('notifications take the place of older ones about the same', () => {
  localStorage.clear();
  const one = { kind: 'release' as const, title: 'A', text: 'x', path: '/a' };
  notify({ ...one, id: 'a' });
  notify({ ...one, id: 'b' }, false);
  notify({ ...one, id: 'a', text: 'y' });
  expect(notices.get().map(({ id, text }) => id + text)).toEqual(['ay', 'bx']);
  expect(alerts.get().map(({ text }) => text)).toEqual(['y']);
  seeNotices(({ id }) => id === 'a');
  expect(notices.get().map(({ seen }) => seen)).toEqual([true, false]);
  dropNotices();
  expect(notices.get()).toEqual([]);
  expect(alerts.get()).toEqual([]);
});
