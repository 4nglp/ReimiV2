import {
  Progress,
  SeriesItem,
  Watching,
  banners,
  categories,
  defaultPrefs,
  favorites,
  library,
  me,
  posters,
  prefs,
  progress,
  synced,
  views,
  watching,
} from './store';
import { withPlain } from './oldPaths';

/**
 * What an account keeps, as single things: a title, how far a series is, a
 * setting. Two computers that change different things never meet. When they
 * change the same one, `merge` puts both together by comparing them with what
 * it was when they last agreed.
 */

export type Items = Map<string, unknown>;

export const idOf = (kind: string, key: string) => `${kind}|${key}`;
export const partsOf = (id: string) => {
  const at = id.indexOf('|');
  return { kind: id.slice(0, at), key: id.slice(at + 1) };
};

/** The same whatever the order of its fields, which the database changes */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
    return false;
  }
  const one = a as Record<string, unknown>;
  const other = b as Record<string, unknown>;
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].every(
    (key) => same(one[key], other[key]),
  );
}

/* Each computer has its own loudness. */
const OWN_PREFS = ['volume'];
/** A picture that is only on this computer */
const isHere = (url: string) => url.startsWith('reimi-');
/** More than the database takes */
const MAX_KEY = 1000;
const MAX_VALUE = 200_000;

type List = { path: string }[];
type Table = Record<string, unknown>;

const lists = { library, favorites };
const tables = { banners, posters, profile: me, progress, views, watching };
const isList = (kind: string): kind is keyof typeof lists => kind in lists;
const isTable = (kind: string): kind is keyof typeof tables => kind in tables;

/** Raise it when there is another kind, so that all of it is asked for again. */
export const KINDS = 3;
/** Not one that only a newer version has */
export const isKnown = (kind: string) =>
  isList(kind) || isTable(kind) || kind === 'categories' || kind === 'prefs';

/** All there is on this computer */
export function itemsHere(): Items {
  const items: Items = new Map();
  const add = (kind: string, key: string, value: unknown) => {
    if (!key || key.length > MAX_KEY) return;
    const id = idOf(kind, key);
    if (JSON.stringify(value).length <= MAX_VALUE) items.set(id, value);
    else {
      // It stays there as it was, rather than being removed.
      const last = synced.get()?.items[id]?.value;
      if (last !== undefined) items.set(id, last);
    }
  };
  Object.entries(lists).forEach(([kind, store]) =>
    store.get().forEach((item) => add(kind, item.path, item)),
  );
  Object.entries(tables).forEach(([kind, store]) =>
    Object.entries(store.get()).forEach(([key, value]) => {
      if (kind !== 'posters' || !isHere(value as string)) add(kind, key, value);
    }),
  );
  if (categories.get().length) add('categories', 'all', categories.get());
  Object.entries(prefs.get()).forEach(([key, value]) => {
    const usual = defaultPrefs[key as keyof typeof defaultPrefs];
    if (!OWN_PREFS.includes(key) && !same(value, usual)) {
      add('prefs', key, value);
    }
  });
  return items;
}

/** Makes what is here what `changes` say; without a value it is removed. */
export function putHere(changes: Items) {
  const of = new Map<string, Map<string, unknown>>();
  changes.forEach((value, id) => {
    const { kind, key } = partsOf(id);
    if (!of.has(kind)) of.set(kind, new Map());
    of.get(kind)!.set(key, value);
  });
  of.forEach((changed, kind) => {
    if (isList(kind)) {
      const old = lists[kind].get() as List;
      const had = new Set(old.map(({ path }) => path));
      const next = [
        ...old.map((item) =>
          changed.has(item.path) ? changed.get(item.path) : item,
        ),
        ...[...changed]
          .filter(([path]) => !had.has(path))
          .map(([, item]) => item),
      ].filter(Boolean);
      lists[kind].set(next as SeriesItem[]);
    } else if (isTable(kind)) {
      const next: Table = { ...tables[kind].get() };
      changed.forEach((value, key) => {
        if (value === undefined) delete next[key];
        else next[key] = kind === 'progress' ? withPlain(key, value) : value;
      });
      (tables[kind].set as (value: Table) => void)(next);
    } else if (kind === 'categories') {
      categories.set((changed.get('all') as string[] | undefined) ?? []);
    } else if (kind === 'prefs') {
      const next: Table = { ...prefs.get() };
      changed.forEach((value, key) => {
        next[key] = value ?? defaultPrefs[key as keyof typeof defaultPrefs];
      });
      prefs.set(next as typeof defaultPrefs);
    }
  });
}

/** What either added is in, what either took away is out. */
export function mergeSet(
  base: string[] = [],
  mine: string[] = [],
  theirs: string[] = [],
) {
  const [was, here, there] = [base, mine, theirs].map((list) => new Set(list));
  return [
    ...mine.filter((one) => there.has(one) || !was.has(one)),
    ...theirs.filter((one) => !here.has(one) && !was.has(one)),
  ];
}

/** Whether what both have kept is in another order */
function isMoved(base: string[], mine: string[]) {
  const here = new Set(mine);
  const was = new Set(base);
  return !same(
    base.filter((one) => here.has(one)),
    mine.filter((one) => was.has(one)),
  );
}

type Place = Partial<Progress> & Partial<Watching> & { updatedAt: number };

export function merge(
  kind: string,
  base: unknown,
  mine: unknown,
  theirs: unknown,
): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  // Changed on one and removed on the other: better kept than lost.
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;

  if (kind === 'progress' || kind === 'watching') {
    const [was, here, there] = [base, mine, theirs] as Place[];
    const newer = there.updatedAt > here.updatedAt ? there : here;
    const done = kind === 'progress' ? 'read' : 'watched';
    const merged = {
      ...newer,
      [done]: mergeSet(was?.[done], here[done], there[done]),
    };
    // Out of the history on one: so it is on both, unless it was opened later.
    const removed = Math.max(here.removed ?? 0, there.removed ?? 0);
    return removed ? { ...merged, removed } : merged;
  }
  if (kind === 'library' || kind === 'favorites') {
    const [was, here, there] = [base, mine, theirs] as SeriesItem[];
    const merged = {
      ...there,
      ...here,
      categories: mergeSet(was?.categories, here.categories, there.categories),
    };
    if (!merged.categories.length) {
      const { categories: none, ...rest } = merged;
      return rest;
    }
    return merged;
  }
  if (kind === 'categories') {
    const [was, here, there] = [base ?? [], mine, theirs] as string[][];
    return isMoved(was, here)
      ? mergeSet(was, here, there)
      : mergeSet(was, there, here);
  }
  // A setting: this computer's, unless it never agreed with the account
  return base === undefined ? theirs : mine;
}
