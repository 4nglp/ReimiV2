import { renderHook } from '@testing-library/react';
import { inCommon } from '../renderer/lib/common';
import { goingNow, useHistory, usePlaces } from '../renderer/lib/continue';
import {
  markChapters,
  markEpisodes,
  syncEpisodes,
} from '../renderer/lib/marks';
import { removeFromHistory, removedKeys } from '../renderer/lib/past';
import {
  Progress,
  Watching,
  favorites,
  hideProgress,
  hideWatching,
  inProgress,
  library,
  progress,
  watching,
} from '../renderer/lib/store';
import { merge } from '../renderer/lib/syncRules';
import { saveWatching } from '../renderer/lib/watching';
import { MangaDetails } from '../renderer/types';

const MANGA = 'atsumaru/fool-night';
const ANIME = 'anizone/seasons/hat';
const manga = (more: Partial<Progress> = {}): Progress => ({
  title: 'Fool Night',
  posterURL: 'cover',
  chapterPath: 'c-2',
  chapterTitle: 'Chapter 2',
  page: 3,
  total: 20,
  updatedAt: 10,
  next: { path: 'c-3', title: 'Chapter 3' },
  read: ['c-1'],
  ...more,
});
const anime = (more: Partial<Watching> = {}): Watching => ({
  title: 'Witch Hat Atelier',
  posterURL: 'picture',
  path: 'anizone:1:hat',
  time: 1400,
  duration: 1440,
  next: 'anizone:2:hat',
  updatedAt: 10,
  watched: ['anizone:1:hat'],
  ...more,
});
const season = (count: number) => ({
  title: 'Witch Hat Atelier',
  posterURL: 'poster',
  eps: Array.from({ length: count }, (_, i) => ({
    title: `Episode ${i + 1}`,
    coverURL: '',
    path: `anizone:${i + 1}:hat`,
  })),
});
/** Gone again after it, so changes to the stores don't reach it */
const once = <T>(hook: () => T) => {
  const { result, unmount } = renderHook(hook);
  unmount();
  return result.current;
};
const history = () =>
  once(useHistory)
    .map(({ key }) => key)
    .sort();
const lists = () => [
  ...inProgress(progress.get()).map(([key]) => key),
  ...inProgress(watching.get()).map(([key]) => key),
];

beforeEach(() => {
  library.set([]);
  favorites.set([]);
  progress.set({ [MANGA]: manga() });
  watching.set({ [ANIME]: anime() });
});

describe('taking a title out of the history', () => {
  test('takes it out of everything that counts it', () => {
    removeFromHistory(ANIME);
    expect(history()).toEqual([MANGA]);
    expect(goingNow().history.map(({ key }) => key)).toEqual([MANGA]);
    expect(lists()).toEqual([MANGA]);
    const theirs = [
      { title: 'Witch Hat Atelier', path: `/${ANIME}`, coverURL: '', note: '' },
    ];
    const mine = once(useHistory);
    expect(
      inCommon(
        theirs,
        mine.map(({ title, about }) => ({ title, path: about })),
      ),
    ).toEqual([]);
  });

  test('keeps its marks and where it was left', () => {
    removeFromHistory(MANGA);
    expect(progress.get()[MANGA].read).toEqual(['c-1']);
    const place = once(usePlaces)({
      title: '',
      posterURL: '',
      path: '/atsumaru/manga/fool-night',
    });
    expect(place?.label).toBe('Chapter 2');
  });

  test('can be undone, but not over what was done since', () => {
    removeFromHistory(ANIME)();
    expect(watching.get()[ANIME]).toEqual(anime());
    const undo = removeFromHistory(ANIME);
    saveWatching(ANIME, { ...anime(), path: 'anizone:2:hat', time: 60 });
    undo();
    expect(watching.get()[ANIME].path).toBe('anizone:2:hat');
  });

  test('works for one in the library too', () => {
    library.set([
      { title: '', posterURL: '', path: '/atsumaru/manga/fool-night' },
    ]);
    removeFromHistory(MANGA);
    expect(history()).toEqual([ANIME]);
  });

  test('finished ones can be taken out as well', () => {
    watching.set({ [ANIME]: anime({ next: undefined, hidden: true }) });
    expect(history()).toEqual([ANIME, MANGA].sort());
    removeFromHistory(ANIME);
    expect(history()).toEqual([MANGA]);
  });
});

describe('it is back', () => {
  test('once something of it is watched or marked', () => {
    removeFromHistory(ANIME);
    saveWatching(ANIME, anime());
    expect(lists()).toContain(ANIME);
    removeFromHistory(ANIME);
    markEpisodes(ANIME, season(3), ['anizone:2:hat'], true);
    expect(lists()).toContain(ANIME);

    removeFromHistory(MANGA);
    const details = {
      title: 'Fool Night',
      posterURL: 'cover',
      chapters: [3, 2, 1].map((n) => ({
        title: `Chapter ${n}`,
        path: `c-${n}`,
      })),
    } as MangaDetails;
    markChapters(MANGA, details, ['c-2'], true);
    expect(lists()).toContain(MANGA);
  });

  test('not because a new episode came out', () => {
    watching.set({ [ANIME]: anime({ next: undefined, hidden: true }) });
    removeFromHistory(ANIME);
    syncEpisodes(ANIME, season(2));
    expect(lists()).not.toContain(ANIME);
    expect(history()).not.toContain(ANIME);
  });
});

describe('what was hidden before there was a mark for it', () => {
  test('is out when it was left in the middle and is kept nowhere', () => {
    progress.set({ [MANGA]: manga({ hidden: true }) });
    watching.set({ [ANIME]: anime({ hidden: true }) });
    expect([...removedKeys()].sort()).toEqual([ANIME, MANGA].sort());
    favorites.set([{ title: '', posterURL: '', path: `/${ANIME}` }]);
    library.set([
      { title: '', posterURL: '', path: '/atsumaru/manga/fool-night' },
    ]);
    expect(removedKeys().size).toBe(0);
  });

  test('a series of Animerco is in the library by its season', () => {
    const key = 'animes/bleach';
    const path = 'bleach-season-2-الحلقة-5';
    watching.set({ [key]: anime({ path, hidden: true }) });
    expect(removedKeys().has(key)).toBe(true);
    library.set([
      {
        title: '',
        posterURL: '',
        path: '/animerco/seasons/bleach-season-2',
      },
    ]);
    expect(removedKeys().has(key)).toBe(false);
  });

  test('not when it only left the lists', () => {
    hideProgress(MANGA);
    hideWatching(ANIME);
    expect(lists()).toEqual([]);
    expect(history()).toHaveLength(2);
  });
});

describe('on two computers', () => {
  const removed = manga({ hidden: true, removed: 50 });
  test('it is out on both, also when the other saw a new chapter', () => {
    const other = manga({ newest: '9' });
    [merge('progress', manga(), removed, other)]
      .concat(merge('progress', manga(), other, removed))
      .forEach((one) => {
        progress.set({ [MANGA]: one as Progress });
        expect(history()).not.toContain(MANGA);
      });
  });

  test('reading on later brings it back', () => {
    const later = manga({ page: 9, updatedAt: 60 });
    const one = merge('progress', manga(), removed, later) as Progress;
    progress.set({ [MANGA]: one });
    expect(one.page).toBe(9);
    expect(lists()).toContain(MANGA);
  });
});
