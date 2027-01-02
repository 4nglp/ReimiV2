import {
  defaultPrefs,
  greeted,
  invited,
  library,
  prefs,
} from '../renderer/lib/store';
import {
  choose,
  endWelcome,
  isNew,
  sourcesOf,
  welcome,
  whenWelcomed,
} from '../renderer/lib/welcome';

const ids = (...args: Parameters<typeof sourcesOf>) =>
  sourcesOf(...args).sources.map(({ id }) => id);

test('only who did nothing here yet is welcomed', () => {
  expect(greeted.get()).toBe('started');
  expect(isNew()).toBe(true);
  library.set([{ title: 'A', posterURL: '', path: '/3asq/manga/a' }]);
  expect(isNew()).toBe(false);
  library.set([]);
  prefs.set({ ...defaultPrefs, mode: 'strip' });
  expect(isNew()).toBe(false);
  prefs.set(defaultPrefs);
});

test('sources by language', () => {
  expect(ids('Anime', 'EN')).toEqual(['anizone']);
  expect(ids('Anime', 'AR')).toEqual(['anizone', 'shahiid', 'animerco']);
  expect(ids('Manga', 'AR')).toEqual(['despair', '3asq']);
  expect(ids('Manga', 'both')).toHaveLength(3);
  expect(ids('Novels', 'EN')).toEqual(['novelphoenix']);
  expect(sourcesOf('Novels', 'EN')).toMatchObject({ others: false });
  expect(sourcesOf('Novels', 'AR')).toMatchObject({ others: false });
});

test('what was not asked for is off, and can be chosen again', () => {
  choose(['Manga'], 'EN');
  expect(prefs.get().sourcesOff).not.toContain('atsumaru');
  expect(prefs.get().sourcesOff).toHaveLength(8);
  choose(['Anime', 'Manga', 'Novels'], 'both');
  expect(prefs.get().sourcesOff).toEqual([]);
  choose(['Anime'], 'AR');
  expect(prefs.get().subtitles.language).toBe('ar');
});

test('sources wait until it is over, and the guide is offered then', async () => {
  let isOver = false;
  const over = whenWelcomed().then(() => {
    isOver = true;
    return isOver;
  });
  await Promise.resolve();
  expect(isOver).toBe(false);
  endWelcome();
  await over;
  expect(greeted.get()).toBe('done');
  expect(welcome.get()).toBe(false);
  expect(invited.get()).toBe(true);
  await whenWelcomed();
});
