import { normalize, similarity } from './anilist';
import { markIncomplete } from './load';
import { searchTermOf } from './profile';
import { MangaEntry } from '../types';

/** This alike it is the title that was looked for */
const FOUND = 0.78;
/** Less than this and only a word or two of a lesser name is the same */
const RELATED = 0.5;
/** Each is a page the site has to load */
const MAX_TERMS = 4;

/** Names in other scripts are of no use on these sites */
const readable = (name: string) =>
  /[\p{Script=Latin}\p{Script=Arabic}]/u.test(name) &&
  !/[^\p{Script=Latin}\p{Script=Arabic}\p{Script=Common}\p{Script=Inherited}]/u.test(
    name,
  );

/** Word by word, as "One-Punch Man" is also written without the hyphen */
const termOf = (name: string) =>
  searchTermOf(name)
    .replace(/×/g, ' x ')
    .replace(/[-‐–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Finds a manga a site may list in Japanese, in English or by yet another
 * name: the first two names are searched, and the others when neither found it.
 * The ones most like any of its names come first.
 */
export default async function findManga(
  search: (query: string) => Promise<MangaEntry[]>,
  names: string[],
): Promise<MangaEntry[]> {
  const known = names.map(normalize).filter(Boolean);
  const likeness = ({ title }: MangaEntry) =>
    Math.max(0, ...known.map((name) => similarity(name, normalize(title))));
  const searched = new Set<string>();
  const found = new Map<string, { entry: MangaEntry; score: number }>();
  let failure: unknown;
  let answered = false;

  const run = async (some: string[], least: number) => {
    const terms = some
      .map(termOf)
      .filter((term) => {
        const key = normalize(term);
        if (!key || searched.has(key)) return false;
        searched.add(key);
        return true;
      })
      .slice(0, MAX_TERMS);
    const results = await Promise.allSettled(terms.map(search));
    results.forEach((result) => {
      if (result.status === 'rejected') {
        failure = result.reason;
        return;
      }
      answered = true;
      result.value.forEach((entry) => {
        const score = likeness(entry);
        if (score >= least && !found.has(entry.path)) {
          found.set(entry.path, { entry, score });
        }
      });
    });
  };

  await run(names.slice(0, 2), 0);
  if (![...found.values()].some(({ score }) => score >= FOUND)) {
    await run(names.slice(2).filter(readable), RELATED);
  }
  if (!answered && failure) throw failure;
  const entries = [...found.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry);
  return failure ? markIncomplete(entries) : entries;
}
