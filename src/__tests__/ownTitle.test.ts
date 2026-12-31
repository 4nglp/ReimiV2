import {
  isOffered,
  refusalOf,
  tidyTitle,
  titleProblem,
} from '../renderer/lib/ownTitle';
import { CloudError } from '../renderer/lib/cloud';
import { readPerson, titlesOf } from '../renderer/lib/people';
import { PublicPage, defaultPrefs } from '../renderer/lib/store';

const page = (more: Partial<PublicPage> = {}): PublicPage => ({
  user: '1',
  username: 'someone',
  listed: true,
  hidden: false,
  shows: [],
  dayOne: true,
  ownTitle: null,
  ...more,
});

test('it is offered once, to those from day one', () => {
  expect(isOffered(page(), defaultPrefs)).toBe(true);
  expect(isOffered(page({ dayOne: false }), defaultPrefs)).toBe(false);
  // A database that wasn't told of it yet
  expect(isOffered(page({ dayOne: undefined }), defaultPrefs)).toBe(false);
  expect(isOffered(page({ ownTitle: 'Mine' }), defaultPrefs)).toBe(false);
  expect(isOffered(page({ hidden: true }), defaultPrefs)).toBe(false);
  expect(isOffered(page(), { ...defaultPrefs, titleOffered: true })).toBe(
    false,
  );
  expect(isOffered(null, defaultPrefs)).toBe(false);
});

test('what a title can be', () => {
  expect(tidyTitle('  Lost   in\tShibuya ')).toBe('Lost in Shibuya');
  ['Lost in Shibuya', 'سيد الأنمي', '読書家', "Rock 'n' Roll!"].forEach((one) =>
    expect(titleProblem(one)).toBe(''),
  );
  ['a', 'x'.repeat(25), '<b>', '123', 'Сreator', '🙂🙂'].forEach((one) =>
    expect(titleProblem(one)).not.toBe(''),
  );
});

test('why it was refused', () => {
  expect(refusalOf(new CloudError(400, 'title:taken'))).toMatch(/another/);
  expect(refusalOf(new CloudError(400, 'title:used'))).toMatch(/already/);
  expect(refusalOf(new CloudError(404, ''))).toMatch(/available yet/);
  expect(refusalOf(new Error('x'))).toMatch(/minute/);
});

test('someone with all titles still has their own', () => {
  const titles = ['1st member', 'Day One', 'a', 'b', 'c', 'd', 'e', 'f', 'Me'];
  expect(titlesOf([...titles, 'more'])).toEqual(titles);
  const person = readPerson({ username: 'someone', titles, ownTitle: 'Me' })!;
  expect(person.ownTitle).toBe('Me');
  expect(readPerson({ username: 'someone' })!.ownTitle).toBeUndefined();
});
