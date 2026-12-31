import { findAnime, isAnimeSource } from './anime';
import { pickEntry } from './findRelated';
import { isNovel, mangaSources } from './manga';
import { isOn, sourceGroups } from './shown';
import { Entry, Place } from '../lib/bringIn';
import type { Kind } from '../lib/continue';
import findManga from '../lib/findManga';
import { load } from '../lib/load';
import { findRanked } from '../lib/rankedAnime';

/* Looks for the titles of someone's AniList lists on the sources. */

/** Titles at the same time: the sites refuse many at once. */
const TOGETHER = 3;
/** So often in a row, and a source is taken to be down. */
const DOWN = 3;

const GROUP = { anime: 'Anime', manga: 'Manga', novels: 'Novels' } as const;

/** Those that are on, or all when none is */
export function sourcesFor(kind: Kind) {
  const { sources } = sourceGroups.find((group) => group.kind === GROUP[kind])!;
  const on = sources.filter(({ id }) => isOn(id));
  return on.length ? on : sources;
}

const namesOf = ({ name, romaji, synonyms }: Entry) => [
  ...new Set([name, romaji, ...synonyms].filter(Boolean)),
];

/** Only under one of its names, as nobody checks hundreds of them */
async function findOn(source: string, entry: Entry): Promise<Place | null> {
  if (isAnimeSource(source)) {
    const found = await findRanked(
      source,
      (query) => findAnime(source, query),
      {
        id: entry.id,
        format: entry.format ?? undefined,
        title: { romaji: entry.romaji, english: entry.name },
        synonyms: entry.synonyms,
        episodes: entry.total || undefined,
        startDate: { year: entry.year ?? undefined },
      },
    );
    return (
      found && {
        path: found.to,
        title: found.title,
        posterURL: found.posterURL,
      }
    );
  }
  const { search } = mangaSources[source];
  if (!search) return null;
  const names = namesOf(entry);
  const all = await findManga(search, names);
  // A novel here can have the number of its manga there.
  const path =
    all.find(({ anilistId }) => anilistId === entry.id)?.path ??
    pickEntry(
      names,
      isNovel(source) ? all : all.filter(({ anilistId }) => !anilistId),
    );
  const found = all.find((one) => one.path === path);
  return found
    ? {
        path: `/${source}/manga/${found.path}`,
        title: found.title,
        posterURL: found.posterUrl,
      }
    : null;
}

/** `null`: no source has it. `undefined`: one of them couldn't be asked. */
export type Answer = Place | null | undefined;

/**
 * Goes through them one after the other, on the preferred source first. Each
 * answer is given as soon as it is there.
 */
export async function lookForAll(
  entries: Entry[],
  prefer: Record<Kind, string>,
  tell: (entry: Entry, answer: Answer) => void,
  signal: AbortSignal,
) {
  const failed = new Map<string, number>();
  const left = [...entries];
  const look = async (entry: Entry): Promise<Answer> => {
    let unsure = false;
    const first = prefer[entry.kind];
    const others = sourcesFor(entry.kind).map(({ id }) => id);
    // eslint-disable-next-line no-restricted-syntax
    for (const source of new Set([first, ...others])) {
      if (signal.aborted) return undefined;
      if ((failed.get(source) ?? 0) >= DOWN) unsure = true;
      else {
        try {
          // eslint-disable-next-line no-await-in-loop
          const place = await load(`bring in:${source}/${entry.id}`, () =>
            findOn(source, entry),
          );
          failed.set(source, 0);
          if (place) return unsure ? { ...place, insteadOf: first } : place;
        } catch (error) {
          console.error(error);
          failed.set(source, (failed.get(source) ?? 0) + 1);
          unsure = true;
        }
      }
    }
    return unsure ? undefined : null;
  };
  const work = async () => {
    while (left.length && !signal.aborted) {
      const entry = left.shift()!;
      // eslint-disable-next-line no-await-in-loop
      const answer = await look(entry);
      if (!signal.aborted) tell(entry, answer);
    }
  };
  await Promise.all(Array.from({ length: TOGETHER }, work));
}
