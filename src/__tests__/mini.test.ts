import { nearest } from '../renderer/lib/mini';

test('the small player goes to the corner it was dropped nearest to', () => {
  expect(nearest(100, 100, 1000, 600)).toBe('top-left');
  expect(nearest(900, 100, 1000, 600)).toBe('top-right');
  expect(nearest(499, 301, 1000, 600)).toBe('bottom-left');
  expect(nearest(500, 300, 1000, 600)).toBe('bottom-right');
  // Dragged out of the window
  expect(nearest(-50, 700, 1000, 600)).toBe('bottom-left');
});
