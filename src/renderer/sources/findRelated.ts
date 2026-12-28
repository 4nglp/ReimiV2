import { findAnime, isAnimeSource } from './anime';
import { isNovel, mangaSources } from './manga';
import { SourceKind, isOn, sourceGroups } from './shown';
import { normalize, similarity } from '../lib/anilist';
import findManga from '../lib/findManga';
import { load } from '../lib/load';
import { findRanked } from '../lib/rankedAnime';
import { Related, isNovelWork } from '../lib/related';
import { MangaEntry } from '../types';

/*
 * AniList knows what a title belongs with, but not where that is here. It is
 * looked for on the source one is on, where that has such titles.
 */

/** The largest one for manga, and in English */
export const ENGLISH_MANGA = 'atsumaru';

/** It opens without asking, so it has to be the same name. */
const SAME = 0.9;

const kindOf = (work: Related): SourceKind => {
  if (work.type === 'ANIME') return 'Anime';
  return isNovelWork(work) ? 'Novels' : 'Manga';
};

const kindOfSource = (source: string): SourceKind => {
  if (isAnimeSource(source)) return 'Anime';
  return isNovel(source) ? 'Novels' : 'Manga';
};

/** Where to look, the likeliest first */
export function placesFor(source: string, work: Related): string[] {
  const kind = kindOf(work);
  if (kindOfSource(source) === kind) return [source];
  // The Arabic ones have far fewer manga.
  if (kind === 'Manga') return [ENGLISH_MANGA];
  const all = sourceGroups
    .find((group) => group.kind === kind)!
    .sources.filter(({ id }) => isOn(id));
  const languageOf = (id: string) =>
    sourceGroups.flatMap(({ sources }) => sources).find((one) => one.id === id)
      ?.language;
  // From an Arabic manga to an anime in Arabic
  return languageOf(source) === 'AR'
    ? [
        ...all.filter(({ language }) => language === 'AR'),
        ...all.filter(({ language }) => language !== 'AR'),
      ].map(({ id }) => id)
    : all.map(({ id }) => id);
}

/** The one of the results that has one of its names */
export function pickEntry(
  names: string[],
  entries: Pick<MangaEntry, 'title' | 'path'>[],
) {
  const known = names.map(normalize).filter(Boolean);
  const [best] = entries
    .map(({ title, path }) => ({
      path,
      score: Math.max(
        0,
        ...known.map((name) => similarity(name, normalize(title))),
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return best && best.score >= SAME ? best.path : null;
}

async function findOnOne(source: string, work: Related) {
  if (isAnimeSource(source)) {
    const found = await findRanked(
      source,
      (query) => findAnime(source, query),
      {
        id: work.id,
        format: work.format,
        title: { romaji: work.romaji, english: work.english || undefined },
        synonyms: work.synonyms,
        episodes: work.episodes,
        startDate: { year: work.year },
      },
    );
    return found?.to ?? null;
  }
  const { search } = mangaSources[source];
  if (!search) return null;
  const names = [
    ...new Set([work.english, work.romaji, ...work.synonyms].filter(Boolean)),
  ];
  const path = pickEntry(names, await findManga(search, names));
  return path && `/${source}/manga/${path}`;
}

/** Its page here, `null` if none has it. Rejects when none could be asked. */
export function findRelated(source: string, work: Related) {
  const places = placesFor(source, work);
  return load(`related:${places}/${work.id}`, async () => {
    let failure: unknown;
    // One after the other, as the first usually has it
    // eslint-disable-next-line no-restricted-syntax
    for (const place of places) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const to = await findOnOne(place, work);
        if (to) return { to };
      } catch (error) {
        failure = error;
      }
    }
    if (failure) throw failure;
    return { to: null };
  });
}
