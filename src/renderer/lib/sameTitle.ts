import { normalize } from './anilist';

/*
 * Several sources have the same title, under nearly the same name. Only those
 * that are the same, letter for letter, are put together: a season or a
 * spin-off is another title with one word more.
 */

type Found = { title: string; to: string };
export type Same<T> = { title: string; on: T[] };

/** What sites add to a name that says nothing about which one it is */
const EXTRA = /\s*[([](?:tv|manga|novel|sub|dub|uncensored)[)\]]/gi;
const isFilm = ({ to }: Found) => to.split('/')[2] === 'movies';
const nameOf = (one: Found) =>
  `${normalize(one.title.replace(EXTRA, '')) || one.title}${isFilm(one) ? ' film' : ''}`;

/** `lists` are what each source found, the source that comes first in front */
export function together<T extends Found>(lists: T[][]): Same<T>[] {
  const all: { name: string; same: Same<T> }[] = [];
  lists.forEach((found) => {
    const before = all.length;
    found.forEach((one) => {
      const name = nameOf(one);
      // Two of one source are never the same one.
      const known = all
        .slice(0, before)
        .find(
          (other) =>
            other.name === name &&
            !other.same.on.some(({ to }) => found.some((own) => own.to === to)),
        );
      if (known) known.same.on.push(one);
      else all.push({ name, same: { title: one.title, on: [one] } });
    });
  });
  return all.map(({ same }) => same);
}

/** What was meant first, then what begins with it; the rest as it came */
export function closest<T extends { title: string }>(all: T[], query: string) {
  const wanted = normalize(query);
  const rank = ({ title }: T) => {
    const name = normalize(title);
    if (name === wanted) return 0;
    if (wanted && name.startsWith(wanted)) return 1;
    return wanted && name.includes(wanted) ? 2 : 3;
  };
  return all
    .map((one) => ({ one, at: rank(one) }))
    .sort((a, b) => a.at - b.at)
    .map(({ one }) => one);
}
