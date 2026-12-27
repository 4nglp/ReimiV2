import { doingOf, readAround } from '../renderer/lib/presence';

const watching = {
  kind: 'watching' as const,
  title: 'Frieren',
  label: 'Episode 5',
  path: '/anizone/seasons/f1',
};

test('what is watched or read is said without how far it is', () => {
  const noteOf = (label: string) => doingOf({ ...watching, label })?.note;
  expect(noteOf('Episode 5')).toBe('Episode 5');
  expect(noteOf('Episode 5 (paused)')).toBe('Episode 5');
  expect(noteOf('Chapter 12 (4 / 20)')).toBe('Chapter 12');
  expect(noteOf('Chapter 3 (45%)')).toBe('Chapter 3');
  expect(noteOf('Episode 5 (OVA)')).toBe('Episode 5 (OVA)');
});

test('anything else is only being online', () => {
  expect(doingOf(null)).toBeNull();
  expect(doingOf({ ...watching, kind: 'browsing' })).toBeNull();
  expect(doingOf({ ...watching, path: undefined })).toBeNull();
  expect(doingOf({ ...watching, title: '' })).toBeNull();
});

test('what others sent can be anything', () => {
  const { label, ...rest } = watching;
  const all = readAround([
    { username: 'a_one', doing: { ...rest, note: label } },
    { username: 'b_one', doing: null },
    { username: 'c_one', doing: { ...rest, path: 'https://my.own/' } },
    { username: 'd_one', doing: { ...rest, kind: 'hacking' } },
    { username: 'e_one', doing: { ...rest, note: { a: 1 } } },
    { doing: null },
    null,
  ]);
  expect(all.get('a_one')).toEqual({ ...rest, note: 'Episode 5' });
  ['b_one', 'c_one', 'd_one'].forEach((name) =>
    expect(all.get(name)).toBeNull(),
  );
  expect(all.get('e_one')?.note).toBe('');
  expect(all.size).toBe(5);
  expect(readAround('no').size).toBe(0);
});
