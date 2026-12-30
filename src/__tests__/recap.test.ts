import { isBare } from '../renderer/lib/barePages';
import { lastBefore, pagesOf, placeAfterBreak } from '../renderer/lib/recap';
import type { Progress } from '../renderer/lib/store';

const DAY = 24 * 60 * 60_000;
const item: Progress = {
  title: 'Solo Leveling',
  posterURL: '',
  chapterPath: '12',
  chapterTitle: 'Chapter 12',
  page: 8,
  total: 20,
  updatedAt: 0,
  read: ['11'],
};

describe('coming back', () => {
  test('is after two weeks', () => {
    expect(placeAfterBreak(item, '12', 13 * DAY)).toBeNull();
    expect(placeAfterBreak(item, '12', 15 * DAY)).toBe(8);
    expect(placeAfterBreak(undefined, '12', 15 * DAY)).toBeNull();
  });

  test('is to the chapter after one that is read', () => {
    const read = {
      ...item,
      page: 20,
      read: ['11', '12'],
      next: { path: '13', title: 'Chapter 13' },
    };
    expect(placeAfterBreak(read, '13', 15 * DAY)).toBe(0);
    expect(placeAfterBreak(read, '12', 15 * DAY)).toBeNull();
    expect(
      placeAfterBreak({ ...read, next: undefined }, '12', 15 * DAY),
    ).toBeNull();
  });

  test('is not to another one', () => {
    expect(placeAfterBreak(item, '40', 15 * DAY)).toBeNull();
  });
});

test('the last pages are those before the place', () => {
  const pages = [1, 2, 3, 4, 5, 6];
  expect(lastBefore(pages, 3)).toEqual([4, 5, 6]);
  expect(lastBefore(pages, 3, 5)).toEqual([2, 3, 4]);
  expect(lastBefore(pages, 3, 2)).toEqual([1]);
});

test('a strip has more pieces, but not too many', () => {
  expect(pagesOf(20, false)).toBe(5);
  expect(pagesOf(20, true)).toBe(5);
  expect(pagesOf(80, true)).toBe(10);
  expect(pagesOf(400, true)).toBe(14);
});

test('empty pages and credits are left out', () => {
  const page = (dark: number) =>
    Array.from({ length: 100 }, (_, i) =>
      i < dark ? [0, 0, 0, 255] : [255, 255, 255, 255],
    ).flat();
  expect(isBare(page(0))).toBe(true);
  expect(isBare(page(6))).toBe(true);
  expect(isBare(page(30))).toBe(false);
});
