import {
  bubbleWidth,
  findHowTos,
  findTarget,
  pageKind,
  placeBubble,
  startTour,
  stepsHere,
  touring,
} from '../renderer/lib/guide';
import { invited, prefs, library } from '../renderer/lib/store';
import {
  GROUPS,
  firstSteps,
  howTos,
  offered,
  pageTours,
  story,
  welcomeTour,
} from '../renderer/components/guide/tours';
import { sourceGroups } from '../renderer/sources/shown';

test('what kind of page an address is', () => {
  const kinds = {
    '/': 'library',
    '/favorites': 'library',
    '/category/a/b': 'category',
    '/3asq': 'source',
    '/3asq/search': 'search',
    '/search': 'search',
    '/3asq/manga/x': 'manga',
    '/3asq/read/x/1': 'reader',
    '/anizone/seasons/x': 'anime',
    '/shahiid/series/x': 'none',
    '/es/anizone:1:x': 'player',
    '/es/movies/x': 'player',
    '/people': 'people',
    '/people/odlan': 'person',
    '/chat/odlan': 'chat',
    '/year': 'none',
  };
  Object.entries(kinds).forEach(([path, kind]) =>
    expect([path, pageKind(path)]).toEqual([path, kind]),
  );
});

test('the bubble stays inside and off what it explains', () => {
  const bubble = { width: 340, height: 190 };
  const crosses = (
    a: { x: number; y: number; width: number; height: number },
    b: typeof a,
  ) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;
  [
    { width: 1440, height: 900 },
    { width: 1024, height: 640 },
  ].forEach((room) => {
    for (let x = 0; x < room.width - 60; x += 60)
      for (let y = 0; y < room.height - 40; y += 40) {
        const target = { x, y, width: 60, height: 40 };
        const at = { ...placeBubble(target, bubble, room), ...bubble };
        expect(crosses(at, target)).toBe(false);
        expect(at.x).toBeGreaterThanOrEqual(0);
        expect(at.y).toBeGreaterThanOrEqual(0);
        expect(at.x + at.width).toBeLessThanOrEqual(room.width);
        expect(at.y + at.height).toBeLessThanOrEqual(room.height);
      }
    // Something as large as the window: still inside
    const at = placeBubble({ x: 0, y: 0, ...room }, bubble, room);
    expect(at.x + bubble.width).toBeLessThanOrEqual(room.width);
    expect(at.y + bubble.height).toBeLessThanOrEqual(room.height);
  });
});

test('the bubble gets narrower to fit beside a large form', () => {
  const room = { width: 1024, height: 640 };
  const form = { x: 282, y: 17, width: 460, height: 606 };
  const width = bubbleWidth(form, room);
  expect(width).toBe(252);
  const { x } = placeBubble(form, { width, height: 220 }, room);
  expect(x).toBeGreaterThan(form.x + form.width);
  expect(bubbleWidth({ x: 9, y: 9, width: 80, height: 40 }, room)).toBe(340);
});

test('how-tos are found by other words too', () => {
  const ids = (query: string) => findHowTos(howTos, query).map(({ id }) => id);
  expect(ids('')).toHaveLength(howTos.length);
  expect(ids('offline')).toEqual(['download']);
  expect(ids('dub')).toEqual(['subtitles']);
  expect(ids('FOLDER')).toEqual(['category']);
  expect(ids('font size')).toEqual(['novel-text']);
  expect(ids('answer')).toEqual(['reply']);
  expect(ids('hotkey')).toEqual(['player-keys', 'reader-keys']);
  expect(ids('zzz')).toEqual([]);
});

test('everything the guide refers to is there', () => {
  const ids = howTos.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  howTos.forEach(({ group, steps }) => {
    expect(GROUPS).toContain(group);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.length).toBeLessThanOrEqual(5);
  });
  [...story(), ...firstSteps({ kept: false, started: false, sorted: false })]
    .map(({ howTo }) => howTo)
    .forEach((id) => expect(ids).toContain(id));
  Object.values(pageTours).forEach((steps) =>
    expect(steps.length).toBeLessThanOrEqual(5),
  );
  // Nobody reads more than that.
  [
    ...welcomeTour,
    ...howTos.flatMap(({ steps }) => steps),
    ...Object.values(pageTours).flat(),
  ].forEach(({ title, text }) => {
    expect(title.length).toBeLessThanOrEqual(40);
    expect(text.length).toBeLessThanOrEqual(150);
  });
});

test('nothing is offered for what one doesn’t have', () => {
  const has = (id: string) => offered().some((one) => one.id === id);
  expect(has('watch')).toBe(true);
  // Without an account there is nobody to recommend something to.
  expect(has('recommend')).toBe(false);
  expect(has('public')).toBe(false);
  const anime = sourceGroups[0].sources.map(({ id }) => id);
  prefs.update((all) => ({ ...all, sourcesOff: anime }));
  expect(has('watch')).toBe(false);
  expect(has('calendar')).toBe(false);
  expect(has('read')).toBe(true);
  prefs.update((all) => ({ ...all, sourcesOff: [] }));
});

test('steps for what isn’t on the page don’t count', () => {
  // The tests' browser has no sizes.
  jest
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockReturnValue({ width: 10, height: 10 } as DOMRect);
  document.body.innerHTML = `
    <p aria-hidden="true"><a data-tour="start"></a></p>
    <a id="shown" data-tour="start"></a><i data-tour="episode"></i>`;
  expect(findTarget('start')?.id).toBe('shown');
  expect(findTarget('related')).toBeUndefined();
  expect(stepsHere(pageTours.anime!).map(({ at }) => at)).toEqual([
    'start',
    'episode',
  ]);
});

test('starting one takes the invitation away and keeps nothing', () => {
  invited.set(true);
  startTour('welcome', welcomeTour);
  expect(touring.get()?.steps).toHaveLength(welcomeTour.length);
  expect(invited.get()).toBe(false);
  touring.set(null);
  startTour('page x', []);
  expect(touring.get()).toBeNull();
  expect(library.get()).toEqual([]);
});
