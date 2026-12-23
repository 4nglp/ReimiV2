import { useSyncExternalStore } from 'react';
import type { AniListMedia } from './anilist';

/** A localStorage key that components can subscribe to. */
function createStore<T>(key: string, parse: (value: unknown) => T) {
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let value: T;

  // Re-reads when the stored string changed, because the anime screens write
  // to the same keys directly.
  const get = () => {
    const current = localStorage.getItem(key);
    if (current !== raw) {
      raw = current;
      try {
        value = parse(JSON.parse(current ?? 'null'));
      } catch {
        value = parse(null);
      }
    }
    return value;
  };

  const set = (next: T) => {
    localStorage.setItem(key, JSON.stringify(next));
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    get,
    set,
    update: (change: (current: T) => T) => set(change(get())),
    use: () => useSyncExternalStore(subscribe, get),
  };
}

export type SeriesItem = {
  title: string;
  posterURL: string;
  /** Full in-app route, e.g. /3asq/manga/one-piece */
  path: string;
  categories?: string[];
};

export const library = createStore<SeriesItem[]>('all series', (value) =>
  Array.isArray(value) ? value : [],
);

export const categories = createStore<string[]>('categories', (value) =>
  Array.isArray(value) ? value.filter(Boolean) : [],
);

export function deleteCategory(name: string) {
  categories.update((list) => list.filter((item) => item !== name));
  library.update((list) =>
    list.map((item) =>
      item.categories?.includes(name)
        ? { ...item, categories: item.categories.filter((c) => c !== name) }
        : item,
    ),
  );
}

export type Progress = {
  title: string;
  posterURL: string;
  chapterPath: string;
  chapterTitle: string;
  page: number;
  total: number;
  updatedAt: number;
  /** Paths of finished chapters */
  read: string[];
  /** Taken off the Continue reading lists, until it is read again */
  hidden?: boolean;
};

/** Keyed by `<source>/<manga>` */
export const progress = createStore<Record<string, Progress>>(
  'reading progress',
  (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Progress>)
      : {},
);

export type Prefs = {
  mode: 'paged' | 'strip';
  fit: 'screen' | 'width';
  /** Which arrow key and which side of the page moves forward */
  forward: 'right' | 'left';
  fullscreen: boolean;
  /** How chapter lists are sorted */
  chapterOrder: 'newest' | 'oldest';
};

const defaultPrefs: Prefs = {
  mode: 'paged',
  fit: 'screen',
  forward: 'right',
  fullscreen: true,
  chapterOrder: 'newest',
};

export const prefs = createStore<Prefs>('reader settings', (value) => ({
  ...defaultPrefs,
  ...(value as Partial<Prefs> | null),
}));

/** What the Continue reading lists show, most recent first */
export const inProgress = (all: Record<string, Progress>) =>
  Object.entries(all)
    .filter(([, item]) => !item.hidden)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt);

/** Keeps the place and the finished chapters, for when it is opened again */
export const hideProgress = (key: string) =>
  progress.update((all) => ({
    ...all,
    [key]: { ...all[key], hidden: true },
  }));

/** What AniList answered for each title; null when it doesn't have it */
export const anilistMatches = createStore<
  Record<string, { at: number; media: AniListMedia | null }>
>('anilist', (value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, { at: number; media: AniListMedia | null }>)
    : {},
);
