import { flowOf, pageAlong, placeOf } from '../renderer/lib/readerBar';
import { defaultPrefs } from '../renderer/lib/store';

test('it stays at the bottom, going the way the pages do, until it is changed', () => {
  expect(placeOf(defaultPrefs)).toBe('bottom');
  expect(flowOf(defaultPrefs, 'left')).toBe('left');
  expect(flowOf(defaultPrefs, 'right')).toBe('right');
  // Out of a file, or from a newer version
  expect(placeOf({ barAt: 'middle' as 'top' })).toBe('bottom');
});

test('each edge keeps its own way', () => {
  const chosen = { barAcross: 'right', barDown: 'up' } as const;
  expect(flowOf({ ...chosen, barAt: 'top' }, 'left')).toBe('right');
  expect(flowOf({ ...chosen, barAt: 'left' }, 'left')).toBe('up');
  expect(flowOf({ ...chosen, barAt: 'right', barDown: 'down' }, 'left')).toBe(
    'down',
  );
});

test('a click finds the page whichever way it fills', () => {
  const box = { left: 10, top: 20, width: 100, height: 200 };
  const at = (flow: Parameters<typeof pageAlong>[0], x: number, y: number) =>
    pageAlong(flow, { x, y }, box, 10);
  expect(at('right', 15, 0)).toBe(1);
  expect(at('left', 15, 0)).toBe(10);
  expect(at('down', 0, 25)).toBe(1);
  expect(at('up', 0, 25)).toBe(10);
  // Dragged past its ends
  expect(at('down', 0, 900)).toBe(10);
  expect(at('up', 0, 900)).toBe(1);
});
