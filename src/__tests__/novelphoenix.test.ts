import {
  getChapter,
  getChapters,
  getDetails,
  getLatest,
  nameOf,
  named,
  search,
  suitable,
} from '../renderer/ext/novelphoenix';
import areForAll from '../renderer/lib/forAll';
import { isIncomplete } from '../renderer/lib/load';
import { chapterLists, prefs } from '../renderer/lib/store';

/** The site: how many chapters each novel has, and its genres */
const novels: Record<string, { count: number; genres?: string[] }> = {};
let asked: string[] = [];
let refuse = 0;
let listed = '';
let chapter = '';

const row = (slug: string, n: number) =>
  `<li><a href="/novel/${slug}/chapter-${n}"><span class="chapter-no">Ch. ${n}</span><strong class="chapter-title">Name ${n}!</strong><time>3 years ago</time></a></li>`;

/** It only goes on, as what was asked before still counts. */
let clock = Date.parse('2027-01-02T12:00:00Z');

beforeEach(() => {
  jest.useFakeTimers({ now: clock });
  asked = [];
  refuse = 0;
  prefs.set({ ...prefs.get(), hideAdult: true });
  global.fetch = jest.fn(async (input: string) => {
    const url = new URL(input);
    asked.push(url.pathname + url.search);
    const answer = (text: string, status = 200) => ({
      ok: status < 400,
      status,
      text: async () => text,
    });
    if (refuse) {
      refuse -= 1;
      return answer('', 429);
    }
    const [, kind, slug, part] = url.pathname.split('/');
    if (kind !== 'novel') return answer(listed);
    const novel = novels[slug];
    if (!novel) return answer('', 404);
    if (part === 'chapters') {
      const from = (Number(url.searchParams.get('page')) - 1) * 100;
      const size = Math.min(100, novel.count - from);
      return answer(
        `<ul class="chapter-list">${Array.from({ length: size }, (_, i) => row(slug, from + i + 1)).join('')}</ul>`,
      );
    }
    if (part) return answer(chapter);
    return answer(`<h1 class="novel-title">${slug}</h1>
      <div class="header-stats"><span><strong>${novel.count}</strong><small>Chapters</small></span><span><strong>Ongoing</strong><small>Status</small></span></div>
      <div class="categories">${(novel.genres ?? ['Action']).map((name) => `<a href="/genre-x/all">${name}</a>`).join('')}</div>
      <a class="chapter-latest-container"><p class="latest">Chapter ${novel.count} The End</p><p class="update">Updated 21 hours ago</p></a>
      <div class="summary"><div class="content"><p>One.</p><p>Two.</p><div class="expand">Show More</div></div></div>`);
  }) as unknown as typeof fetch;
});
afterEach(() => {
  clock = Date.now() + 60_000;
  jest.useRealTimers();
});

/** Lets the time pass in which the site is asked slowly */
async function settle<T>(promise: Promise<T>, seconds = 90) {
  await jest.advanceTimersByTimeAsync(seconds * 1000);
  return promise;
}

test('names without the number in front', () => {
  expect(nameOf('Chapter 1 - 1: Nightmare Begins', 1)).toBe('Nightmare Begins');
  expect(nameOf('Chapter 199 - Fake Revolutionary (1)', 200)).toBe(
    'Fake Revolutionary (1)',
  );
  expect(nameOf('1. Good Morning Brother', 1)).toBe('Good Morning Brother');
  expect(nameOf('Chapter 3', 3)).toBe('');
  expect(nameOf('Chapter 0', 1)).toBe('');
  expect(nameOf('Book 1: Prologue', 1)).toBe('Book 1: Prologue');
  expect(nameOf('100 Ways to Die', 10)).toBe('100 Ways to Die');
  expect(nameOf('Chapter 10.82 KL (Pt. 2)', 805)).toBe('KL (Pt. 2)');
});

test('the page of a novel has its newest chapters at once', async () => {
  novels.short = { count: 30 };
  const details = await settle(getDetails('short'));
  expect(asked).toEqual(['/novel/short']);
  expect(details).toMatchObject({
    title: 'short',
    status: 'Ongoing',
    description: 'One.\n\nTwo.',
    genres: ['Action'],
  });
  expect(details.chapters).toHaveLength(24);
  expect(details.chapters[0]).toEqual({
    title: '30 - The End',
    path: 'chapter-30',
    date: '21 hours ago',
  });
});

test('a shorter list has all of its names', async () => {
  novels.middle = { count: 450 };
  const chapters = await settle(getChapters('middle'));
  expect(chapters).toHaveLength(450);
  expect(chapters[0].title).toBe('450 - Name 450!');
  expect(chapters[449]).toMatchObject({
    title: '1 - Name 1!',
    path: 'chapter-1',
  });
  expect(isIncomplete(chapters)).toBe(false);
  // Kept, so only the last page is asked for when there are more
  expect(chapterLists.get()['novelphoenix/middle'].pages).toHaveLength(4);
});

test('a long list is there at once, and its names follow', async () => {
  novels.long = { count: 3289 };
  named.set(null);
  const first = await settle(getChapters('long'), 1);
  expect(first).toHaveLength(3289);
  expect(first[0].title).toBe('3289 - Name 3289!');
  expect(first[3288]).toEqual({ title: '1', path: 'chapter-1' });
  expect(isIncomplete(first)).toBe(true);
  await jest.advanceTimersByTimeAsync(90_000);
  expect(named.get()).toEqual({ path: 'long' });
  asked = [];
  const all = await settle(getChapters('long'), 1);
  expect(asked).toEqual([]);
  expect(all.every(({ title }) => title.includes('Name'))).toBe(true);
  expect(new Set(all.map(({ path }) => path)).size).toBe(3289);
});

test('never more at once than the site takes, and refused ones again', async () => {
  novels.slow = { count: 5000 };
  const at: number[] = [];
  const real = global.fetch;
  global.fetch = ((address: string) => {
    at.push(Date.now());
    return real(address);
  }) as typeof fetch;
  refuse = 1;
  const chapters = await settle(getChapters('slow'), 150);
  expect(chapters).toHaveLength(5000);
  expect(at.length).toBe(52);
  at.forEach((from) =>
    expect(
      at.filter((t) => t >= from && t < from + 10_000).length,
    ).toBeLessThan(13),
  );
});

const card = (slug: string, title: string) =>
  `<li class="novel-item"><a href="/novel/${slug}"><img class="lazy" src="data:x" data-src="/server-1/${slug}.jpg"></a><h4 class="novel-title"><a>${title}</a></h4>
   <div class="novel-stats"><span>Rank 4</span><span>66 Chapters</span></div><div class="novel-stats"><span>5 days ago</span></div><div class="novel-stats">Status: <span class="status">Ongoing</span></div></li>`;

test('lists, without what is for adults', async () => {
  listed = `<div id="adv-result"><ul class="novel-list">${card('a', 'Fine')}${card('b', 'Villain (18+)')}${card('c', 'NTR: Help')}</ul></div>`;
  expect(await settle(getLatest(2))).toEqual([
    {
      title: 'Fine',
      path: 'a',
      posterUrl: 'https://novelphoenix.com/server-1/a.jpg',
      status: 'Ongoing',
      type: 'Novel',
      chapters: [{ title: '66', path: 'chapter-66', date: '5 days ago' }],
    },
  ]);
  const { searchParams } = new URL(asked[0], 'https://x.y');
  expect(searchParams.getAll('categories_excluded[]')).toEqual(['28', '29']);
  expect(searchParams.get('page')).toBe('2');
  prefs.set({ ...prefs.get(), hideAdult: false });
  expect(await settle(getLatest(2))).toHaveLength(3);
  expect(asked[1]).not.toContain('excluded');
});

test('a search has only what was found, not what the site suggests', async () => {
  listed = `<ul class="novel-list"></ul><section><ul class="novel-list">${card('a', 'Popular')}</ul></section>`;
  expect(await settle(search('zzz'))).toEqual([]);
});

test('others are never shown novels for adults', async () => {
  novels.fine = { count: 5, genres: ['Action', 'Mature'] };
  novels.smut = { count: 5, genres: ['Romance', 'Smut'] };
  prefs.set({ ...prefs.get(), hideAdult: false });
  expect(await settle(suitable(['fine', 'smut', 'gone']))).toEqual(
    new Set(['fine']),
  );
  asked = [];
  expect(
    await settle(
      areForAll([
        '/novelphoenix/manga/fine',
        '/novelphoenix/manga/smut',
        '/3asq/manga/x',
      ]),
    ),
  ).toEqual(new Set(['/novelphoenix/manga/fine', '/3asq/manga/x']));
  // What its page said is remembered.
  expect(asked).toEqual([]);
});

test('the text, without its title and who translated it', async () => {
  novels.text = { count: 9 };
  chapter = `<span class="chapter-title">Chapter 7 - 7: Crimson</span><div id="content" data-chapter-id="5"><h4>Chapter 7: Crimson</h4>
    <p><strong>Translator: </strong>A <strong>Editor: </strong>B</p><p>Painful!</p><p>***</p><p>He woke up.</p></div>`;
  expect(await settle(getChapter('text', 'chapter-7'))).toEqual({
    title: '7 - Crimson',
    pages: [],
    text: ['Painful!', '* * *', 'He woke up.'],
  });
  // The site's page for what isn't there has no number.
  chapter = '<div id="content"><p>Some novel pages moved</p></div>';
  const missing = getChapter('text', 'chapter-99').catch(() => 'missing');
  expect(await settle(missing)).toBe('missing');
});
