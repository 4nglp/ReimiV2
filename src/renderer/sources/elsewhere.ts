import { pickEntry } from './findRelated';
import { mangaSources } from './manga';
import findManga from '../lib/findManga';
import { load } from '../lib/load';
import { safeDecode, splitChapterTitle } from '../lib/text';
import { ChapterLink } from '../types';

/** The number a chapter has on every site, if it has one */
export const numberOf = ({ title }: Pick<ChapterLink, 'title'>) =>
  splitChapterTitle(title).number.match(/^\d+(?:\.\d+)?$/)?.[0];

/** The same manga or novel on another source, by any of its names */
export async function findSame(source: string, names: string[]) {
  const { search } = mangaSources[source];
  if (!search) return null;
  const known = [...new Set(names.filter(Boolean))];
  return pickEntry(known, await findManga(search, known));
}

/**
 * Where that chapter is on another source: the chapter itself, its title's page
 * when it isn't there, `null` when that source doesn't have it.
 */
export async function findChapterOn(
  source: string,
  names: string[],
  number?: string,
): Promise<{ to: string; found: boolean } | null> {
  const path = await findSame(source, names);
  if (!path) return null;
  const { chapters } = await load(`details:${source}/${safeDecode(path)}`, () =>
    mangaSources[source].details(safeDecode(path)),
  );
  const chapter =
    number && chapters.find((one) => Number(numberOf(one)) === Number(number));
  return chapter
    ? {
        to: `/${source}/read/${path}/${encodeURIComponent(safeDecode(chapter.path))}`,
        found: true,
      }
    : { to: `/${source}/manga/${path}`, found: false };
}
