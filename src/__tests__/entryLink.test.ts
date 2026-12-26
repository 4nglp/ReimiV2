import { toActivity } from '../renderer/lib/discord';
import { entryAt, entryOf, linkTo } from '../renderer/lib/entryLink';

const WEB = 'https://4nglp.github.io/ReimiV2/open.html#';

test('a link leads back to the page it was made from', () => {
  [
    '/atsumaru/manga/2VgNt',
    '/kolnovel/manga/لورد-الغوامض',
    '/anizone/seasons/mdkytdqp',
    '/shahiid/movies/one',
    '/animerco/animes/one-piece',
  ].forEach((path) => {
    const link = linkTo(path)!;
    expect(link.startsWith(WEB)).toBe(true);
    const opened = entryOf(link.replace(WEB, 'reimi://open'));
    expect(decodeURIComponent(opened!)).toBe(path);
    // Already encoded ones aren't encoded twice.
    expect(entryAt(opened!)).toBe(opened);
  });
});

test('only pages of titles can be opened', () => {
  [
    'reimi://open/settings',
    'reimi://open/atsumaru',
    'reimi://open/atsumaru/read/2VgNt',
    'reimi://open/atsumaru/read/2VgNt/1',
    'reimi://open/constructor/manga/a',
    'reimi://open/atsumaru/manga/..',
    'reimi://open/atsumaru/manga/%2e%2e%2fadmin',
    'reimi://open/atsumaru/manga/a%3Fb=c',
    'reimi://open/atsumaru/manga/a?b=c',
    'reimi://open//evil.com/manga/a',
    'reimi://other/atsumaru/manga/a',
    'https://evil.com/atsumaru/manga/a',
    undefined,
  ].forEach((link) => expect(entryOf(link)).toBeUndefined());
});

test('Discord gets a button only where there is a title', () => {
  const at = (path?: string) =>
    toActivity({ kind: 'browsing', title: 'Title', path }, 0).buttons;
  expect(at('/atsumaru/manga/2VgNt')).toEqual([
    { label: 'Open in Reimi', url: `${WEB}/atsumaru/manga/2VgNt` },
  ]);
  expect(at()).toBeUndefined();
  // More than it takes
  expect(at(`/kolnovel/manga/${'ل'.repeat(100)}`)).toBeUndefined();
});
