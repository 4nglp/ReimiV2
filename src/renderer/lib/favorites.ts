import { Favorite, SeriesItem, favorites } from './store';

/**
 * Titles with a heart. They needn't be in the library. `tracking` notices what
 * changes here and tells AniList.
 */

export const isFavorite = (list: Favorite[], paths: string[]) =>
  list.some(({ path }) => paths.includes(path));

/** `paths` are all the pages that show this title. Returns an undo. */
export function setFavorite(
  item: SeriesItem & { anilistURL?: string },
  on: boolean,
  paths = [item.path],
) {
  const before = favorites.get();
  if (isFavorite(before, paths) === on) return () => {};
  const { title, posterURL, path, anilistURL } = item;
  favorites.set(
    on
      ? [...before, { title, posterURL, path, anilistURL }]
      : before.filter((entry) => !paths.includes(entry.path)),
  );
  return () =>
    favorites.update((list) => {
      if (on) return list.filter((entry) => entry.path !== path);
      // Back in its place
      const kept = new Set(list.map((entry) => entry.path));
      const old = new Set(before.map((entry) => entry.path));
      return [
        ...before.filter(
          (entry) => kept.has(entry.path) || paths.includes(entry.path),
        ),
        ...list.filter((entry) => !old.has(entry.path)),
      ];
    });
}

/** Its page may have another cover or name by now, or know more. */
export function syncFavorite(
  item: SeriesItem & { anilistURL?: string },
  paths: string[],
) {
  const now = favorites.get().find(({ path }) => paths.includes(path));
  if (!now) return;
  const next = {
    ...now,
    title: item.title,
    posterURL: item.posterURL || now.posterURL,
    anilistURL: item.anilistURL ?? now.anilistURL,
  };
  if (
    next.title === now.title &&
    next.posterURL === now.posterURL &&
    next.anilistURL === now.anilistURL
  ) {
    return;
  }
  favorites.update((list) =>
    list.map((entry) => (entry.path === now.path ? next : entry)),
  );
}
