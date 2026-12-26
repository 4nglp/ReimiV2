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

test('the profile shows its picture, and the name chosen or AniList has', () => {
  const picture = 'https://lh3.googleusercontent.com/a/b=s384-c';
  const activity = toActivity(profilePresence({ name: 'Me' }, picture), 0);
  expect(activity).toMatchObject({
    details: 'Me',
    state: 'On the profile',
    assets: { large_image: picture },
  });
  expect(profilePresence({}, picture, 'ani').title).toBe('ani');
  expect(profilePresence({}, picture).title).toBe('On the profile');
});

test('a picture from the computer is not sent', () => {
  const picture = 'data:image/webp;base64,AAAA';
  const activity = toActivity(profilePresence({ name: 'Me' }, picture), 0);
  expect(activity.assets.large_image).toBe('logo');
  expect(JSON.stringify(activity)).not.toContain('AAAA');
});
