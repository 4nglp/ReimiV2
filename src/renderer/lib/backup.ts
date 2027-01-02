import { namedLike } from './categories';
import { Undo } from './move';
import { withPlain } from './oldPaths';
import { defaultPrefs } from './store';
import {
  Items,
  isKnown,
  itemsHere,
  merge,
  mergeSet,
  partsOf,
  idOf,
  putHere,
  same,
} from './syncRules';

/**
 * The library and everything about it as one file, to be kept wherever one
 * likes. It has what an account would have, and no logins. Bringing it back
 * only ever adds: what was read or changed here since stays as it is.
 */

const APP = 'reimi';
const VERSION = 1;
/** More than thousands of titles take */
const MAX_BYTES = 50_000_000;

type Backup = { at: number; items: Items };

export function writeBackup(now = Date.now()) {
  return JSON.stringify({
    app: APP,
    version: VERSION,
    at: now,
    items: [...itemsHere()],
  });
}

/** "Reimi backup 2026-12-30.json" */
export function fileName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `Reimi backup ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/* The file may have been changed, or be somebody else's. */

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown) => typeof value === 'string';
const isMaybeText = (value: unknown) => value === undefined || isText(value);
const isNumber = (value: unknown) => Number.isFinite(value);
const areTexts = (value: unknown) =>
  Array.isArray(value) && value.every(isText);

const hasPlace = (item: Fields, texts: string[], numbers: string[]) =>
  texts.every((name) => isText(item[name])) &&
  numbers.every((name) => isNumber(item[name])) &&
  isMaybeText(item.newest) &&
  (item.removed === undefined || isNumber(item.removed)) &&
  (item.ended === undefined || isNumber(item.ended));

const checks: Record<string, (value: unknown, key: string) => boolean> = {
  library: (value, key) =>
    isObject(value) &&
    value.path === key &&
    key.startsWith('/') &&
    isText(value.title) &&
    isText(value.posterURL) &&
    (value.categories === undefined || areTexts(value.categories)),
  progress: (value) =>
    isObject(value) &&
    hasPlace(
      value,
      ['title', 'posterURL', 'chapterPath', 'chapterTitle'],
      ['page', 'total', 'updatedAt'],
    ) &&
    isMaybeText(value.type) &&
    areTexts(value.read) &&
    (value.next === undefined ||
      (isObject(value.next) &&
        isText(value.next.path) &&
        isText(value.next.title))),
  watching: (value) =>
    isObject(value) &&
    hasPlace(
      value,
      ['title', 'posterURL', 'path'],
      ['time', 'duration', 'updatedAt'],
    ) &&
    isMaybeText(value.coverURL) &&
    isMaybeText(value.next) &&
    areTexts(value.watched),
  banners: (value) =>
    isObject(value) && isText(value.path) && isText(value.picture),
  posters: isText,
  profile: isText,
  views: isObject,
  categories: (value, key) => key === 'all' && areTexts(value),
  prefs: (value, key) => {
    if (!Object.hasOwn(defaultPrefs, key)) return false;
    const usual = defaultPrefs[key as keyof typeof defaultPrefs];
    if (Array.isArray(usual)) return areTexts(value);
    return isObject(usual) ? isObject(value) : typeof value === typeof usual;
  },
};
checks.favorites = (value, key) =>
  checks.library(value, key) && isMaybeText((value as Fields).anilistURL);

/** What is in a file, `null` when it isn't a backup of Reimi */
export function readBackup(text: string): Backup | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(file) || file.app !== APP || !Array.isArray(file.items)) {
    return null;
  }
  const items: Items = new Map();
  file.items.forEach((entry) => {
    if (!Array.isArray(entry) || !isText(entry[0])) return;
    const { kind, key } = partsOf(entry[0]);
    if (key === '__proto__' || !isKnown(kind)) return;
    if (!checks[kind]?.(entry[1], key)) return;
    items.set(
      entry[0],
      // Chapters had other addresses once.
      kind === 'progress' ? withPlain(key, entry[1]) : entry[1],
    );
  });
  return { at: isNumber(file.at) ? (file.at as number) : 0, items };
}

export async function openBackup(file: Blob) {
  return file.size > MAX_BYTES ? null : readBackup(await file.text());
}

/** "weekly" goes into the "Weekly" that is here already. */
function withNamesHere(items: Items) {
  const nameOf = (name: string) => namedLike(name) ?? name;
  return new Map(
    [...items].map(([id, value]): [string, unknown] => {
      const { kind, key } = partsOf(id);
      if (kind === 'categories') {
        return [id, [...new Set((value as string[]).map(nameOf))]];
      }
      if (kind === 'banners') return [idOf(kind, nameOf(key)), value];
      const names = (value as { categories?: string[] }).categories;
      return kind === 'library' && names
        ? [
            id,
            {
              ...(value as Fields),
              categories: [...new Set(names.map(nameOf))],
            },
          ]
        : [id, value];
    }),
  );
}

/** Of these both sides are put together; of the rest what is here stays. */
const TOGETHER = ['library', 'favorites', 'progress', 'watching', 'categories'];

/** What would be other than it is */
export function changesOf({ items }: Backup): Items {
  const here = itemsHere();
  const changes: Items = new Map();
  withNamesHere(items).forEach((theirs, id) => {
    const mine = here.get(id);
    const { kind } = partsOf(id);
    if (mine === undefined) {
      changes.set(id, theirs);
      return;
    }
    if (!TOGETHER.includes(kind)) return;
    const both =
      kind === 'categories'
        ? // In the order they have here
          mergeSet([], mine as string[], theirs as string[])
        : merge(kind, undefined, mine, theirs);
    if (!same(both, mine)) changes.set(id, both);
  });
  return changes;
}

/** How many of each there would be more of */
export function countChanges(changes: Items) {
  const here = itemsHere();
  const count = { titles: 0, places: 0, favorites: 0, categories: 0, other: 0 };
  changes.forEach((value, id) => {
    const { kind } = partsOf(id);
    if (kind === 'progress' || kind === 'watching') count.places += 1;
    else if (kind === 'categories') {
      const known = (here.get(id) as string[] | undefined)?.length ?? 0;
      count.categories += (value as string[]).length - known;
    } else if (kind === 'library' && !here.has(id)) count.titles += 1;
    else if (kind === 'favorites' && !here.has(id)) count.favorites += 1;
    else count.other += 1;
  });
  return count;
}

export function bringBack(changes: Items): Undo {
  const here = itemsHere();
  const before: Items = new Map(
    [...changes.keys()].map((id) => [id, here.get(id)]),
  );
  putHere(changes);
  return () => putHere(before);
}
