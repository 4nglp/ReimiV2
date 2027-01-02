import { prefs } from '../lib/store';

/* Which sources there are to browse, and what is on their pages */

export type SourceItem = {
  id: string;
  name: string;
  /** What it is translated into */
  language: 'AR' | 'EN' | 'Multi';
  /** The one to begin with, of its kind */
  recommended?: boolean;
};

export type SourceKind = 'Anime' | 'Manga' | 'Novels';

/** In the order of the sidebar */
export const sourceGroups: { kind: SourceKind; sources: SourceItem[] }[] = [
  {
    kind: 'Anime',
    sources: [
      { id: 'anizone', name: 'AniZone', language: 'Multi', recommended: true },
      { id: 'shahiid', name: 'Shahiid', language: 'AR' },
      { id: 'animerco', name: 'Animerco', language: 'AR' },
    ],
  },
  {
    kind: 'Manga',
    sources: [
      { id: 'atsumaru', name: 'Atsumaru', language: 'EN', recommended: true },
      { id: 'despair', name: 'Despair', language: 'AR' },
      { id: '3asq', name: '3asq', language: 'AR' },
    ],
  },
  {
    kind: 'Novels',
    sources: [
      {
        id: 'novelphoenix',
        name: 'Novel Phoenix',
        language: 'EN',
        recommended: true,
      },
      { id: 'despair-novels', name: 'Despair', language: 'AR' },
      { id: 'kolnovel', name: 'Kolnovel', language: 'AR' },
    ],
  },
];

/** Of a source's page, from the top on */
export const sections = [
  { id: 'banner', name: 'Banner' },
  { id: 'continue', name: 'Continue' },
  { id: 'trending', name: 'Trending now' },
  { id: 'popular', name: 'Popular of all time' },
  { id: 'genres', name: 'Genres' },
  { id: 'latest', name: 'Latest' },
];

/**
 * One that is off is only gone from where one would look for something new:
 * what the library has from it still opens.
 */
export const isOn = (source: string) =>
  !prefs.get().sourcesOff.includes(source);

/** Without the kinds that have none left */
export function useSourceGroups() {
  const { sourcesOff } = prefs.use();
  return sourceGroups
    .map(({ kind, sources }) => ({
      kind,
      sources: sources.filter(({ id }) => !sourcesOff.includes(id)),
    }))
    .filter(({ sources }) => sources.length > 0);
}

/** Where to look for something of a kind first */
export const useFirstOf = (kind: SourceKind): string | undefined =>
  useSourceGroups().find((group) => group.kind === kind)?.sources[0].id;

export function useSections() {
  const { sectionsOff } = prefs.use();
  return {
    has: (id: string) => !sectionsOff.includes(id),
    none: sections.every(({ id }) => sectionsOff.includes(id)),
  };
}
