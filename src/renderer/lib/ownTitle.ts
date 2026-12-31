import { CloudError } from './cloud';
import createSignal from './signal';
import { prefs, publicPage } from './store';

/* Those with the title "Day One" can make one of their own. */

export const MAX_TITLE = 24;

/** Whether its window is open; `offer` is once, without being asked */
export const naming = createSignal<'offer' | 'edit' | null>(null);

export const canName = () => !!publicPage.get()?.dayOne;

/** Whether they should be told that they can */
export const isOffered = (
  page = publicPage.get(),
  { titleOffered } = prefs.get(),
) => !!page?.dayOne && !page.hidden && !page.ownTitle && !titleOffered;

/** Also on the other computers */
export const setOffered = () =>
  prefs.update((now) =>
    now.titleOffered ? now : { ...now, titleOffered: true },
  );

/** As the database puts it down */
export const tidyTitle = (title: string) => title.trim().replace(/\s+/g, ' ');

const LETTERS =
  'A-Za-z\\u00c0-\\u024f\\u0621-\\u064a\\u3041-\\u30fe\\u4e00-\\u9fff';
const ALLOWED = new RegExp(`^[${LETTERS}0-9\\u0660-\\u0669 .,!?'&+-]+$`);
const HAS_LETTER = new RegExp(`[${LETTERS}]`);

/** What is wrong with one, in words, or nothing; `setup.sql` has the same */
export function titleProblem(title: string) {
  const { length } = [...title];
  if (length < 2) return 'At least two letters.';
  if (length > MAX_TITLE) return `At most ${MAX_TITLE} letters.`;
  if (!ALLOWED.test(title)) {
    return "Only letters, numbers, spaces and . , ! ? ' & + -";
  }
  return HAS_LETTER.test(title) ? '' : 'It needs a letter.';
}

/** Why the database refused it */
export function refusalOf(error: unknown) {
  const text = error instanceof CloudError ? error.message : '';
  if (text.includes('title:taken')) {
    return 'That one says who someone is at Reimi. Choose another.';
  }
  if (text.includes('title:used')) {
    return 'Someone has that title already. Choose another.';
  }
  if (text.includes('title:')) return "That title can't be used.";
  if (error instanceof CloudError && error.status === 404) {
    return "Titles of your own aren't available yet.";
  }
  return "That didn't work. Try again in a minute.";
}
