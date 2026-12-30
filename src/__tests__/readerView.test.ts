import { changeView, viewFor } from '../renderer/lib/readerView';
import { defaultPrefs, prefs, views } from '../renderer/lib/store';

const usual = { ...defaultPrefs, fit: 'width' as const };

test('each type opens the way it was made', () => {
  expect(viewFor('Manhwa', undefined, usual)).toEqual({
    mode: 'strip',
    fit: 'width',
    forward: 'right',
  });
  expect(viewFor('Manga', undefined, usual)).toEqual({
    mode: 'paged',
    fit: 'width',
    forward: 'left',
  });
  expect(viewFor(undefined, undefined, usual).forward).toBe('right');
});

test('what was chosen for a title counts more, unless all are to be alike', () => {
  const own = { mode: 'paged' as const };
  expect(viewFor('Manhwa', own, usual).mode).toBe('paged');
  const alike = { ...usual, fitToType: false };
  expect(viewFor('Manga', { mode: 'strip' }, alike)).toEqual({
    mode: 'paged',
    fit: 'width',
    forward: 'right',
  });
});

test('a change is kept for the title, or for all', () => {
  changeView('a/x', { forward: 'left' });
  changeView('a/x', { mode: 'strip' });
  expect(views.get()).toEqual({ 'a/x': { forward: 'left', mode: 'strip' } });
  expect(prefs.get().mode).toBe('paged');
  prefs.update((all) => ({ ...all, fitToType: false }));
  changeView('a/x', { mode: 'strip' });
  expect(prefs.get().mode).toBe('strip');
});
