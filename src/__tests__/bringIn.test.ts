import {
  Entry,
  Found,
  Lists,
  addAll,
  catchUpAt,
  isKept,
  oncePerPage,
  readLists,
} from '../renderer/lib/bringIn';
import { catchUpManga } from '../renderer/lib/catchUp';
import { markChapters } from '../renderer/lib/marks';
import {
  catchingUp,
  categories,
  library,
  progress,
  waiting,
} from '../renderer/lib/store';
import { lookForAll } from '../renderer/sources/bringIn';
import { mangaSources } from '../renderer/sources/manga';
import { MangaDetails } from '../renderer/types';

jest.mock('../renderer/lib/catchUp');

const media = (id: number, more = {}) => ({
  id,
  type: 'MANGA' as const,
  format: 'MANGA',
  title: { romaji: `Title ${id}`, english: null },
  synonyms: [],
  coverImage: { large: '', extraLarge: '' },
  startDate: { year: 2020 },
  episodes: null,
  chapters: null,
  isAdult: false,
  ...more,
});
const row = (id: number, status: string, updatedAt = id, more = {}) => ({
  status,
  progress: 3,
  updatedAt,
  media: media(id, more),
});
const lists = (...entries: ReturnType<typeof row>[]): Lists => ({
  lists: [{ entries }],
});
const entry = (id: number, more: Partial<Entry> = {}): Entry => ({
  ...readLists([lists(row(id, 'CURRENT'))])[0],
  ...more,
});
const found = (
  id: number,
  more: Partial<Entry> = {},
  path?: string,
): Found => ({
  entry: entry(id, more),
  place: {
    path: path ?? `/3asq/manga/t${id}`,
    title: `Here ${id}`,
    posterURL: 'p',
  },
});

beforeEach(() => {
  library.set([]);
  categories.set([]);
  catchingUp.set([]);
  progress.set({});
});

describe('the lists', () => {
  it('have each title once, the last changed first, none for adults', () => {
    const all = readLists([
      lists(row(1, 'CURRENT'), row(2, 'PLANNING'), row(3, 'COMPLETED')),
      lists(row(1, 'CURRENT'), row(4, 'CURRENT', 4, { isAdult: true })),
    ]);
    expect(all.map(({ id, group }) => [id, group])).toEqual([
      [3, 'done'],
      [2, 'planned'],
      [1, 'going'],
    ]);
    expect(all[0].at).toBe(3000);
  });
  it('tell novels from manga and anime', () => {
    const all = readLists([
      lists(
        row(1, 'CURRENT', 3, { format: 'NOVEL' }),
        row(2, 'REPEATING', 2, { type: 'ANIME', format: 'TV' }),
        row(3, 'PAUSED', 1),
      ),
    ]);
    expect(all.map(({ kind }) => kind)).toEqual(['novels', 'anime', 'manga']);
  });
  it('know what the library has, of the same kind', () => {
    const at = (path: string) => [{ title: 'title 1', posterURL: '', path }];
    expect(isKept(entry(1), at('/atsumaru/manga/x'))).toBe(true);
    expect(isKept(entry(1), at('/anizone/seasons/x'))).toBe(false);
    expect(isKept(entry(1), at('/kolnovel/manga/x'))).toBe(false);
    expect(isKept(entry(2), at('/atsumaru/manga/x'))).toBe(false);
  });
});

describe('adding', () => {
  it('puts the last changed at the end, and what is started in the queue', () => {
    addAll(
      [
        found(3, { progress: 0, group: 'planned' }),
        found(2, { group: 'done', progress: 0 }),
        found(1),
      ],
      false,
    );
    expect(library.get().map(({ path }) => path)).toEqual([
      '/3asq/manga/t1',
      '/3asq/manga/t2',
      '/3asq/manga/t3',
    ]);
    expect(library.get()[0]).toEqual({
      title: 'Here 1',
      posterURL: 'p',
      path: '/3asq/manga/t1',
    });
    // What is in progress comes first.
    expect(catchingUp.get()).toEqual([
      { path: '/3asq/manga/t1', at: 1000 },
      { path: '/3asq/manga/t2', at: 2000 },
    ]);
    expect(categories.get()).toEqual([]);
  });
  it('has seasons that share a page once, and leaves what is there', () => {
    const page = '/animerco/animes/x';
    expect(oncePerPage([found(2, {}, page), found(1, {}, page)])).toHaveLength(
      1,
    );
    library.set([{ title: 'Mine', posterURL: '', path: '/3asq/manga/t1' }]);
    expect(addAll([found(1), found(2)], false).count).toBe(1);
    expect(library.get()[0].title).toBe('Mine');
  });
  it('makes categories only when wanted, in those that are there', () => {
    categories.set(['planned']);
    const { undo } = addAll([found(1), found(2, { group: 'planned' })], true);
    expect(categories.get()).toEqual(['planned', 'In progress']);
    expect(library.get().map((item) => item.categories)).toEqual([
      ['In progress'],
      ['planned'],
    ]);
    library.update((list) => [
      ...list,
      { title: 'New', posterURL: '', path: '/3asq/manga/new' },
    ]);
    undo();
    expect(library.get().map(({ title }) => title)).toEqual(['New']);
    expect(categories.get()).toEqual(['planned']);
    expect(catchingUp.get()).toEqual([]);
  });
});

describe('how far one is', () => {
  const details = {
    title: 'T',
    posterURL: '',
    chapters: [{ title: '1', path: '1' }],
  } as unknown as MangaDetails;
  beforeEach(() => {
    jest.spyOn(mangaSources['3asq'], 'details').mockResolvedValue(details);
    jest.mocked(catchUpManga).mockImplementation(async (key) => {
      markChapters(key, details, ['1'], true);
    });
  });
  it('keeps the time it was changed there', async () => {
    await catchUpAt('/3asq/manga/t1', 5000);
    expect(progress.get()['3asq/t1']).toMatchObject({
      read: ['1'],
      updatedAt: 5000,
    });
  });
  it('hides what was dropped, and sends nothing back', async () => {
    const stop = progress.subscribe(() =>
      waiting.set({ '3asq/t1': { at: 1, paths: [] } }),
    );
    await catchUpAt('/3asq/manga/t1', 5000, true);
    expect(progress.get()['3asq/t1'].hidden).toBe(true);
    expect(waiting.get()).toEqual({});
    stop();
  });
  it('but not where something was read here', async () => {
    markChapters('3asq/t1', details, ['1'], true);
    const { updatedAt } = progress.get()['3asq/t1'];
    await catchUpAt('/3asq/manga/t1', 5000);
    expect(progress.get()['3asq/t1'].updatedAt).toBeGreaterThanOrEqual(
      updatedAt,
    );
  });
});

describe('looking', () => {
  const prefer = { anime: 'anizone', manga: 'atsumaru', novels: 'kolnovel' };
  const entryHere = (id: number, title = `Title ${id}`, more = {}) => ({
    title,
    path: `p${id}`,
    posterUrl: '',
    ...more,
  });
  const searchOf = (source: string, search: (query: string) => unknown) =>
    jest
      .spyOn(mangaSources[source], 'search')
      .mockImplementation(async (query) => search(query) as never);
  const look = async (
    entries: Entry[],
    signal = new AbortController().signal,
  ) => {
    const answers = new Map<number, string | null | undefined>();
    await lookForAll(
      entries,
      prefer,
      ({ id }, answer) => answers.set(id, answer && answer.path),
      signal,
    );
    return answers;
  };

  // A stand-in for the same search goes on counting otherwise.
  beforeEach(() => jest.clearAllMocks());

  it('goes on to the other sources, and takes only the same name', async () => {
    searchOf('atsumaru', () => [
      entryHere(11),
      entryHere(99, 'Title 11 Side Story'),
    ]);
    searchOf('despair', () => [entryHere(12)]);
    searchOf('3asq', () => []);
    expect([...(await look([entry(11), entry(12), entry(13)]))]).toEqual(
      expect.arrayContaining([
        [11, '/atsumaru/manga/p11'],
        [12, '/despair/manga/p12'],
        [13, null],
      ]),
    );
  });
  it('trusts the number where a source knows it', async () => {
    searchOf('atsumaru', () => [
      entryHere(1, 'Title 21', { anilistId: 500 }),
      entryHere(2, 'Another name', { anilistId: 21 }),
    ]);
    expect((await look([entry(21)])).get(21)).toBe('/atsumaru/manga/p2');
  });
  it('says when it can’t be sure, and leaves a source that is down', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const asked = searchOf('atsumaru', () => {
      throw new Error('down');
    });
    searchOf('despair', () => []);
    searchOf('3asq', () => []);
    const many = Array.from({ length: 12 }, (_, i) => entry(100 + i));
    const answers = await look(many);
    expect([...answers.values()].every((answer) => answer === undefined)).toBe(
      true,
    );
    expect(answers.size).toBe(12);
    // Three failed; at most two others were on their way by then.
    expect(asked.mock.calls.length).toBeLessThanOrEqual(5);
    // Another source has it, but it isn't the one that was wanted.
    searchOf('despair', () => [entryHere(300)]);
    let place;
    await lookForAll(
      [entry(300)],
      prefer,
      (_, answer) => {
        place = answer;
      },
      new AbortController().signal,
    );
    expect(place).toMatchObject({ insteadOf: 'atsumaru' });
  });
  it('stops', async () => {
    const control = new AbortController();
    control.abort();
    expect((await look([entry(200)], control.signal)).size).toBe(0);
  });
});
