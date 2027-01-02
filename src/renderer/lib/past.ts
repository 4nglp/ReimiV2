import { seasonPage } from './posters';
import {
  Progress,
  Watching,
  favorites,
  isRead,
  isRemoved,
  library,
  progress,
  watching,
} from './store';
import { safeDecode } from './text';
import { isFinished } from './watching';
import { pageOf } from '../sources/anime';

/*
 * What was taken out of the history counts nowhere any more: not in the
 * statistics, on the profile, in what two have both or in the year. Its marks
 * stay on its page, and watching, reading or marking any of it brings it back.
 */

const keptPages = () =>
  new Set(
    [...library.get(), ...favorites.get()].map(({ path }) => safeDecode(path)),
  );

/**
 * Before 0.9.1 nothing said why a title was hidden. One that was left in the
 * middle and is kept nowhere was taken out; finished ones left the lists by
 * themselves, and those dropped on AniList are in the library.
 */
const wasRemoved = (
  item: { hidden?: boolean; removed?: number },
  isOver: boolean,
  pages: string[],
  kept: Set<string>,
) =>
  !!item.hidden &&
  item.removed === undefined &&
  !isOver &&
  !pages.some((page) => kept.has(safeDecode(page)));

/** The keys of all that was taken out of the history */
export function removedKeys() {
  const kept = keptPages();
  const gone = new Set<string>();
  Object.entries<Progress>(progress.get()).forEach(([key, item]) => {
    const isOver = isRead(item) && !item.next;
    const page = `/${key.replace('/', '/manga/')}`;
    if (isRemoved(item) || wasRemoved(item, isOver, [page], kept)) {
      gone.add(key);
    }
  });
  Object.entries<Watching>(watching.get()).forEach(([key, item]) => {
    const isOver = isFinished(item.time, item.duration) && !item.next;
    const pages = [
      pageOf(key),
      // In the library by its season
      ...(key.startsWith('animes/') ? [seasonPage(item.path)] : []),
    ];
    if (isRemoved(item) || wasRemoved(item, isOver, pages, kept)) gone.add(key);
  });
  return gone;
}

export function useRemoved() {
  progress.use();
  watching.use();
  library.use();
  favorites.use();
  return removedKeys();
}

/** Takes a title out of the history. Returns an undo. */
export function removeFromHistory(key: string) {
  const take = <T extends { updatedAt: number }>(store: {
    get: () => Record<string, T>;
    update: (change: (all: Record<string, T>) => Record<string, T>) => void;
  }) => {
    const before = store.get()[key];
    if (!before) return () => {};
    const after = {
      ...before,
      // Older versions only know this.
      hidden: true,
      removed: Math.max(Date.now(), before.updatedAt),
    };
    store.update((all) => ({ ...all, [key]: after }));
    return () =>
      // Not when it was opened again since
      store.update((all) =>
        all[key]?.updatedAt === before.updatedAt
          ? { ...all, [key]: before }
          : all,
      );
  };
  const undos = [take<Progress>(progress), take<Watching>(watching)];
  return () => undos.forEach((undo) => undo());
}
