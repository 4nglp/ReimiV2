import { nameKey, kindAt } from './circle';
import { entryAt } from './entryLink';
import { Entry } from './people';

type Mine = { title: string; path: string; label?: string };

const partOf = (label = '') => {
  const [, word, number] =
    label.match(/^(Episode|Chapter) (\d+(?:\.\d+)?)\b/) ?? [];
  return word ? { word, number: Number(number) } : undefined;
};

/** Who is further, if that can be told */
export function compared(mine = '', theirs = '') {
  const a = partOf(mine);
  const b = partOf(theirs);
  if (!a || !b || a.word !== b.word) return '';
  // Parts like 12.5 count as the whole one before them.
  const ahead = Math.floor(a.number) - Math.floor(b.number);
  if (!ahead) return `Both at ${mine}`;
  return ahead > 0 ? `You are ${ahead} ahead` : `${-ahead} ahead of you`;
}

/**
 * What two have both, by its page or by its name on another site. The first
 * of each with a place counts, as a favorite doesn't say how far one is.
 */
export function inCommon(theirs: Entry[], mine: Mine[]) {
  const known = new Map<string, Mine>();
  const keysOf = ({ title, path }: Mine) => {
    const page = entryAt(path);
    return page ? [page, nameKey(kindAt(page), title)].filter(Boolean) : [];
  };
  mine.forEach((one) =>
    keysOf(one).forEach((key) => {
      if (!known.has(key) || (!known.get(key)!.label && one.label)) {
        known.set(key, one);
      }
    }),
  );
  const seen = new Set<string>();
  return theirs.flatMap((one) => {
    const keys = keysOf(one);
    const found = keys.map((key) => known.get(key)).find(Boolean);
    if (!found || keys.some((key) => seen.has(key))) return [];
    keys.forEach((key) => seen.add(key));
    return { ...one, note: compared(found.label, one.note) };
  });
}
