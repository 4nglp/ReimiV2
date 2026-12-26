import { byDay } from '../renderer/lib/changes';

test('changes of one day are together, newest first', () => {
  expect(
    byDay([
      { day: '2026-12-26', text: 'Accounts: a login' },
      { day: '2026-12-25', text: 'watched at 80%' },
      { day: '2026-12-25', text: 'Downloads' },
    ]),
  ).toEqual([
    { day: 'December 26, 2026', texts: ['Accounts: a login'] },
    { day: 'December 25, 2026', texts: ['Watched at 80%', 'Downloads'] },
  ]);
});
