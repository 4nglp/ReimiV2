import {
  bringBack,
  changesOf,
  countChanges,
  fileName,
  readBackup,
  writeBackup,
} from '../renderer/lib/backup';
import {
  Progress,
  account,
  banners,
  categories,
  cloudUser,
  defaultPrefs,
  favorites,
  library,
  me,
  posters,
  prefs,
  progress,
  views,
  watching,
} from '../renderer/lib/store';

const place = (more: Partial<Progress>): Progress => ({
  title: 'A',
  posterURL: '',
  chapterPath: '3',
  chapterTitle: '3',
  page: 2,
  total: 9,
  updatedAt: 100,
  read: ['1', '2'],
  ...more,
});
const A = '/3asq/manga/a';
const item = (path = A, more = {}) => ({
  title: path,
  posterURL: '',
  path,
  ...more,
});
const file = (items: unknown[]) =>
  readBackup(JSON.stringify({ app: 'reimi', version: 1, at: 1, items }))!;
const wipe = () => {
  [library, favorites, categories].forEach((store) => store.set([]));
  [progress, watching, posters, banners, views].forEach((store) =>
    store.set({}),
  );
  me.set({});
  prefs.set(defaultPrefs);
};
const fill = () => {
  library.set([item(A, { categories: ['Weekly'] }), item('/atsumaru/manga/b')]);
  favorites.set([item()]);
  categories.set(['Weekly', 'Empty']);
  progress.set({ '3asq/a': place({}) });
  posters.set({ [A]: 'https://x/y.jpg' });
  me.set({ name: 'Me' });
  prefs.set({ ...defaultPrefs, speed: 1.5, hideSpoilers: true });
};
const stores = () =>
  JSON.stringify(
    [library, favorites, categories, progress, posters, me, prefs].map(
      (store) => store.get(),
    ),
  );

beforeEach(wipe);

it('brings all of it back to an empty computer, and undoes that', () => {
  fill();
  const text = writeBackup(5);
  const all = stores();
  wipe();
  const empty = stores();
  const backup = readBackup(text)!;
  expect(backup.at).toBe(5);
  const undo = bringBack(changesOf(backup));
  expect(stores()).toBe(all);
  expect(changesOf(backup).size).toBe(0);
  undo();
  expect(stores()).toBe(empty);
});

it('has no logins in it', () => {
  fill();
  account.set({ token: 'secret-token', id: 1, name: 'x' });
  cloudUser.set({ access: 'secret-access', refresh: 'secret-too' } as never);
  expect(writeBackup()).not.toContain('secret');
  account.set(null);
  cloudUser.set(null);
});

describe('an old file', () => {
  it('does not undo newer progress, but adds what it has read', () => {
    fill();
    const text = writeBackup();
    progress.set({
      '3asq/a': place({ chapterPath: '9', updatedAt: 200, read: ['8'] }),
    });
    bringBack(changesOf(readBackup(text)!));
    expect(progress.get()['3asq/a']).toMatchObject({
      chapterPath: '9',
      updatedAt: 200,
      read: ['8', '1', '2'],
    });
  });
  it('goes on from its place where that is the later one', () => {
    fill();
    const text = writeBackup();
    progress.set({
      '3asq/a': place({ chapterPath: '1', updatedAt: 1, read: [] }),
    });
    bringBack(changesOf(readBackup(text)!));
    expect(progress.get()['3asq/a'].chapterPath).toBe('3');
  });
  it('leaves settings, pictures and names that were changed since', () => {
    fill();
    const text = writeBackup();
    prefs.update((all) => ({ ...all, speed: 2, hideSpoilers: false }));
    posters.set({ [A]: 'https://x/new.jpg' });
    me.set({ name: 'New' });
    bringBack(changesOf(readBackup(text)!));
    expect(prefs.get().speed).toBe(2);
    expect(posters.get()[A]).toBe('https://x/new.jpg');
    expect(me.get().name).toBe('New');
  });
  it('puts categories together, whatever their capitals', () => {
    fill();
    const text = writeBackup();
    categories.set(['weekly', 'Other']);
    library.set([item(A, { categories: ['Other'] })]);
    bringBack(changesOf(readBackup(text)!));
    expect(categories.get()).toEqual(['weekly', 'Other', 'Empty']);
    expect(library.get()[0].categories).toEqual(['Other', 'weekly']);
  });
});

it('counts what it adds', () => {
  fill();
  const text = writeBackup();
  wipe();
  library.set([item()]);
  categories.set(['Weekly']);
  expect(countChanges(changesOf(readBackup(text)!))).toMatchObject({
    titles: 1,
    places: 1,
    favorites: 1,
    categories: 1,
  });
});

describe('what isn’t a backup', () => {
  it('is refused', () => {
    [
      '',
      'x',
      '[]',
      '{}',
      '{"app":"other","items":[]}',
      '{"app":"reimi"}',
    ].forEach((text) => expect(readBackup(text)).toBeNull());
  });
  it('has its broken parts left out', () => {
    const { items } = file([
      ['library|/3asq/manga/a', item()],
      ['library|/3asq/manga/b', item()],
      ['library|https://bad', item('https://bad')],
      ['library|/3asq/manga/c', { ...item('/3asq/manga/c'), categories: 'x' }],
      ['favorites|/3asq/manga/a', null],
      ['progress|3asq/a', { ...place({}), read: 'all' }],
      ['progress|__proto__', place({})],
      ['watching|animes/x', { title: 'x' }],
      ['prefs|speed', 'fast'],
      ['prefs|sourcesOff', [1]],
      ['prefs|unheard', 1],
      ['prefs|constructor', {}],
      ['nothing|x', 1],
      ['categories|all', ['One']],
      'x',
      [1, 2],
    ]);
    expect([...items.keys()]).toEqual([
      'library|/3asq/manga/a',
      'categories|all',
    ]);
  });
});

it('is named after the day', () => {
  expect(fileName(new Date(2026, 11, 3))).toBe('Reimi backup 2026-12-03.json');
});
