import findManga from '../renderer/lib/findManga';
import { MangaEntry } from '../renderer/types';

const entry = (title: string): MangaEntry => ({
  title,
  path: title,
  posterUrl: '',
  chapters: [],
});
/** A site that finds only titles with all the words in them */
const site = (...titles: string[]) =>
  jest.fn(async (query: string) =>
    titles
      .filter((title) =>
        query
          .toLowerCase()
          .split(' ')
          .every((word) => title.toLowerCase().includes(word)),
      )
      .map(entry),
  );

test('finds it by whichever name the site uses, the closest first', async () => {
  const search = site('Solo Leveling: Origin', 'Solo Leveling');
  const found = await findManga(search, [
    'Solo Leveling',
    'Na Honjaman Level Up',
  ]);
  expect(found.map(({ title }) => title)).toEqual([
    'Solo Leveling',
    'Solo Leveling: Origin',
  ]);
});

test('tries the other names only when the first two find nothing', async () => {
  const search = site('Trash of the Count Family', 'Legend of the World');
  const names = [
    'Lout of Family',
    'Baekjakgaui Mangnaniga',
    '백작가의 망나니',
    'World',
    'Trash of the Count Family',
  ];
  expect((await findManga(search, names)).map(({ title }) => title)).toEqual([
    'Trash of the Count Family',
  ]);
  expect(search).not.toHaveBeenCalledWith('백작가의 망나니');

  const direct = site('Berserk');
  await findManga(direct, ['Berserk', 'Berserk', 'Berserk: The Prototype']);
  expect(direct).toHaveBeenCalledTimes(1);
});

test('a hyphen makes no difference', async () => {
  const found = await findManga(site('One Punch Man'), ['One-Punch Man']);
  expect(found).toHaveLength(1);
});

test('fails only when the site never answers', async () => {
  const down = async () => {
    throw new Error('down');
  };
  await expect(findManga(down, ['A b', 'C d'])).rejects.toThrow('down');
});
