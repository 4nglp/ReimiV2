/**
 * Two computers and one account. `server` does what `supabase/setup.sql` does.
 */
import {
  categories,
  cloudUser,
  favorites,
  library,
  me,
  prefs,
  progress,
  synced,
  watching,
} from '../renderer/lib/store';
import { isAhead, logIn, syncNow } from '../renderer/lib/sync';
import { merge, mergeSet, same } from '../renderer/lib/syncRules';

type Row = {
  kind: string;
  key: string;
  value: unknown;
  rev: number;
  changed_at: string;
  added_at: string;
};
const mockServer = {
  rows: new Map<string, Row>(),
  clock: Date.parse('2026-01-01'),
  /** Something another computer does between two requests */
  between: undefined as (() => void) | undefined,
  user: 'me',
};
const mockSave = (changes: Omit<Row, 'changed_at' | 'added_at'>[]) =>
  changes.flatMap(({ kind, key, value, rev }) => {
    const id = `${kind}|${key}`;
    if ((mockServer.rows.get(id)?.rev ?? 0) !== rev) return [];
    mockServer.clock += 1;
    const row = { kind, key, value: value ?? null, rev: rev + 1 };
    const time = new Date(mockServer.clock).toISOString();
    const old = mockServer.rows.get(id);
    mockServer.rows.set(id, {
      ...JSON.parse(JSON.stringify(row)),
      changed_at: time,
      added_at: old && old.value !== null ? old.added_at : time,
    });
    return [{ kind, key, rev: row.rev }];
  });

jest.mock('../renderer/lib/cloud', () => ({
  hasCloud: true,
  signIn: async () => ({ user: { id: mockServer.user } }),
  enter: ({ user }: { user: { id: string } }) =>
    // eslint-disable-next-line global-require
    require('../renderer/lib/store').cloudUser.set({
      refresh: 'r',
      id: user.id,
      name: user.id,
    }),
  askCloud: async (path: string, body?: { changes: Row[] }) => {
    if (path.endsWith('/save')) {
      mockServer.between?.();
      mockServer.between = undefined;
      return mockSave(body!.changes);
    }
    const query = new URLSearchParams(path.split('?')[1]);
    const from = query.get('changed_at')?.replace('gte.', '') ?? '';
    return [...mockServer.rows.values()]
      .filter(({ changed_at: at }) => at >= from)
      .sort((a, b) => (a.changed_at < b.changed_at ? -1 : 1))
      .slice(0, Number(query.get('limit')));
  },
}));

const computers: Record<string, Record<string, string>> = {};
let at = 'one';
const goTo = (name: string) => {
  computers[at] = { ...localStorage };
  localStorage.clear();
  Object.entries(computers[name] ?? {}).forEach(([key, value]) =>
    localStorage.setItem(key, value),
  );
  at = name;
};
const user = (id = 'me') =>
  cloudUser.set({ refresh: 'r', id, name: id } as never);
const title = (name: string, more = {}) => ({
  title: name,
  posterURL: '',
  path: `/s/manga/${name}`,
  ...more,
});
const place = (page: number, updatedAt: number, read: string[]) =>
  ({ title: 'x', chapterPath: '1', page, updatedAt, read }) as never;
const names = () => library.get().map((item) => item.title);

beforeEach(() => {
  Object.keys(computers).forEach((name) => delete computers[name]);
  localStorage.clear();
  mockServer.rows.clear();
  mockServer.between = undefined;
  mockServer.user = 'me';
  at = 'one';
  user();
});

/** Both have the same to begin with. */
const agree = async () => {
  expect(await syncNow()).toBe(true);
  goTo('two');
  user();
  expect(await syncNow()).toBe(true);
};
const both = async () => {
  await syncNow();
  goTo(at === 'one' ? 'two' : 'one');
  await syncNow();
  goTo(at === 'one' ? 'two' : 'one');
  await syncNow();
};

test('a new computer gets everything, in order', async () => {
  library.set([title('a'), title('b', { categories: ['Now'] })]);
  categories.set(['Now', 'Later']);
  progress.set({ 's/a': place(3, 1, ['1']) });
  prefs.update((all) => ({ ...all, mode: 'strip', volume: 0.2 }));
  await agree();
  expect(names()).toEqual(['a', 'b']);
  expect(categories.get()).toEqual(['Now', 'Later']);
  expect(progress.get()['s/a'].read).toEqual(['1']);
  expect(prefs.get().mode).toBe('strip');
  expect(prefs.get().volume).toBe(1);
  expect(isAhead()).toBe(false);
});

test('the profile follows, each part of it on its own', async () => {
  me.set({ name: 'One', picture: 'data:image/webp;base64,AAAA' });
  await agree();
  expect(me.get()).toEqual({
    name: 'One',
    picture: 'data:image/webp;base64,AAAA',
  });
  me.set({ ...me.get(), bio: 'From two' });
  goTo('one');
  me.set({ name: 'New' });
  await both();
  expect(me.get()).toEqual({ name: 'New', bio: 'From two' });
  goTo('two');
  expect(me.get()).toEqual({ name: 'New', bio: 'From two' });
});

test('a title that changed keeps its place on a new computer', async () => {
  library.set([title('a'), title('b')]);
  await syncNow();
  library.set([title('a', { categories: ['x'] }), title('b')]);
  await agree();
  expect(names()).toEqual(['a', 'b']);
});

test('logging in on a computer that has a library loses neither', async () => {
  library.set([title('a')]);
  await syncNow();
  goTo('two');
  user();
  library.set([title('b')]);
  favorites.set([title('b')]);
  await both();
  expect(names().sort()).toEqual(['a', 'b']);
  goTo('one');
  expect(names().sort()).toEqual(['a', 'b']);
  expect(favorites.get()).toHaveLength(1);
});

test('what is removed on one goes on the other, and can come back', async () => {
  library.set([title('a'), title('b')]);
  await agree();
  library.set([title('b')]);
  await both();
  goTo('one');
  expect(names()).toEqual(['b']);
  library.set([title('b'), title('a')]);
  await both();
  goTo('two');
  expect(names()).toEqual(['b', 'a']);
});

test('changes to the same series on both are put together', async () => {
  library.set([title('a', { categories: ['x'] })]);
  progress.set({ 's/a': place(1, 1, ['1', '2']) });
  await agree();
  progress.set({ 's/a': place(9, 20, ['1', '2', '3']) });
  library.set([title('a', { categories: ['x', 'y'] })]);
  goTo('one');
  // Unmarked here, and read further than there, but earlier
  progress.set({ 's/a': place(5, 10, ['1', '4']) });
  library.set([title('a', { categories: [] })]);
  await both();
  await both();
  const check = () => {
    expect(progress.get()['s/a']).toMatchObject({ page: 9, updatedAt: 20 });
    expect([...progress.get()['s/a'].read].sort()).toEqual(['1', '3', '4']);
    expect(library.get()[0].categories).toEqual(['y']);
  };
  check();
  goTo('two');
  check();
});

test('read on one and removed on the other: it is kept', async () => {
  progress.set({ 's/a': place(1, 1, []) });
  await agree();
  progress.set({ 's/a': place(2, 2, ['1']) });
  goTo('one');
  progress.set({});
  await both();
  await both();
  expect(progress.get()['s/a'].read).toEqual(['1']);
});

test('a change that comes in between is not overwritten', async () => {
  watching.set({ m: { path: 'e', updatedAt: 1, watched: ['1'] } as never });
  await syncNow();
  mockServer.between = () => {
    const row = mockServer.rows.get('watching|m')!;
    mockSave([
      { ...row, value: { path: 'e', updatedAt: 5, watched: ['1', '2'] } },
    ]);
  };
  watching.set({
    m: { path: 'e', updatedAt: 3, watched: ['1', '3'] } as never,
  });
  expect(await syncNow()).toBe(true);
  expect(watching.get().m.updatedAt).toBe(5);
  expect([...watching.get().m.watched].sort()).toEqual(['1', '2', '3']);
  expect(isAhead()).toBe(false);
});

test('more than one page of things', async () => {
  library.set(Array.from({ length: 2300 }, (_, i) => title(`t${i}`)));
  await agree();
  expect(library.get()).toHaveLength(2300);
  expect(names()[2299]).toBe('t2299');
});

test("someone else's library isn't put into an account", async () => {
  library.set([title('mine')]);
  await syncNow();
  mockServer.rows.clear();
  mockServer.user = 'other';
  library.set([title('mine'), title('unsaved')]);
  await expect(logIn()).rejects.toThrow();
  expect(names()).toEqual(['mine', 'unsaved']);
  library.set([title('mine')]);
  expect(await logIn()).toBe('other');
  await syncNow();
  expect(names()).toEqual([]);
  expect(mockServer.rows.size).toBe(0);
  expect(synced.get()?.user).toBe('other');
});

test('what a newer version saved stays there', async () => {
  mockSave([{ kind: 'prefs', key: 'newOne', value: 5, rev: 0 }]);
  mockSave([{ kind: 'notes', key: 'a', value: 5, rev: 0 }]);
  await syncNow();
  await syncNow();
  expect(mockServer.rows.get('prefs|newOne')?.value).toBe(5);
  expect(mockServer.rows.get('notes|a')?.value).toBe(5);
});

test('the rules themselves', () => {
  expect(same({ a: 1, b: [1, { c: undefined }] }, { b: [1, {}], a: 1 })).toBe(
    true,
  );
  expect(same([], {})).toBe(false);
  expect(mergeSet(['a', 'b'], ['b', 'c'], ['a', 'b', 'd'])).toEqual([
    'b',
    'c',
    'd',
  ]);
  // Moved on one, added on the other
  expect(merge('categories', ['a', 'b'], ['a', 'b', 'c'], ['b', 'a'])).toEqual([
    'b',
    'a',
    'c',
  ]);
  expect(merge('prefs', undefined, 'strip', 'paged')).toBe('paged');
  expect(merge('prefs', 'a', 'b', 'c')).toBe('b');
});
