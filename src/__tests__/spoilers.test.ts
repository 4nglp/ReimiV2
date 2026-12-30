import { ahead, isStillToCome } from '../renderer/lib/spoilers';
import type { Watching } from '../renderer/lib/store';

const keys = ['1', '2', '3', '4', '5'];
const left = (...from: Parameters<typeof ahead>) => [...ahead(...from)];

describe('what is still to come', () => {
  test('is all after the furthest one, also over a gap', () => {
    expect(left(keys, ['1', '3'])).toEqual(['4', '5']);
    expect(left(keys, ['1'], '2')).toEqual(['3', '4', '5']);
    expect(left(keys, keys)).toEqual([]);
  });

  test('leaves the first one before anything was opened', () => {
    expect(left(keys, [])).toEqual(['2', '3', '4', '5']);
    expect(left([], [])).toEqual([]);
  });

  test('is everything of a season after the one that is on', () => {
    expect(left(keys, ['old 1'], 'old 2')).toEqual(keys);
  });
});

describe('the newest episodes', () => {
  const all = {
    'anizone/seasons/a': {
      title: 'One Piece',
      path: 'p2',
      watched: ['p1'],
    } as Watching,
  };

  test('are only hidden of what was started', () => {
    expect(isStillToCome('p3', 'One piece', all)).toBe(true);
    expect(isStillToCome('p2', 'One Piece', all)).toBe(false);
    expect(isStillToCome('p1', 'One Piece', all)).toBe(false);
    expect(isStillToCome('q1', 'Bleach', all)).toBe(false);
  });
});
