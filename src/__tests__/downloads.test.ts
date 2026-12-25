import {
  download,
  removeDownloads,
  stopDownloads,
  tryAgain,
  upNextIn,
} from '../renderer/lib/downloads';
import { savedChapter } from '../renderer/lib/downloaded';
import {
  Progress,
  SavedSeries,
  downloadQueue,
  downloads,
} from '../renderer/lib/store';
import { sizeOf } from '../renderer/lib/text';
import { mangaSources } from '../renderer/sources/manga';
import { MangaDetails } from '../renderer/types';

const key = 'test/one';
const details = {
  title: 'One',
  posterURL: '',
  description: '',
  genres: [],
  chapters: ['3', '2', '1'].map((path) => ({ path, title: `Chapter ${path}` })),
} as MangaDetails;

const files = new Map<string, unknown>();
const gone = new Set<string>();
const asked: string[] = [];
let hold: Promise<void> | undefined;

const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  }
  expect(check()).toBe(true);
};
const savedPaths = () =>
  Object.keys(downloads.get()[key]?.chapters ?? {}).sort();
const isIdle = () => downloadQueue.get().every(({ error }) => error);

beforeAll(() => {
  const invoke = async (channel: string, ...args: any[]) => {
    const [series, chapter, file, data] = args;
    const folder = `${series}|${chapter ?? ''}`;
    if (channel === 'keep-download') {
      files.set(`${folder}|${file}`, data);
      return `reimi-download://file/${series}/${chapter}/${file}`;
    }
    if (channel === 'read-download')
      return files.get(`${folder}|${file}`) ?? null;
    [...files.keys()]
      .filter((name) =>
        name.startsWith(chapter === null ? `${series}|` : `${folder}|`),
      )
      .forEach((name) => files.delete(name));
    return undefined;
  };
  Object.assign(window, { electron: { ipcRenderer: { invoke } } });
  mangaSources.test = {
    name: 'Test',
    details: async () => details,
    chapter: async (_: string, path: string) => ({
      title: `Chapter ${path}`,
      pages: [1, 2, 3, 4, 5].map((n) => `https://site/${path}/${n}.jpg`),
    }),
  } as unknown as (typeof mangaSources)[string];
  global.fetch = (async (url: string) => {
    asked.push(url);
    await hold;
    const missing = gone.has(url);
    return {
      ok: !missing,
      status: missing ? 404 : 200,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => new Uint8Array(1000).buffer,
    };
  }) as unknown as typeof fetch;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

beforeEach(async () => {
  hold = undefined;
  gone.clear();
  stopDownloads();
  await until(isIdle);
  localStorage.clear();
  files.clear();
  asked.length = 0;
});

test('chapters are saved in the order they are read, with their pages', async () => {
  expect(download(key, details, ['3', '1'])).toBe(2);
  // Those that wait already aren't added again.
  expect(download(key, details, ['1', '3'])).toBe(0);
  await until(() => savedPaths().length === 2);
  expect(asked[0]).toBe('https://site/1/1.jpg');
  const chapter = await savedChapter(key, '1');
  expect(chapter?.pages).toHaveLength(5);
  expect(chapter?.pages[4]).toBe('reimi-download://file/test/one/1/5');
  expect(downloads.get()[key].chapters['3'].place).toBe(3);
  expect(downloads.get()[key].chapters['1'].bytes).toBeGreaterThan(5000);
  expect(await savedChapter(key, '2')).toBeNull();
});

test('one whose pages are gone is not kept, and can be tried again', async () => {
  gone.add('https://site/1/4.jpg');
  download(key, details, ['1', '2']);
  await until(() => savedPaths().join() === '2' && isIdle());
  expect(downloadQueue.get()).toMatchObject([
    { path: '1', error: expect.stringMatching(/deleted/) },
  ]);
  await until(() => ![...files.keys()].some((f) => f.startsWith(`${key}|1|`)));
  gone.clear();
  tryAgain();
  await until(() => savedPaths().join() === '1,2');
  await until(() => downloadQueue.get().length === 0);
});

test('stopping leaves nothing half saved', async () => {
  let go = () => {};
  hold = new Promise((resolve) => {
    go = resolve;
  });
  download(key, details, ['1', '2']);
  await until(() => asked.length > 0);
  stopDownloads();
  go();
  await until(() => files.size === 0 && downloadQueue.get().length === 0);
  await new Promise((resolve) => {
    setTimeout(resolve, 100);
  });
  expect(savedPaths()).toEqual([]);
  expect(files.size).toBe(0);
});

test('removing can be undone', async () => {
  download(key, details, ['1', '2']);
  await until(() => savedPaths().length === 2);
  const undo = removeDownloads(key, ['1', '2']);
  expect(downloads.get()[key]).toBeUndefined();
  expect(await savedChapter(key, '1')).toBeNull();
  undo();
  expect((await savedChapter(key, '1'))?.pages).toHaveLength(5);
});

test('one whose files are gone is taken off the list', async () => {
  download(key, details, ['1']);
  await until(() => savedPaths().length === 1);
  files.clear();
  expect(await savedChapter(key, '1')).toBeNull();
  expect(savedPaths()).toEqual([]);
});

describe('what to read next of those saved', () => {
  const series = {
    chapters: Object.fromEntries(
      ['2', '3', '5'].map((n) => [n, { title: n, place: Number(n) }]),
    ),
  } as unknown as SavedSeries;
  const at = (chapterPath: string, read: string[], page = 1) =>
    ({ chapterPath, read, page, total: 9 }) as Progress;

  test('the first, the one that was left, or the one after it', () => {
    expect(upNextIn(series)?.path).toBe('2');
    expect(upNextIn(series, at('3', ['2'], 4))?.path).toBe('3');
    expect(upNextIn(series, at('3', ['2', '3'], 9))?.path).toBe('5');
    expect(upNextIn(series, at('5', ['2', '3', '5'], 9))).toBeUndefined();
  });
});

test('sizes', () => {
  expect(sizeOf(20_000)).toBe('20 KB');
  expect(sizeOf(2_400_000)).toBe('2.3 MB');
  expect(sizeOf(250_000_000)).toBe('238 MB');
  expect(sizeOf(3_000_000_000)).toBe('2.8 GB');
});
