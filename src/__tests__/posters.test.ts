import {
  choosePoster,
  linkOf,
  seasonPage,
  withPoster,
} from '../renderer/lib/posters';
import { byCloseness } from '../renderer/lib/posterSearch';
import { posters } from '../renderer/lib/store';

const page = '/3asq/manga/berserk';
const own = 'https://site/own.jpg';
const chosen = 'https://art/chosen.jpg';

beforeEach(() => localStorage.clear());

describe('withPoster', () => {
  it('keeps the own poster where none was chosen', () => {
    expect(withPoster({}, own, [page])).toBe(own);
    expect(withPoster({}, undefined, [page])).toBe('');
  });

  it('puts the own one after the chosen one, to fall back to', () => {
    expect(withPoster({ [page]: chosen }, own, [page])).toBe(
      `${chosen}#${own}`,
    );
    expect(withPoster({ [page]: chosen }, undefined, [page])).toBe(chosen);
  });

  it('takes the first page something was chosen for', () => {
    const all = { '/a': 'one', '/b': 'two' };
    expect(withPoster(all, '', ['/x', '/b', '/a'])).toBe('two');
  });

  it('knows a page by its encoded path too', () => {
    const path = '/animerco/movies/فيلم';
    expect(withPoster({ [path]: chosen }, '', [encodeURI(path)])).toBe(chosen);
  });
});

describe('choosePoster', () => {
  it('saves it for every page of the title, and undoes that', () => {
    posters.set({ '/a': 'before', '/other': 'stays' });
    const undo = choosePoster(['/a', '/b'], chosen);
    expect(posters.get()).toEqual({
      '/a': chosen,
      '/b': chosen,
      '/other': 'stays',
    });
    undo();
    expect(posters.get()).toEqual({ '/a': 'before', '/other': 'stays' });
  });

  it('goes back to the original', () => {
    posters.set({ [page]: chosen });
    const undo = choosePoster([page]);
    expect(posters.get()).toEqual({});
    undo();
    expect(posters.get()).toEqual({ [page]: chosen });
  });
});

it('tells links from titles', () => {
  expect(linkOf(' https://art/a.jpg?w=2#part ')).toBe('https://art/a.jpg?w=2');
  expect(linkOf('Re:Zero')).toBeUndefined();
  expect(linkOf('One Piece')).toBeUndefined();
  expect(linkOf('file:///C:/a.jpg')).toBeUndefined();
});

it('finds the season of an episode', () => {
  expect(seasonPage('bleach-season-2-الحلقة-3')).toBe(
    '/animerco/seasons/bleach-season-2',
  );
});

it('puts the closest title first', () => {
  const found = ['One Piece Party', 'Two Piece', 'One Piece'];
  expect(byCloseness('One Piece', found, (name) => [name, undefined])[0]).toBe(
    'One Piece',
  );
});
