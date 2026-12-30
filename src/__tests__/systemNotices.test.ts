import {
  alertOf,
  alerts,
  dropNotices,
  notify,
  passOn,
  seeNotices,
} from '../renderer/lib/notices';
import { notices } from '../renderer/lib/store';
import { isQuiet, saidOf } from '../renderer/lib/systemNotices';

const news = (more: object = {}) => ({
  id: 'message:odlan',
  kind: 'message' as const,
  title: 'Odlan',
  note: 'Message',
  text: 'hey',
  path: '/chat/odlan',
  ...more,
});
const settled = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

beforeEach(() => {
  passOn.show = undefined;
  passOn.drop = undefined;
  notices.set([]);
  alerts.set([]);
});

test('what Windows shows does not slide in as well', async () => {
  const show = jest.fn().mockResolvedValue(true);
  passOn.show = show;
  notify(news());
  await settled();
  expect(show).toHaveBeenCalledTimes(1);
  expect(alerts.get()).toHaveLength(0);
  // The bell has it all the same.
  expect(notices.get()).toHaveLength(1);
});

test('it slides in when Windows does not show it', async () => {
  passOn.show = () => Promise.resolve(false);
  alertOf(news());
  await settled();
  expect(alerts.get()).toHaveLength(1);
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  passOn.show = () => Promise.reject(new Error('no'));
  alertOf(news({ id: 'other' }));
  await settled();
  expect(alerts.get()).toHaveLength(2);
  error.mockRestore();
});

test('one that was seen or dropped goes there too', () => {
  const drop = jest.fn();
  passOn.drop = drop;
  notify(news());
  notify(news({ id: 'b' }));
  seeNotices(({ id }) => id === 'b');
  expect(drop).toHaveBeenLastCalledWith(['b']);
  seeNotices(({ id }) => id === 'b');
  expect(drop).toHaveBeenCalledTimes(1);
  dropNotices(({ kind }) => kind === 'message');
  expect(drop).toHaveBeenLastCalledWith(['b', 'message:odlan']);
});

test('what it says', () => {
  const said = (more: object) => saidOf({ ...news(more), at: 0, seen: false });
  expect(said({})).toEqual({ title: 'Odlan', text: 'hey' });
  expect(said({ note: '3 messages' }).title).toBe('Odlan, 3 messages');
  expect(said({ kind: 'mention', note: 'Replied to you' }).title).toBe(
    'Odlan replied to you',
  );
  expect(isQuiet({ ...news(), at: 0, seen: false })).toBe(false);
  expect(isQuiet({ ...news(), kind: 'online', at: 0, seen: false })).toBe(true);
});
