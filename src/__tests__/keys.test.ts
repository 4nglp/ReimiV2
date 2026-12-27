import {
  actionAt,
  canChoose,
  choose,
  isChanged,
  keyName,
  keyOfAction,
  keySets,
  withoutChanges,
} from '../renderer/lib/keys';

const press = (code: string, ctrlKey = false) => ({ code, ctrlKey });

test('every key does one thing only', () => {
  Object.values(keySets).forEach((actions) => {
    const codes = actions.flatMap((action) => [
      action.key,
      ...('also' in action ? [action.also] : []),
      ...('hidden' in action ? [action.hidden] : []),
    ]);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

test('a changed key does it, and the old one no longer', () => {
  const keys = choose('reader', 'fullscreen', 'KeyG', {});
  expect(actionAt('reader', press('KeyG'), keys)).toBe('fullscreen');
  expect(actionAt('reader', press('KeyF'), keys)).toBeUndefined();
  // The player has its own.
  expect(actionAt('player', press('KeyF'), keys)).toBe('fullscreen');
});

test('the arrows go on working beside it', () => {
  const keys = choose('player', 'forward', 'KeyL', {});
  expect(actionAt('player', press('ArrowRight'), keys)).toBe('forward');
  expect(actionAt('player', press('KeyL'), keys)).toBe('forward');
  expect(canChoose('player', 'ArrowRight')).toBe(false);
});

test('a key that is taken is swapped', () => {
  const keys = choose('player', 'mute', 'KeyF', {});
  expect(keyOfAction('player', 'mute', keys)).toBe('KeyF');
  expect(keyOfAction('player', 'fullscreen', keys)).toBe('KeyM');
});

test('swapping back leaves nothing changed', () => {
  const keys = choose('player', 'mute', 'KeyF', {});
  expect(choose('player', 'mute', 'KeyM', keys)).toEqual({});
});

test('Escape and the like stay', () => {
  ['Escape', 'Tab', 'ShiftLeft', 'PageDown', ''].forEach((code) =>
    expect(choose('reader', 'list', code, {})).toEqual({}),
  );
});

test('with Ctrl only the usual keys zoom', () => {
  const keys = choose('reader', 'zoomIn', 'KeyC', {});
  expect(actionAt('reader', press('KeyC', true), keys)).toBeUndefined();
  expect(actionAt('reader', press('Equal', true), keys)).toBe('zoomIn');
  expect(actionAt('reader', press('KeyF', true), {})).toBeUndefined();
});

test('one set goes back without the other', () => {
  const keys = choose('player', 'mute', 'KeyX', {
    'reader.list': 'KeyL',
  });
  expect(withoutChanges('player', keys)).toEqual({ 'reader.list': 'KeyL' });
  expect(isChanged('player', withoutChanges('player', keys))).toBe(false);
});

test('what they are called', () => {
  expect(
    ['KeyA', 'Digit0', 'Minus', 'Numpad5', 'Space', 'F2'].map(keyName),
  ).toEqual(['A', '0', '−', 'Num 5', 'Space', 'F2']);
});
