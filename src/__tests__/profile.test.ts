import { activityText, plainBio, searchTermOf } from '../renderer/lib/profile';

test('a bio keeps only its words', () => {
  expect(
    plainBio(
      '# Hi\n__I__ like [manga](https://a.b)\n\nimg320(http://img320(http://i.imgur.com/a.gif))\n~!secret!~\n![x](https://c.d/e.png)',
    ),
  ).toBe('Hi\nI like manga');
  expect(plainBio(null)).toBe('');
});

test('activity reads as a sentence', () => {
  expect(activityText('watched episode', '5')).toBe('Watched episode 5');
  expect(activityText('read chapter', '3 - 5')).toBe('Read chapters 3 to 5');
  expect(activityText('plans to watch', null)).toBe('Plans to watch');
});

test('titles are searched by what a site is sure to have', () => {
  expect(searchTermOf('Re:Zero kara Hajimeru Isekai Seikatsu 4th Season')).toBe(
    'Re:Zero kara Hajimeru Isekai',
  );
  expect(searchTermOf('Grand Blue Season 2')).toBe('Grand Blue');
  expect(searchTermOf('Jujutsu Kaisen: Shimetsu Kaiyuu')).toBe(
    'Jujutsu Kaisen',
  );
  expect(searchTermOf('Date A Live II')).toBe('Date A Live');
  expect(searchTermOf('Mob Psycho 100')).toBe('Mob Psycho 100');
  expect(searchTermOf('ONE PIECE')).toBe('ONE PIECE');
});
