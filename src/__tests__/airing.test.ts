import {
  dayAt,
  dayNames,
  schedule,
  showsOf,
  weekFrom,
} from '../renderer/lib/airing';
import { compare } from '../renderer/lib/releases';
import { AniListAnime } from '../renderer/lib/anilistAnime';
import { Release, SeriesItem } from '../renderer/lib/store';

const item = (path: string, title = path): SeriesItem => ({
  path,
  title,
  posterURL: '',
});
const media = (id: number, next?: AniListAnime['next']) =>
  ({ id, next }) as AniListAnime;
const about = { title: 'x', malId: 1, count: 3 };
const release = (more: Partial<Release> = {}): Release => ({
  at: 1,
  fresh: 0,
  about,
  ...more,
});

test('only anime of the library that go on', () => {
  const { shows, left } = showsOf(
    [
      item('/anizone/seasons/on'),
      item('/shahiid/seasons/done'),
      item('/shahiid/seasons/%D8%A3'),
      item('/anizone/movies/film'),
      item('/atsumaru/manga/book'),
      item('/animerco/animes/unknown'),
      item('/animerco/animes/before'),
      item('/animerco/animes/silent'),
    ],
    {
      '/anizone/seasons/on': release(),
      '/shahiid/seasons/done': release({ done: true }),
      '/shahiid/seasons/أ': release(),
      '/animerco/animes/before': release({ about: undefined }),
      '/animerco/animes/silent': release({ about: null }),
    },
  );
  expect(shows.map((show) => show.item.path)).toEqual([
    '/anizone/seasons/on',
    '/shahiid/seasons/%D8%A3',
  ]);
  // Those that weren't looked at since the calendar is there
  expect(left).toBe(2);
});

test('in the week, after it, or without a date', () => {
  const { week, later, undated } = schedule(
    [
      { item: item('/a', 'A'), media: media(1, { episode: 9, at: 9e6 }) },
      { item: item('/a2', 'A elsewhere'), media: media(1) },
      { item: item('/b', 'B'), media: media(2, { episode: 1, at: 9e6 }) },
      { item: item('/c', 'C'), media: media(3) },
      { item: item('/d', 'D'), media: null },
      { item: item('/e', 'E'), media: media(5, { episode: 14, at: 2e6 }) },
      { item: item('/f', 'F'), media: media(6, { episode: 2, at: 10 }) },
    ],
    [
      { mediaId: 1, episode: 5, airingAt: 3000 },
      { mediaId: 1, episode: 4, airingAt: 1500 },
    ],
    1e6,
    5e6,
  );
  expect(week.map(({ path, episode }) => [path, episode])).toEqual([
    ['/a', 4],
    ['/e', 14],
    ['/a', 5],
  ]);
  expect(later).toMatchObject([{ title: 'B', episode: 1, at: 9e6 }]);
  expect(undated).toEqual(['C', 'D']);
});

test('days begin at midnight here, also across months', () => {
  const now = new Date(2026, 11, 28, 15, 30).getTime();
  expect(dayAt(0, now)).toBe(new Date(2026, 11, 28).getTime());
  expect(dayAt(5, now)).toBe(new Date(2027, 0, 2).getTime());
  expect(weekFrom(1, now)).toEqual({
    from: new Date(2027, 0, 4).getTime(),
    to: new Date(2027, 0, 11).getTime(),
  });
  expect(dayNames(dayAt(0, now), now)).toEqual({
    name: 'Today',
    date: 'December 28',
    isToday: true,
  });
  expect(dayNames(dayAt(1, now), now).name).toBe('Tomorrow');
  expect(dayNames(dayAt(2, now), now).name).toBe('Wednesday');
  expect(dayNames(dayAt(-1, now), now).name).toBe('Sunday');
});

test('what it is called on AniList is kept with what is new', () => {
  const found = {
    parts: [{ path: 'e1', title: 'Episode 1' }],
    done: false,
    about,
  };
  expect(compare(undefined, found, true, [], 5).about).toEqual(about);
  expect(
    compare(undefined, { ...found, parts: [] }, true, [], 5).about,
  ).toEqual(about);
});
