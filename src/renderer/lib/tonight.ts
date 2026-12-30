/*
 * What fits into an evening: how much of each title of the library can be
 * watched or read in the time there is, from what is known here already.
 */

/** In minutes, where nothing of it was opened yet */
export const USUAL = { episode: 24, movie: 110, manga: 5, novels: 12 };
/** Nobody minds these few percent more. */
const SLACK = 1.05;
/** More at once is no plan for an evening */
const MOST = 20;
/** Of what wasn't started, where it isn't known how many there are */
const UNKNOWN = 3;

export type Candidate = {
  path: string;
  kind: 'anime' | 'manga' | 'novels';
  movie: boolean;
  /** Left in the middle, or with something after it */
  started: boolean;
  /** Minutes that one of its parts takes */
  each: number;
  /** How much of the part it goes on with is done, from 0 to 1 */
  share: number;
  /** The number of that part, where it has one */
  from?: number;
  /** The number of the newest */
  newest?: number;
  updatedAt: number;
};

export type Fit = {
  path: string;
  /** How many episodes or chapters */
  count: number;
  minutes: number;
  /** Nothing is left after them */
  all: boolean;
};

/** `null` when not even one does */
export function fit(item: Candidate, time: number): Fit | null {
  const { path, movie, started, each, share, from, newest } = item;
  let out = started ? 1 : UNKNOWN;
  if (newest !== undefined && (from !== undefined || !started)) {
    out = Math.max(1, Math.floor(newest) - Math.floor(from ?? 1) + 1);
  }
  if (movie) out = 1;
  const first = each * (1 - share);
  const room = time * SLACK;
  if (first > room) return null;
  const count = Math.min(out, MOST, 1 + Math.floor((room - first) / each));
  return {
    path,
    count,
    minutes: Math.max(1, Math.round(first + (count - 1) * each)),
    all: !movie && newest !== undefined && count === out,
  };
}

/**
 * All that fit, the best first: what was opened last, something to watch and
 * something to read by turns, and every fourth something new.
 */
export function suggest(all: Candidate[], time: number): Fit[] {
  const fits = [...all]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((item) => {
      const found = fit(item, time);
      return found ? [{ item, found }] : [];
    });
  const pick = (wanted: (item: Candidate) => boolean) =>
    fits.filter(({ item }) => wanted(item)).map(({ found }) => found);
  const watch = pick(({ started, kind }) => started && kind === 'anime');
  const read = pick(({ started, kind }) => started && kind !== 'anime');
  const fresh = pick(({ started }) => !started);
  const turns = [watch, read, watch, fresh];
  const result: Fit[] = [];
  for (let i = 0; result.length < fits.length; i += 1) {
    const queue = turns[i % turns.length];
    const next = queue.shift();
    if (next) result.push(next);
  }
  return result;
}

/** 96 -> "1 h 35 min"; to five minutes, as it is about that long */
export function lengthOf(exact: number) {
  const minutes = exact < 60 ? exact : Math.round(exact / 5) * 5;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`]
    .filter(Boolean)
    .join(' ');
}

/** "Episodes 5 to 7", "The rest of episode 5", "The first 2 chapters" */
export function partsOf(
  { movie, kind, started, share, from }: Candidate,
  count: number,
) {
  if (movie) return share ? 'The rest of the movie' : 'The movie';
  const one = kind === 'anime' ? 'episode' : 'chapter';
  const capital = one[0].toUpperCase() + one.slice(1);
  if (!started) {
    return count === 1 ? `The first ${one}` : `The first ${count} ${one}s`;
  }
  if (count === 1) {
    if (share)
      return `The rest of ${one}${from === undefined ? '' : ` ${from}`}`;
    return from === undefined ? `One ${one}` : `${capital} ${from}`;
  }
  if (from === undefined || !Number.isInteger(from)) return `${count} ${one}s`;
  const last = from + count - 1;
  return `${capital}s ${from} ${count === 2 ? 'and' : 'to'} ${last}`;
}
