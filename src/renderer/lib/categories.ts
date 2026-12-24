import { Banner, SeriesItem, banners, categories, library } from './store';

/**
 * Categories are names in the order they are shown; each title in the library
 * has the names it is in. Everything that changes both goes through here, and
 * what takes something away returns a way back.
 */

export type Undo = () => void;

export const MAX_NAME = 40;

export const cleanName = (name: string) =>
  name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();

const same = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0;

/** The category that has this name already, however it is capitalized */
export const namedLike = (name: string) =>
  categories.get().find((other) => same(other, cleanName(name)));

export const isIn = (item: SeriesItem, name: string) =>
  !!item.categories?.includes(name);

const without = (item: SeriesItem, name: string): SeriesItem => ({
  ...item,
  categories: item.categories?.filter((other) => other !== name),
});
const withName = (item: SeriesItem, name: string): SeriesItem =>
  isIn(item, name)
    ? item
    : { ...item, categories: [...(item.categories ?? []), name] };

/** Puts these titles in or out, and leaves the others */
export function put(paths: string[], name: string, on: boolean): Undo {
  const wanted = new Set(paths);
  const changed = library
    .get()
    .filter((item) => wanted.has(item.path) && isIn(item, name) !== on)
    .map(({ path }) => path);
  const apply = (value: boolean) => {
    const only = new Set(changed);
    library.update((list) =>
      list.map((item) => {
        if (!only.has(item.path)) return item;
        return value ? withName(item, name) : without(item, name);
      }),
    );
  };
  if (changed.length) apply(on);
  return () => apply(!on);
}

/** Exactly these titles, and no others */
export function fill(name: string, paths: string[]) {
  const wanted = new Set(paths);
  library.update((list) =>
    list.map((item) =>
      wanted.has(item.path) ? withName(item, name) : without(item, name),
    ),
  );
}

/** Without a picture it is picked automatically */
export function setBanner(name: string, banner?: Banner) {
  banners.update(({ [name]: _, ...others }) =>
    banner ? { ...others, [name]: banner } : others,
  );
}

/** Returns the name it got, or nothing if there is one like it */
export function createCategory(name: string, paths: string[] = []) {
  const clean = cleanName(name);
  if (!clean || namedLike(clean)) return undefined;
  categories.update((list) => [...list, clean]);
  put(paths, clean, true);
  return clean;
}

export function renameCategory(from: string, to: string) {
  const clean = cleanName(to);
  const taken = namedLike(clean);
  // Its own name in other capitals is fine.
  if (!clean || (taken && taken !== from)) return undefined;
  if (clean === from) return clean;
  categories.update((list) =>
    list.map((name) => (name === from ? clean : name)),
  );
  const banner = banners.get()[from];
  setBanner(from);
  setBanner(clean, banner);
  library.update((list) =>
    list.map((item) => ({
      ...item,
      categories: item.categories?.map((name) =>
        name === from ? clean : name,
      ),
    })),
  );
  return clean;
}

/** Its titles stay in the library. */
export function deleteCategory(name: string): Undo {
  const at = categories.get().indexOf(name);
  const paths = library
    .get()
    .filter((item) => isIn(item, name))
    .map(({ path }) => path);
  categories.update((list) => list.filter((other) => other !== name));
  put(paths, name, false);
  const banner = banners.get()[name];
  setBanner(name);
  return () => {
    if (at < 0 || namedLike(name)) return;
    categories.update((list) => [
      ...list.slice(0, at),
      name,
      ...list.slice(at),
    ]);
    put(paths, name, true);
    setBanner(name, banner);
  };
}

/** They are only put in order: none can come or go this way. */
export function orderCategories(names: string[]) {
  const wanted = new Map(names.map((name, i) => [name, i]));
  categories.update((list) =>
    [...list].sort(
      (a, b) => (wanted.get(a) ?? list.length) - (wanted.get(b) ?? list.length),
    ),
  );
}

export function moveCategory(name: string, step: 1 | -1) {
  categories.update((list) => {
    const at = list.indexOf(name);
    const to = at + step;
    if (at < 0 || to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[at], next[to]] = [next[to], next[at]];
    return next;
  });
}
