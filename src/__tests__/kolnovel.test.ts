import {
  getChapter,
  getChapters,
  latinNames,
  tidyTitle,
} from '../renderer/ext/kolnovel';
import { chapterLists } from '../renderer/lib/store';

const SIZE = 24;
/** The site: numbers of the chapters of each novel, oldest first */
const novels: Record<string, number[]> = {};
let asked: number[] = [];
let chapter = '';

const rowOf = (id: number) =>
  `<li data-kol-chapter-row data-chapter-id="${id}"><b data-kol-chapter-number="${id}"></b><b data-kol-chapter-title>Name ${'x'.repeat(id % 3)}!</b><time datetime="2026-01-02T00:00:00Z"></time></li>`;

beforeEach(() => {
  asked = [];
  global.fetch = jest.fn(async (input: string) => {
    const url = new URL(input);
    const answer = (text: string, json?: unknown) => ({
      ok: true,
      url: '',
      text: async () => text,
      json: async () => json,
    });
    if (url.searchParams.has('p')) return answer(chapter);
    const slug = url.pathname.match(/series\/([^/]+)/)?.[1];
    if (slug) {
      return answer(
        `<h1 class="kol-series-dossier__title">رواية</h1><div data-kol-chapter-index data-kol-series-id="${slug}" data-kol-volume-nonce="k"></div>`,
      );
    }
    const n = Number(url.searchParams.get('page'));
    const all = novels[url.searchParams.get('series_id')!];
    const pages = Math.ceil(all.length / SIZE);
    asked.push(n);
    return answer('', {
      success: true,
      data: {
        // It answers with the last page when asked for one after it.
        page: Math.min(n, pages),
        pages,
        total: all.length,
        html: all
          .slice((n - 1) * SIZE, n * SIZE)
          .map(rowOf)
          .join(''),
      },
    });
  }) as unknown as typeof fetch;
});

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
const paths = async (novel: string) =>
  (await getChapters(novel)).map(({ path }) => Number(path));

test('names as people write them', () => {
  expect(tidyTitle('العصر^المقفر^كول')).toBe('العصر المقفر');
  expect(tidyTitle('ملك&#038;الآلهة-')).toBe('ملك الآلهة');
  expect(tidyTitle('عودة الساحر - 4000')).toBe('عودة الساحر - 4000');
  expect(latinNames('나 혼자만 레벨업 , Solo Leveling')).toEqual([
    'Solo Leveling',
  ]);
  expect(latinNames('Mushoku Tensei , Jobless Reincarnation')).toEqual([
    'Mushoku Tensei',
    'Mushoku Tensei, Jobless Reincarnation',
    'Jobless Reincarnation',
  ]);
  expect(latinNames('بث رامي السهام')).toEqual([]);
});

test('all chapters, newest first', async () => {
  novels.short = range(50);
  expect(await paths('short')).toEqual(range(50).reverse());
  expect(asked.sort()).toEqual([1, 2, 3]);
  // Not long enough to keep
  expect(chapterLists.get().short).toBeUndefined();
});

test('of a long list only the last page is asked for again', async () => {
  novels.long = range(240);
  await getChapters('long');
  asked = [];
  novels.long = range(250);
  expect(await paths('long')).toEqual(range(250).reverse());
  expect(asked).toEqual([10, 11]);
});

test('one put in the middle is found', async () => {
  novels.moved = range(240);
  await getChapters('moved');
  novels.moved.splice(30, 0, 999);
  const found = await paths('moved');
  expect(found).toHaveLength(241);
  expect(found).toContain(999);
});

test('chapters that were taken away are gone', async () => {
  novels.fewer = range(240);
  await getChapters('fewer');
  novels.fewer = range(100);
  expect(await paths('fewer')).toEqual(range(100).reverse());
});

test('the text, without the title over it', async () => {
  chapter = `<span data-chapter-number="7"></span><h1 data-kol-reader-title>الفصل السابع: الباب</h1>
    <div id="kol_content"><style>p{}</style><p><b>الفصل السابع: الباب</b></p>
    <div><p>سطر
      أول</p></div><p>ثان<br>ثالث</p><p>&nbsp;</p><img src="/a.jpg"></div>`;
  const { title, text } = await getChapter('x', '7');
  expect(title).toBe('7 - الفصل السابع: الباب');
  // So short that the picture would be the chapter
  expect(text).toBeUndefined();
  chapter = chapter.replace('<img src="/a.jpg">', '');
  expect((await getChapter('x', '7')).text).toEqual(['سطر أول', 'ثان', 'ثالث']);
});

test('a chapter of pictures has pages', async () => {
  chapter =
    '<b data-chapter-number="9"></b><div id="kol_content"><p>صور</p><img src="/a.jpg"><img src="https://x.y/b.jpg"></div>';
  expect(await getChapter('x', '9')).toEqual({
    title: '9',
    pages: ['https://kolnovel.com/a.jpg', 'https://x.y/b.jpg'],
  });
});
