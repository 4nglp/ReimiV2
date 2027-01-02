import { version } from './changes';
import { newsSeen } from './store';
import { welcome } from './welcome';

/*
 * What a window says once after each update. Every release needs its place
 * here, the newest first: only what someone would notice, in their words. All
 * the rest is in the changelog.
 */

export type News = {
  version: string;
  items: { title: string; text: string }[];
};

export const news: News[] = [
  {
    version: '0.9.1',
    items: [
      {
        title: 'Over 20,000 novels in English',
        text: 'Novel Phoenix is the new top pick under Novels. English text now reads from the left.',
      },
      {
        title: 'On to the next season',
        text: 'When you have watched all of an anime, its page offers the next season first, and the manga beside it.',
      },
      {
        title: 'Removed from history means removed',
        text: 'It is gone from your statistics, your profile and what you have in common with friends. Right click any title you started to remove it.',
      },
      {
        title: 'What’s new',
        text: 'This window opens once after each update.',
      },
    ],
  },
];

/** Who updates over several versions hears of them all, but of no more. */
const MOST = 3;

const isLater = (a: string, b: string) =>
  a.localeCompare(b, 'en', { numeric: true }) > 0;

/** What came after the version that was here before, up to this one */
export const newsSince = (
  before: string | null,
  now: string,
  all: News[] = news,
) =>
  all
    .filter((one) => !isLater(one.version, now))
    .filter((one) =>
      // Before 0.9.1 that wasn't kept.
      before ? isLater(one.version, before) : one.version === now,
    )
    .slice(0, MOST);

/** What there is to say; nothing to those who are here for the first time */
export function unseenNews() {
  const before = newsSeen.get();
  if (!version || before === version) return [];
  const unseen = before || !welcome.get() ? newsSince(before, version) : [];
  if (!unseen.length) newsSeen.set(version);
  return unseen;
}

export const sawNews = () => newsSeen.set(version);
