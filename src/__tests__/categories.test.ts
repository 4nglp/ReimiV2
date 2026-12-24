import {
  createCategory,
  deleteCategory,
  fill,
  moveCategory,
  orderCategories,
  put,
  renameCategory,
  setBanner,
} from '../renderer/lib/categories';
import { banners, categories, library } from '../renderer/lib/store';

const inside = (name: string) =>
  library
    .get()
    .filter((item) => item.categories?.includes(name))
    .map(({ path }) => path);

beforeEach(() => {
  localStorage.clear();
  library.set(
    ['a', 'b', 'c'].map((path) => ({ title: path, posterURL: '', path })),
  );
});

test('a new one can have its titles right away', () => {
  expect(createCategory('  Reading   now ', ['a', 'c'])).toBe('Reading now');
  expect(categories.get()).toEqual(['Reading now']);
  expect(inside('Reading now')).toEqual(['a', 'c']);
});

test('names are unique, however they are written', () => {
  createCategory('Favorites');
  expect(createCategory('favorites ')).toBeUndefined();
  expect(createCategory('   ')).toBeUndefined();
  expect(categories.get()).toEqual(['Favorites']);
});

test('renaming keeps the titles and the place', () => {
  createCategory('One', ['a']);
  createCategory('Two', ['a', 'b']);
  expect(renameCategory('One', 'First')).toBe('First');
  expect(categories.get()).toEqual(['First', 'Two']);
  expect(inside('First')).toEqual(['a']);
  expect(renameCategory('First', 'two')).toBeUndefined();
  expect(renameCategory('First', 'FIRST')).toBe('FIRST');
  expect(inside('FIRST')).toEqual(['a']);
});

test('deleting can be undone, titles and place included', () => {
  createCategory('One', ['a']);
  createCategory('Two', ['a', 'b']);
  createCategory('Three');
  const undo = deleteCategory('Two');
  expect(categories.get()).toEqual(['One', 'Three']);
  expect(library.get()).toHaveLength(3);
  expect(inside('Two')).toEqual([]);
  undo();
  expect(categories.get()).toEqual(['One', 'Two', 'Three']);
  expect(inside('Two')).toEqual(['a', 'b']);
});

test('undoing an addition leaves what was there before', () => {
  createCategory('One', ['a']);
  const undo = put(['a', 'b'], 'One', true);
  expect(inside('One')).toEqual(['a', 'b']);
  undo();
  expect(inside('One')).toEqual(['a']);
});

test('filling sets exactly these titles', () => {
  createCategory('One', ['a', 'b']);
  createCategory('Two', ['a']);
  fill('One', ['b', 'c']);
  expect(inside('One')).toEqual(['b', 'c']);
  expect(inside('Two')).toEqual(['a']);
});

test('moving stops at both ends', () => {
  ['One', 'Two', 'Three'].forEach((name) => createCategory(name));
  moveCategory('Three', -1);
  expect(categories.get()).toEqual(['One', 'Three', 'Two']);
  moveCategory('One', -1);
  moveCategory('Two', 1);
  expect(categories.get()).toEqual(['One', 'Three', 'Two']);
});

test('putting them in order keeps all of them, and only them', () => {
  ['One', 'Two', 'Three'].forEach((name) => createCategory(name));
  orderCategories(['Three', 'Gone', 'One']);
  expect(categories.get()).toEqual(['Three', 'One', 'Two']);
});

test('the banner follows the name, and comes back with it', () => {
  const banner = { path: 'a', picture: 'a.jpg' };
  createCategory('One', ['a']);
  setBanner('One', banner);
  renameCategory('One', 'First');
  expect(banners.get()).toEqual({ First: banner });
  const undo = deleteCategory('First');
  expect(banners.get()).toEqual({});
  undo();
  expect(banners.get()).toEqual({ First: banner });
  setBanner('First');
  expect(banners.get()).toEqual({});
});
