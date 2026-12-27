import { screenAt, toActivity } from '../renderer/lib/discord';
import {
  chatPresence,
  personPresence,
  profilePresence,
} from '../renderer/lib/me';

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

test('a public profile says its username and followers', () => {
  const page = { username: 'me_', followers: 1, pictureURL: 'https://a/face' };
  const own = profilePresence({ name: 'Me' }, 'data:image/avif;base64,AA', '', {
    ...page,
  });
  expect(toActivity(own, 0)).toMatchObject({
    details: 'Me',
    state: '@me_, 1 follower',
    assets: { large_image: 'https://a/face' },
  });
  // A picture with an address of its own keeps it.
  const linked = profilePresence({ name: 'Me' }, 'https://b/c.png', '', page);
  expect(linked.coverURL).toBe('https://b/c.png');
});

test("someone else's profile says whose it is", () => {
  const one = { username: 'odlan', name: 'Odlan' };
  const picture = 'https://s4.anilist.co/file/anilistcdn/user/avatar/b1.png';
  expect(toActivity(personPresence({ ...one, picture }), 0)).toMatchObject({
    details: "Checking Odlan's profile",
    state: '@odlan',
    assets: { large_image: picture },
  });
  expect(personPresence({ ...one, followers: 3 }).label).toBe(
    '@odlan, 3 followers',
  );
  // One that was sent itself has another address, if the database knows it.
  const own = personPresence({ ...one, picture: 'data:image/webp;base64,AA' });
  expect(toActivity(own, 0).assets.large_image).toBe('logo');
  expect(
    personPresence({ ...one, picture: 'data:,', pictureURL: 'https://a/f' })
      .coverURL,
  ).toBe('https://a/f');
});

test('the chat says whether it is with everyone or a friend', () => {
  expect(screenAt('/chat', '', [])).toMatchObject({
    title: 'In the global chat',
    label: 'Talking with everyone',
  });
  // Until it is known that they are friends, and for the reports
  expect(screenAt('/chat/odlan', '', [])?.title).toBe('In the chat');
  expect(screenAt('/chat/-/reports', '', [])?.title).toBe('In the chat');
  const friend = { username: 'odlan', name: 'Odlan', picture: 'data:,' };
  expect(
    toActivity(chatPresence({ ...friend, pictureURL: 'https://a/f' }), 0),
  ).toMatchObject({
    details: 'Talking to Odlan',
    state: '@odlan',
    assets: { large_image: 'https://a/f' },
  });
});
