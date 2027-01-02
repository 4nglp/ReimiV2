import { numberAt, toRelated } from '../renderer/lib/related';
import { pickEntry, placesFor } from '../renderer/sources/findRelated';
import { prefs } from '../renderer/lib/store';

const node = (id: number, more = {}) => ({
  id,
  type: 'ANIME' as const,
  format: 'TV',
  status: 'FINISHED',
  isAdult: false,
  title: { romaji: `Title ${id}`, english: null },
  synonyms: [],
  episodes: 12,
  startDate: { year: 2000 + id },
  coverImage: { large: '' },
  ...more,
});
const works = (edges: [string, ReturnType<typeof node>][]) =>
  toRelated({
    ...node(1),
    relations: {
      edges: edges.map(([relationType, one]) => ({
        relationType,
        node: one,
      })),
    },
  }).related;

test('seasons come first, and what is no title of its own is left out', () => {
  const list = works([
    ['CHARACTER', node(2)],
    ['SOURCE', node(3, { type: 'MANGA', format: 'MANGA' })],
    ['SEQUEL', node(5)],
    ['SEQUEL', node(4)],
    ['PREQUEL', node(6)],
    ['SIDE_STORY', node(7, { format: 'MUSIC' })],
    ['SPIN_OFF', node(8, { isAdult: true })],
  ]);
  expect(list.map(({ id }) => id)).toEqual([6, 4, 5, 3]);
});

test('where to look', () => {
  const [anime, manga, novel] = works([
    ['SEQUEL', node(2)],
    ['SOURCE', node(3, { type: 'MANGA', format: 'MANGA' })],
    ['SOURCE', node(4, { type: 'MANGA', format: 'NOVEL' })],
  ]);
  // The same source where it has such titles, the English one for manga
  expect(placesFor('shahiid', anime)).toEqual(['shahiid']);
  expect(placesFor('3asq', manga)).toEqual(['3asq']);
  expect(placesFor('shahiid', manga)).toEqual(['atsumaru']);
  expect(placesFor('kolnovel', novel)).toEqual(['kolnovel']);
  expect(placesFor('anizone', novel)).toEqual([
    'novelphoenix',
    'despair-novels',
    'kolnovel',
  ]);
  expect(placesFor('atsumaru', anime)[0]).toBe('anizone');
  expect(placesFor('3asq', anime)).toEqual(['shahiid', 'animerco', 'anizone']);
  prefs.update((all) => ({ ...all, sourcesOff: ['shahiid'] }));
  expect(placesFor('3asq', anime)).toEqual(['animerco', 'anizone']);
});

test('only what has the same name', () => {
  const entries = [
    { title: 'One Piece Party', path: 'a' },
    { title: 'One Piece', path: 'b' },
  ];
  expect(pickEntry(['ONE PIECE'], entries)).toBe('b');
  expect(pickEntry(['ONE PIECE'], entries.slice(0, 1))).toBeNull();
  expect(pickEntry(['ONE PIECE'], [])).toBeNull();
});

test('its number, from its address', () => {
  expect(numberAt('https://anilist.co/anime/21')).toBe(21);
  expect(numberAt(undefined)).toBeUndefined();
});
