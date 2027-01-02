import * as atsumaru from '../ext/atsumaru';
import * as novelphoenix from '../ext/novelphoenix';
import { load } from './load';
import { safeDecode } from './text';

/*
 * What others are shown is for everyone, whatever the settings here say: they
 * may be young. These sources have titles for adults among the others.
 */

const sources: [RegExp, (ids: string[]) => Promise<Set<string>>][] = [
  [/^\/atsumaru\/manga\/(.+)$/, atsumaru.suitable],
  [/^\/novelphoenix\/manga\/([^/]+)$/, (ids) => novelphoenix.suitable(ids)],
];

/**
 * Those of them that are. Rejects when a source can't be asked, or `careful`
 * leaves out what is from there.
 */
export default async function areForAll(
  paths: string[],
  careful = false,
): Promise<Set<string>> {
  const fine = new Set(paths);
  await Promise.all(
    sources.map(async ([pattern, suitable]) => {
      const idOf = (path: string) => safeDecode(path.match(pattern)?.[1] ?? '');
      const asked = paths.filter((path) => idOf(path));
      const ids = [...new Set(asked.map(idOf))].sort();
      if (!ids.length) return;
      const known = await load(`suitable:${pattern.source}:${ids}`, () =>
        suitable(ids),
      ).catch((error) => {
        if (careful) return new Set<string>();
        throw error;
      });
      asked
        .filter((path) => !known.has(idOf(path)))
        .forEach((path) => fine.delete(path));
    }),
  );
  return fine;
}
