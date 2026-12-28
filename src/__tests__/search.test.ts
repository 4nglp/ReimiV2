import {
  EVERYWHERE,
  LIBRARY,
  categoryScope,
  matches,
  readCommand,
  scopeAt,
  sourceScope,
} from '../renderer/lib/search';

const scopes = [
  EVERYWHERE,
  LIBRARY,
  sourceScope('despair', 'Despair', 'Manga'),
  sourceScope('3asq', '3asq', 'Manga'),
  sourceScope('despair-novels', 'Despair', 'Novels'),
  sourceScope('kolnovel', 'Kolnovel', 'Novels'),
  categoryScope('My'),
  categoryScope('My list'),
];
const read = (text: string) => {
  const { scope, query, options } = readCommand(text, scopes);
  return scope ? [scope.id, query] : options.map(({ name }) => name);
};

test('a slash lists every place, and letters after it fewer', () => {
  expect(read('/')).toHaveLength(scopes.length);
  expect(read('/3')).toEqual(['3asq']);
  expect(read('/DES')).toEqual(['Despair', 'Despair novels']);
  expect(read('/novel')).toEqual(['Despair novels', 'Kolnovel']);
  expect(read('/nothing')).toEqual([]);
});

test('a name and a space is that place, and the rest is looked for', () => {
  expect(read('/3asq ')).toEqual(['3asq', '']);
  expect(read('/3asq solo leveling')).toEqual(['3asq', 'solo leveling']);
  expect(read('/All one piece')).toEqual(['all', 'one piece']);
  expect(read('/kolnovel  x')).toEqual(['kolnovel', 'x']);
});

test('of names that begin alike it waits for the longer one', () => {
  expect(read('/my ')).toEqual(['My list', 'My']);
  expect(read('/my list a')).toEqual(['category:My list', 'a']);
  expect(read('/my book')).toEqual(['category:My', 'book']);
  expect(read('/despair novels re')).toEqual(['despair-novels', 're']);
  expect(read('/despair-novels re')).toEqual(['despair-novels', 're']);
  expect(read('/despair solo')).toEqual(['despair', 'solo']);
});

test('it searches where one is', () => {
  const at = (path: string) => scopeAt(path, scopes).id;
  expect(at('/')).toBe('library');
  expect(at('/settings')).toBe('library');
  expect(at('/search')).toBe('all');
  expect(at('/3asq/manga/x')).toBe('3asq');
  expect(at('/category/My%20list')).toBe('category:My list');
  expect(at('/category/gone')).toBe('library');
});

test('every word has to be there, in any order', () => {
  expect(matches('Solo Leveling: Ragnarok', 'ragnarok solo')).toBe(true);
  expect(matches('Solo Leveling', 'solo max')).toBe(false);
});
