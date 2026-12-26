import { toActivity } from '../renderer/lib/discord';
import { profilePresence } from '../renderer/lib/me';

jest.mock('../renderer/lib/changes', () => ({ version: '1.2.3' }));

test('the logo says which version it is, alone or in the corner', () => {
  const assets = (coverURL?: string) =>
    toActivity({ kind: 'browsing', title: 'Title', coverURL }, 0).assets;
  expect(assets()).toEqual({ large_image: 'logo', large_text: 'Reimi 1.2.3' });
  expect(assets('https://a/b.jpg')).toMatchObject({
    large_text: 'Title',
    small_image: 'logo',
    small_text: 'Reimi 1.2.3',
  });
});

test('the profile shows what was chosen, then what AniList has', () => {
  const aniList = { name: 'ani', avatar: 'https://ani/me.png' };
  const mine = { name: 'Me', picture: 'https://mine/me.png' };
  expect(profilePresence(mine, aniList)).toMatchObject({
    title: 'Me',
    label: 'On the profile',
    coverURL: 'https://mine/me.png',
  });
  expect(profilePresence({}, aniList)).toMatchObject({
    title: 'ani',
    coverURL: 'https://ani/me.png',
  });
  expect(profilePresence({}, null).title).toBe('On the profile');
});

test('a picture from the computer is never sent, and nothing stands in', () => {
  const presence = profilePresence(
    { name: 'Me', picture: 'data:image/webp;base64,AAAA' },
    { name: 'ani', avatar: 'https://ani/me.png' },
  );
  const activity = toActivity(presence, 0);
  expect(activity.assets.large_image).toBe('logo');
  expect(JSON.stringify(activity)).not.toContain('AAAA');
});
