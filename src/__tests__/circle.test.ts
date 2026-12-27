import {
  circle,
  fansByPart,
  fansByTitle,
  follow,
  lookAround,
  partKey,
  relationOf,
} from '../renderer/lib/circle';
import { CloudError } from '../renderer/lib/cloud';
import { cloudUser } from '../renderer/lib/store';

const mockAsk = jest.fn();
jest.mock('../renderer/lib/cloud', () => ({
  ...jest.requireActual('../renderer/lib/cloud'),
  hasCloud: true,
  askCloud: (path: string, body: unknown) =>
    mockAsk(path.split('/').pop(), body),
}));

const FACE = `data:image/webp;base64,${'A'.repeat(40)}`;
const episode = {
  title: 'Frieren',
  path: '/anizone/seasons/f1',
  note: 'Episode 5',
};
const person = (username: string, more = {}) => ({
  username,
  name: username,
  bio: '',
  follows: true,
  followed: false,
  ...more,
});
/** What the database has */
let rows: ReturnType<typeof person>[];
let refuses: CloudError | undefined;

beforeEach(() => {
  localStorage.clear();
  circle.set(null);
  refuses = undefined;
  rows = [];
  mockAsk.mockReset().mockImplementation(async (name, body) => {
    if (name === 'my_circle') return rows;
    if (name === 'faces') {
      return body.names.map((username: string) => ({
        username,
        picture: FACE,
      }));
    }
    if (refuses) throw refuses;
    rows = body.follows ? [...rows, person(body.wanted)] : [];
    return null;
  });
  cloudUser.set({ id: 'me', token: 't', refresh: 'r', until: 0 } as never);
});

const names = () => circle.get()?.people.map(({ username }) => username);

test('pictures of their own are asked for once', async () => {
  rows = [person('some_one', { face: 'mark1' }), person('no_face')];
  await lookAround();
  expect(circle.get()?.people.map(({ picture }) => picture)).toEqual([
    FACE,
    undefined,
  ]);
  await lookAround();
  const asked = mockAsk.mock.calls.filter(([name]) => name === 'faces');
  expect(asked).toEqual([['faces', { names: ['some_one'] }]]);
});

test('whatever others sent, the list can be read', async () => {
  rows = [
    person('odd_one', { favorites: { a: 1 }, last: [null], picture: 5 }),
    person('bad_link', {
      favorites: [{ title: 'x', path: '/settings' }, null, episode],
      picture: 'https://my.own/me.png',
    }),
    person('NOT ONE'),
    null as never,
  ];
  await lookAround();
  expect(names()).toEqual(['odd_one', 'bad_link']);
  const [, second] = circle.get()!.people;
  expect(second.picture).toBeUndefined();
  expect(second.titles).toMatchObject([{ title: 'Frieren', note: '' }]);
});

test('following shows at once, and goes back when it is refused', async () => {
  await lookAround();
  const found = { username: 'new_one', name: 'New', bio: '' };
  const done = follow(found, true);
  expect(names()).toEqual(['new_one']);
  await done;
  expect(names()).toEqual(['new_one']);

  await follow(found, false);
  expect(names()).toEqual([]);

  refuses = new CloudError(400, '54000 Too many');
  const refused = follow(found, true);
  expect(names()).toEqual(['new_one']);
  await refused;
  expect(names()).toEqual([]);
});

test('an answer from before a change is not taken', async () => {
  await lookAround();
  let answer: (value: unknown) => void = () => {};
  mockAsk.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  const looking = lookAround();
  const done = follow({ username: 'new_one', name: 'New', bio: '' }, true);
  answer([]);
  await looking;
  expect(names()).toEqual(['new_one']);
  await done;
  expect(names()).toEqual(['new_one']);
});

test('what they are to each other', () => {
  const known = (follows: boolean, followed: boolean) =>
    ({ ...person('a'), follows, followed, titles: [] }) as never;
  expect(relationOf(known(true, true))).toBe('Friend');
  expect(relationOf(known(true, false))).toBe('Following');
  expect(relationOf(known(false, true))).toBe('Follows you');
  expect(relationOf(undefined)).toBe('');
});

test('a title is known by its page and by its name, friends first', () => {
  const known = (username: string, more = {}) =>
    ({
      ...person(username),
      titles: [{ ...episode, coverURL: '' }],
      ...more,
    }) as never;
  const all = fansByTitle([
    known('follows_only'),
    known('a_friend', {
      followed: true,
      titles: [episode, { ...episode, note: '' }],
    }),
    known('stranger', { follows: false }),
  ]);
  const page = all.get('/anizone/seasons/f1')!;
  expect(page.map(({ username }) => username)).toEqual([
    'a_friend',
    'follows_only',
  ]);
  expect(page[0]).toMatchObject({ friend: true, note: 'Episode 5' });
  expect(all.get('anime|frieren')).toHaveLength(2);
  // Its manga is another thing.
  expect(all.get('manga|frieren')).toBeUndefined();
});

test('who is on which chapter or episode', () => {
  expect(partKey('Chapter 07')).toBe(partKey('Chapter 7: Home'));
  expect(partKey('Episode 7 (final)')).toBe('7');
  expect(partKey('Chapter 10.5')).toBe('10.5');
  expect(partKey('Chapter 7')).not.toBe(partKey('Special 7'));

  const fan = (username: string, note: string, path = episode.path) => ({
    username,
    name: username,
    friend: true,
    note,
    path,
  });
  const here = (path: string) =>
    [
      ...fansByPart(
        [
          fan('one', 'Episode 5'),
          fan('two', 'Episode 05', '/shahiid/seasons/f'),
          fan('only_a_heart', ''),
          // Of which season isn't known.
          fan('series', 'Episode 5', '/animerco/animes/f'),
        ],
        path,
      ),
    ].map(([key, fans]) => [key, fans.map(({ username }) => username)]);
  expect(here('/anizone/seasons/f1')).toEqual([['5', ['one', 'two']]]);
  expect(here('/animerco/animes/f')).toEqual([['5', ['one', 'two', 'series']]]);
});
