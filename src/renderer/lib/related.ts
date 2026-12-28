import { askAniList } from './anilist';
import { load } from './load';
import { related } from './store';

/*
 * What AniList says a title belongs with: the seasons before and after it, what
 * it was made from, and what was made from it. It is asked by number, one
 * request for each title, and the answer is kept for a week.
 */

/** A title as others are related to it */
export type Work = {
  id: number;
  type: 'ANIME' | 'MANGA';
  /** TV, MOVIE, NOVEL... as AniList has it */
  format: string;
  romaji: string;
  english: string;
  synonyms: string[];
  year?: number;
  episodes?: number;
  /** It isn't out yet */
  upcoming: boolean;
};
export type Related = Work & { relation: string; coverURL: string };
export type WithRelated = Work & { related: Related[] };

type Node = {
  id: number;
  type: 'ANIME' | 'MANGA';
  format: string | null;
  status: string | null;
  isAdult: boolean;
  title: { romaji: string; english: string | null };
  synonyms: string[];
  episodes: number | null;
  startDate: { year: number | null };
  coverImage: { large: string | null };
};
type Media = Node & {
  relations: { edges: { relationType: string; node: Node }[] };
};

const DAY = 24 * 60 * 60 * 1000;
const KEEP = 7 * DAY;
/** Titles whose relations are kept */
const MOST = 150;

const FIELDS =
  'id type format status isAdult title { romaji english } synonyms episodes startDate { year } coverImage { large }';

/** In the order they are shown. What isn't here, like music, isn't shown. */
const RELATIONS: Record<string, string> = {
  PREQUEL: 'Prequel',
  SEQUEL: 'Sequel',
  SOURCE: 'Source',
  ADAPTATION: 'Adaptation',
  PARENT: 'Main story',
  ALTERNATIVE: 'Alternative version',
  SIDE_STORY: 'Side story',
  SPIN_OFF: 'Spin-off',
  SUMMARY: 'Summary',
  COMPILATION: 'Compilation',
};
const ORDER = Object.keys(RELATIONS);

const FORMATS: Record<string, string> = {
  TV: 'TV',
  TV_SHORT: 'TV short',
  MOVIE: 'Movie',
  SPECIAL: 'Special',
  OVA: 'OVA',
  ONA: 'ONA',
  MANGA: 'Manga',
  NOVEL: 'Novel',
  ONE_SHOT: 'One-shot',
};

export const relationName = ({ relation }: Pick<Related, 'relation'>) =>
  RELATIONS[relation];

/** "TV, 2023" */
export const noteOf = ({ format, year, upcoming }: Work) =>
  [upcoming ? 'Upcoming' : FORMATS[format], year].filter(Boolean).join(', ');

export const isNovelWork = ({ type, format }: Work) =>
  type === 'MANGA' && format === 'NOVEL';

const toWork = (node: Node): Work => ({
  id: node.id,
  type: node.type,
  format: node.format ?? '',
  romaji: node.title.romaji,
  english: node.title.english ?? '',
  synonyms: node.synonyms,
  year: node.startDate.year ?? undefined,
  episodes: node.episodes ?? undefined,
  upcoming: node.status === 'NOT_YET_RELEASED',
});

export function toRelated(media: Media): WithRelated {
  return {
    ...toWork(media),
    related: media.relations.edges
      .filter(
        ({ relationType, node }) =>
          relationType in RELATIONS && !node.isAdult && node.format !== 'MUSIC',
      )
      .map(({ relationType, node }) => ({
        ...toWork(node),
        relation: relationType,
        coverURL: node.coverImage.large ?? '',
      }))
      .sort(
        (a, b) =>
          ORDER.indexOf(a.relation) - ORDER.indexOf(b.relation) ||
          (a.year ?? 9999) - (b.year ?? 9999),
      ),
  };
}

async function find(id: number): Promise<WithRelated | null> {
  const hit = related.get()[id];
  const now = Date.now();
  if (hit && now - hit.at < KEEP) return hit.work;
  // As a list, because a single one that is missing is an error there.
  const { Page } = await askAniList<{ Page: { media: Media[] } }>(
    `query ($id: Int) { Page(perPage: 1) { media(id: $id) { ${FIELDS} relations { edges { relationType(version: 2) node { ${FIELDS} } } } } } }`,
    { id },
  );
  const work = Page.media[0] ? toRelated(Page.media[0]) : null;
  related.update((all) =>
    Object.fromEntries(
      [...Object.entries(all), [String(id), { at: now, work }] as const]
        .filter(([key, { at }]) => key === String(id) || now - at < KEEP)
        .sort(([, a], [, b]) => b.at - a.at)
        .slice(0, MOST),
    ),
  );
  return work;
}

/** Rejects when AniList can't be asked; `null` when it has no such title */
export const getRelated = (id: number) =>
  // Once, although several parts of a page want it
  load(`belongs with:${id}`, () => find(id));

/** "https://anilist.co/anime/21" */
export const numberAt = (url?: string) =>
  Number(url?.match(/anilist\.co\/(?:anime|manga)\/(\d+)/)?.[1]) || undefined;
