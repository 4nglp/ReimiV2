import {
  Room,
  dayName,
  daysOf,
  joined,
  lengthOf,
  namedIn,
  newsOf,
  saidIn,
  paceOf,
  problemWith,
  readAnswer,
  readChats,
  suggestNames,
  typedName,
} from '../renderer/lib/chat';
import { CloudError } from '../renderer/lib/cloud';
import { newsIn } from '../renderer/lib/presence';

const NOON = new Date(2026, 11, 27, 12).getTime();
const said = (id: number, username: string, minutes = 0) => ({
  id,
  username,
  words: `m${id}`,
  at: NOON + minutes * 60_000,
});
const answer = (more: object = {}) => {
  const all = readAnswer({ rev: 5, people: [], messages: [], ...more })!;
  return { ...all, other: undefined };
};

test('an answer can have anything in it', () => {
  expect(readAnswer(null)).toBeNull();
  const all = readAnswer({
    messages: [
      said(3, 'odlan'),
      { id: 4, gone: true },
      { id: 'x', username: 'odlan', words: 'no number', at: 1 },
      { id: 5, username: 'odlan', words: { html: 1 }, at: 1 },
      null,
    ],
    people: [
      {
        username: 'odlan',
        name: '',
        picture: 'https://my.own/track.gif',
        mod: 'yes',
        title: 'x'.repeat(60),
      },
      { name: 'nobody' },
    ],
    refusal: 'whatever',
    rev: '9',
  })!;
  expect(all.messages.map(({ id }) => id)).toEqual([3]);
  expect(all.gone).toEqual([4]);
  expect(all.people).toHaveLength(1);
  expect(all.people[0]).toMatchObject({ name: 'odlan', mod: false });
  expect(all.people[0].picture).toBeUndefined();
  expect(all.people[0].title).toHaveLength(24);
  expect(all).toMatchObject({ rev: 0, mod: false, refusal: undefined });
});

test('what is new, older and deleted is put together', () => {
  let room: Room = joined(
    undefined,
    answer({ messages: [said(3, 'a'), said(4, 'b')], more: true, rev: 10 }),
  );
  expect(room).toMatchObject({ rev: 10, more: true });
  room = joined(room, answer({ messages: [said(5, 'a')], rev: 12 }));
  expect(room.messages.map(({ id }) => id)).toEqual([3, 4, 5]);
  // It isn't said with what is new, so it stays.
  expect(room.more).toBe(true);
  room = joined(
    room,
    answer({ messages: [said(1, 'a'), said(3, 'a')], more: false, rev: 0 }),
  );
  expect(room.messages.map(({ id }) => id)).toEqual([1, 3, 4, 5]);
  expect(room).toMatchObject({ rev: 12, more: false });
  room = joined(room, answer({ messages: [{ id: 4, gone: true }], rev: 13 }));
  expect(room.messages.map(({ id }) => id)).toEqual([1, 3, 5]);
  // One that is back after it was looked at has its old place.
  room = joined(room, answer({ messages: [said(4, 'b')], rev: 14 }));
  expect(room.messages.map(({ id }) => id)).toEqual([1, 3, 4, 5]);
});

test('messages are grouped by day, person and pause', () => {
  const days = daysOf([
    said(1, 'a', -24 * 60),
    said(2, 'a', 0),
    said(3, 'a', 4),
    said(4, 'b', 5),
    said(5, 'a', 6),
    said(6, 'a', 12),
  ]);
  expect(
    days.map(({ groups }) =>
      groups.map(({ messages }) => messages.map(({ id }) => id)),
    ),
  ).toEqual([[[1]], [[2, 3], [4], [5], [6]]]);
});

test('days have names', () => {
  const day = (days: number) =>
    dayName(new Date(NOON - days * 86_400_000).toDateString(), NOON);
  expect(day(0)).toBe('Today');
  expect(day(1)).toBe('Yesterday');
  expect(day(2)).toBe('Friday, December 25');
});

test('it asks less often when it is quiet', () => {
  expect(paceOf(0, false)).toBe(2000);
  expect(paceOf(2 * 60_000, false)).toBe(5000);
  expect(paceOf(20 * 60_000, false)).toBe(12_000);
  expect(paceOf(0, true)).toBe(30_000);
});

test('letters are counted as the database does', () => {
  expect(lengthOf('  hé🙂 ')).toBe(3);
});

test('only what is new is said, and not what one wrote oneself', () => {
  const { chats } = readChats({
    chats: [
      { username: 'new', last: 9, unread: 2, mine: false },
      { username: 'told', last: 5, unread: 1, mine: false },
      { username: 'read', last: 9, unread: 0, mine: false },
      { username: 'mine', last: 9, unread: 1, mine: true },
      { last: 9, unread: 1 },
    ],
  });
  expect(chats).toHaveLength(4);
  const told = new Map([['told', 5]]);
  expect(newsOf(told, chats).map(({ username }) => username)).toEqual(['new']);
});

test('refusals are explained', () => {
  const wrong = (message: string) => problemWith(new CloudError(400, message));
  expect(wrong('{"code":"54000","message":"chat:fast"}')).toMatch(/Slow down/);
  expect(wrong('{"message":"chat:same"}')).toMatch(/just said/);
  expect(wrong('else')).toMatch(/couldn't be sent/);
  expect(problemWith(new Error('chat:fast'))).toMatch(/couldn't be sent/);
});

test('the mark comes with who is online', () => {
  expect(newsIn([{ news: 'a', chat: 'b' }], 'chat')).toBe('b');
  expect(newsIn([{ news: 'a' }], 'chat')).toBe('');
});

test('a notification says what was written, and how much', () => {
  expect(saidIn({ words: 'hi there', unread: 1 })).toEqual({
    note: 'Message',
    text: 'hi there',
  });
  expect(saidIn({ words: 'and?', unread: 3 }).note).toBe('3 messages');
  // Only its beginning came.
  expect(saidIn({ words: `${'a'.repeat(119)} `, unread: 1 }).text).toBe(
    `${'a'.repeat(119)}...`,
  );
});

test('an answer to a message that is gone says nothing of it', () => {
  const reply = { id: 3, username: 'a', name: 'Ann', words: 'secret' };
  let room = joined(
    undefined,
    answer({ messages: [said(3, 'a'), { ...said(4, 'b'), reply }], rev: 2 }),
  );
  expect(room.messages[1].reply).toEqual(reply);
  room = joined(room, answer({ messages: [{ id: 3, gone: true }], rev: 3 }));
  expect(room.messages).toHaveLength(1);
  expect(room.messages[0].reply).toEqual({ id: 3 });
  // From others, so it can have anything in it
  const odd = readAnswer({
    messages: [{ ...said(5, 'a'), reply: 'x', mentions: [1, 'b'], forMe: 1 }],
  })!.messages[0];
  expect(odd.reply).toBeUndefined();
  expect(odd.forMe).toBe(false);
});

test('only those who are really named are lit', () => {
  const words = 'hey @Odlan, ask@zine.com or (@nobody_1) and @odlan!';
  expect(
    namedIn({ ...said(1, 'a'), words, mentions: ['odlan', 'zine'] }),
  ).toEqual([
    { text: 'hey ' },
    { text: '@Odlan', username: 'odlan' },
    { text: ', ask@zine.com or (@nobody_1) and ' },
    { text: '@odlan', username: 'odlan' },
    { text: '!' },
  ]);
  expect(namedIn(said(1, 'a'))).toEqual([{ text: 'm1' }]);
});

test('a name is suggested while it is typed after an @', () => {
  expect(typedName('hi @od', 6)).toEqual({ query: 'od', from: 4 });
  expect(typedName('@', 1)).toEqual({ query: '', from: 1 });
  expect(typedName('hi @od there', 12)).toBeNull();
  expect(typedName('me@od', 5)).toBeNull();
  const people = [
    { username: 'mika', name: 'Odd One' },
    { username: 'odlan', name: 'Odlan' },
    { username: 'odlan', name: 'Odlan' },
    { username: 'me', name: 'Od Me' },
  ];
  const names = (query: string) =>
    suggestNames(query, people, 'me').map(({ username }) => username);
  expect(names('OD')).toEqual(['odlan', 'mika']);
  expect(names('one')).toEqual(['mika']);
  expect(names('x')).toEqual([]);
});

test('who meant one is listed apart from the chats', () => {
  const mention = { username: 'zine', name: 'Zine', last: 9, words: 'hey @me' };
  const all = readChats({ seen: 4, mentions: [mention, { last: 1 }] });
  expect(all.seen).toBe(4);
  expect(all.mentions).toMatchObject([{ ...mention, answered: false }]);
  // A database that doesn't know of them yet
  expect(readChats({}).mentions).toEqual([]);
});
