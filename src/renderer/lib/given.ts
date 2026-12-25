import { normalize } from './anilist';
import type { Kind } from './continue';
import { useLoad } from './load';
import { asUser, getFavorites } from './profile';
import {
  Favorite,
  Waiting,
  account,
  favorites,
  given,
  prefs,
  waiting,
} from './store';
import { isNovel } from '../sources/manga';
import { Title } from '../types';

/**
 * The favorites given on AniList. It doesn't say where a title is here, so they
 * are kept apart from those with a page until one is opened: that one gets its
 * heart here too (`adopt`).
 */

/** What a favorite waits under in the queue */
export const HEART = 'favorite:';

export const kindOfTitle = ({ type, note }: Title): Kind => {
  if (type === 'ANIME') return 'anime';
  return note.startsWith('Novel') ? 'novels' : 'manga';
};

/** Novels here often lead to their manga there, which is another title. */
const isAt = (
  title: Title,
  path: string,
  { anilistURL, title: name }: { anilistURL?: string; title: string },
) => {
  if (isNovel(path) !== (kindOfTitle(title) === 'novels')) return false;
  if (anilistURL) {
    return anilistURL.endsWith(`/${title.type.toLowerCase()}/${title.id}`);
  }
  return (
    path.includes('/manga/') === (title.type === 'MANGA') &&
    [title.romaji, title.name].map(normalize).includes(normalize(name))
  );
};

export const givenThere = (item: Favorite) =>
  given.get().some((title) => isAt(title, item.path, item));

/** Those without a page here, except the ones about to be taken away there */
export function withoutPage(
  there: Title[],
  here: Favorite[],
  queue: Record<string, Waiting>,
) {
  const taken = Object.entries(queue).flatMap(([key, { favorite }]) =>
    favorite ? [{ ...favorite, path: key.slice(HEART.length) }] : [],
  );
  return there.filter(
    (title) =>
      ![...here, ...taken].some((item) => isAt(title, item.path, item)),
  );
}

/** Gives a title its heart here when it has one there */
export function adopt(item: Favorite) {
  const { title, posterURL, path, anilistURL } = item;
  // Without telling AniList, a heart taken away here would only come back.
  if (!anilistURL || !account.get() || !prefs.get().track) return;
  const left = withoutPage(given.get(), favorites.get(), waiting.get());
  if (!left.some((there) => isAt(there, path, item))) return;
  favorites.update((list) => [...list, { title, posterURL, path, anilistURL }]);
}

/** Asks for them, and shows those from the last time meanwhile */
export function useGiven() {
  const user = account.use();
  const active = !!user && !user.expired;
  const { data, error, retry } = useLoad(
    active ? `given:${user.id}` : null,
    () =>
      asUser(async () => {
        const list = await getFavorites(user!.id, user!.token, given.get());
        // Someone else may have logged in by now.
        if (account.get()?.id === user!.id) given.set(list);
        return true;
      }),
  );
  const titles = withoutPage(given.use(), favorites.use(), waiting.use());
  return { titles, loading: active && !data && !error, error, retry };
}
