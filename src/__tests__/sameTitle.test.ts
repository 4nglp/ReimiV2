import { closest, together } from '../renderer/lib/sameTitle';

const on = (source: string, title: string, kind = 'manga') => ({
  title,
  to: `/${source}/${kind}/${title.toLowerCase().replace(/\W+/g, '-')}`,
});

test('one title of several sources is one, with all of them', () => {
  const found = together([
    [
      on('atsumaru', 'Solo Leveling'),
      on('atsumaru', 'Solo Leveling: Ragnarok'),
    ],
    [on('despair', 'Solo-Leveling (Manga)'), on('despair', 'سولو')],
  ]);
  expect(found.map(({ title, on: places }) => [title, places.length])).toEqual([
    ['Solo Leveling', 2],
    ['Solo Leveling: Ragnarok', 1],
    ['سولو', 1],
  ]);
});

test('two of one source, or a film and its series, stay apart', () => {
  const twice = [
    on('a', 'Fate'),
    { ...on('a', 'Fate'), to: '/a/manga/fate-2' },
  ];
  expect(together([twice])).toHaveLength(2);
  expect(
    together([twice, [on('b', 'Fate')]]).map((one) => one.on.length),
  ).toEqual([2, 1]);
  expect(
    together([[on('a', 'Akira', 'movies')], [on('b', 'Akira', 'seasons')]]),
  ).toHaveLength(2);
});

test('what was meant comes first', () => {
  const all = ['The Beginning', 'My Frieren', 'Frieren 2', 'Frieren'].map(
    (title) => ({ title }),
  );
  expect(closest(all, 'frieren').map(({ title }) => title)).toEqual([
    'Frieren',
    'Frieren 2',
    'My Frieren',
    'The Beginning',
  ]);
});
