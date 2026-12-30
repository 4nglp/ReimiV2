import {
  Chapter,
  allowedOf,
  getChapter,
  newestOf,
  oneOfEach,
  pathOf,
  plainText,
} from '../renderer/ext/atsumaru';
import { load, recall, remember } from '../renderer/lib/load';
import { withPlain } from '../renderer/lib/oldPaths';
import { homes, prefs } from '../renderer/lib/store';

const chapter = (
  title: string,
  number: number,
  index: number,
  group = 'a',
): Chapter => ({
  id: `${group}${index}`,
  title,
  number,
  index,
  pageCount: 20,
  scanlationMangaId: group,
  createdAt: 1794666326770,
});
const paths = (list: Chapter[]) => oneOfEach(list).map(pathOf);

test('the group with the most, and what only others have in its place', () => {
  const list = [
    chapter('Chapter 1', 1, 0),
    chapter('Chapter 2', 2, 1),
    chapter('Chapter 4', 4, 2),
    chapter('Chapter 2', 2, 0, 'b'),
    chapter('Chapter 3', 3, 1, 'b'),
    chapter('Chapter 5', 5, 0, 'c'),
  ];
  expect(paths(list)).toEqual(['5', '4', '3', '2', '1']);
  expect(oneOfEach(list).find(({ number }) => number === 2)?.id).toBe('a1');
});

test('prologues are not the chapters with the same number', () => {
  const list = [
    chapter('Prologue 1', 1, 0),
    chapter('Prologue 2', 2, 1),
    chapter('Chapter 1', 1, 2),
    chapter('Chapter 3', 3, 3),
    chapter('Chapter 0.5', 0.5, 0, 'b'),
  ];
  expect(paths(list)).toEqual(['3', '1', '0.5', 'prologue-2', 'prologue-1']);
});

test('a name after the number makes no other chapter of it', () => {
  const list = [
    chapter('Chapter 1', 1, 0),
    chapter('Chapter 2', 2, 1),
    chapter('Chapter 3: The End', 3, 2),
    chapter('Chapter 1 1.Prologue (1)', 1, 0, 'b'),
    chapter('Chapter 73Ruler of Death', 73, 1, 'b'),
    chapter('Ch 74', 74, 2, 'b'),
  ];
  expect(paths(list)).toEqual(['74', '73', '3', '2', '1']);
  expect(
    paths([...list, chapter('Afterword', 73.1, 1.5, 'b')]).slice(0, 3),
  ).toEqual(['74', 'afterword-73.1', '73']);
  // One without its number, and a word that only begins like it
  expect(pathOf(chapter('Chapter Entertaining Guest', 88.5, 0))).toBe('88.5');
  expect(pathOf(chapter('Epilogue 1', 1, 0))).toBe('epilogue-1');
});

test('what was saved by the old paths is put right', () => {
  const item = {
    chapterPath: 'chapter-161',
    next: { path: 'chapter-162', title: '162' },
    read: ['1', 'chapter-1', 'chapter-2.5', 'prologue-1'],
    ended: 9,
  };
  expect(withPlain('atsumaru/x', item)).toEqual({
    chapterPath: '161',
    next: { path: '162', title: '162' },
    read: ['1', '2.5', 'prologue-1'],
  });
  const other = { ...item, chapterPath: '3', next: undefined, read: ['3'] };
  expect(withPlain('atsumaru/x', other)).toBe(other);
  expect(withPlain('despair/x', item)).toBe(item);
});

test('chapters without pages are left out, and none is no problem', () => {
  expect(paths([{ ...chapter('Chapter 1', 1, 0), pageCount: 0 }])).toEqual([]);
  expect(paths([])).toEqual([]);
});

test('the most explicit titles are left out, whatever the setting', () => {
  expect(allowedOf(false)).toBe('isAdult:=false');
  expect(allowedOf(true)).toMatch(/^isAdult:=false && \(\(genreIds:!=/);
});

test('changing the setting drops the lists, also those still loading', async () => {
  let answer: (list: string[]) => void = () => {};
  const late = load(
    'latest:atsumaru/2',
    () =>
      new Promise<string[]>((resolve) => {
        answer = resolve;
      }),
  );
  remember('latest:atsumaru/1', ['old']);
  remember('latest:despair/1', ['kept']);
  prefs.update((all) => ({ ...all, volume: 0.5 }));
  expect(recall('latest:atsumaru/1')).toEqual(['old']);
  prefs.update((all) => ({ ...all, hideAdult: false }));
  answer(['old']);
  await late;
  expect(recall('latest:atsumaru/1')).toBeUndefined();
  expect(recall('latest:atsumaru/2')).toBeUndefined();
  expect(homes.get()).toEqual({ 'latest:despair/1': ['kept'] });
});

test('descriptions lose their marks and their source', () => {
  expect(
    plainText('**A dark** *fantasy*.\n\n*Source: Seven Seas, Vol. 1*'),
  ).toBe('A dark fantasy.');
  expect(plainText(null)).toBe('');
});

test('a chapter opens by its number, with its pages in order', async () => {
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    json: async () =>
      url.includes('allChapters')
        ? { chapters: [chapter('Ep. 47 - Stay', 47, 0)] }
        : {
            readChapter: {
              pages: [
                { image: '/static/pages/x/1.webp', number: 1 },
                { image: 'pages/x/0.webp', number: 0 },
              ],
            },
          },
  })) as unknown as typeof fetch;
  expect(await getChapter('x', '47')).toEqual({
    title: '47 - Stay',
    pages: [
      'https://cdn.atsu.moe/static/pages/x/0.webp',
      'https://cdn.atsu.moe/static/pages/x/1.webp',
    ],
  });
});

test('the newest are the highest, whichever group has them', () => {
  const list = [
    chapter('Chapter 83', 83, 90),
    chapter('Chapter 84', 84, 80, 'b'),
    chapter('Chapter 83', 83, 79, 'b'),
    chapter('Chapter 82', 82, 89),
  ];
  expect(newestOf(list).map(pathOf)).toEqual(['84', '83']);
});
