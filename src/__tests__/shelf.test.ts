import { fitBooks, fitShelf, placeOf } from '../renderer/lib/shelf';

const HEIGHT = 330;

describe('fitShelf', () => {
  it('gives a single one all the room', () => {
    expect(fitShelf(1200, HEIGHT, 1)).toEqual({
      open: 1200,
      spine: 0,
      total: 1200,
    });
  });

  it('fills the width exactly while they fit', () => {
    [2, 3, 5, 8, 12].forEach((count) => {
      const { open, spine, total } = fitShelf(1200, HEIGHT, count);
      expect(total).toBeCloseTo(1200);
      expect(open).toBeGreaterThanOrEqual(440);
      expect(spine).toBeGreaterThanOrEqual(52);
      expect(spine).toBeLessThanOrEqual(220);
    });
  });

  it('is wider than the page when there are too many', () => {
    const { spine, total } = fitShelf(1200, HEIGHT, 30);
    expect(spine).toBe(52);
    expect(total).toBeGreaterThan(1200);
  });
});

it('keeps a spine under the pointer when it opens', () => {
  const shelf = fitShelf(1200, HEIGHT, 5);
  [0, 1, 2, 3, 4].forEach((from) =>
    [0, 1, 2, 3, 4].forEach((to) => {
      const middle = placeOf(shelf, to, from) + shelf.spine / 2;
      const start = placeOf(shelf, to, to);
      expect(middle).toBeGreaterThan(start);
      expect(middle).toBeLessThan(start + shelf.open);
    }),
  );
});

describe('fitBooks', () => {
  const widthOf = (books: ReturnType<typeof fitBooks>, places: number) =>
    books.open + (places - 1) * books.spine;

  it('shows all of them while they fit', () => {
    [1, 2, 5, 9].forEach((count) => {
      const books = fitBooks(520, 300, count);
      expect(books.shown).toBe(count);
      expect(widthOf(books, count)).toBeLessThanOrEqual(520.01);
    });
  });

  it('leaves the last place for how many more there are', () => {
    const books = fitBooks(520, 300, 40);
    expect(books.shown).toBeLessThan(39);
    expect(widthOf(books, books.shown + 1)).toBeLessThanOrEqual(520.01);
  });
});
