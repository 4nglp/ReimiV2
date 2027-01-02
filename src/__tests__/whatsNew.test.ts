import { version } from '../../package.json';
import { News, news, newsSince } from '../renderer/lib/whatsNew';

const all: News[] = ['0.10.0', '0.9.2', '0.9.1', '0.9.0', '0.8.0'].map(
  (one) => ({ version: one, items: [{ title: one, text: '' }] }),
);
const since = (before: string | null, now: string) =>
  newsSince(before, now, all).map((one) => one.version);

test('this release says what is new', () => {
  expect(news[0].version).toBe(version);
  expect(news[0].items.length).toBeGreaterThan(0);
});

test('only what came since the version before', () => {
  expect(since('0.9.1', '0.9.2')).toEqual(['0.9.2']);
  expect(since('0.9.1', '0.10.0')).toEqual(['0.10.0', '0.9.2']);
  expect(since('0.10.0', '0.10.0')).toEqual([]);
});

test('this version alone when the one before is unknown', () => {
  expect(since(null, '0.9.1')).toEqual(['0.9.1']);
});

test('not of more than three, nor of what is still to come', () => {
  expect(since('0.1.0', '0.10.0')).toHaveLength(3);
  expect(since('0.9.0', '0.9.1')).toEqual(['0.9.1']);
});
