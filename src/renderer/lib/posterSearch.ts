import { TIMEOUT, askAniList, normalize, similarity } from './anilist';
import { markIncomplete } from './load';
import { searchTermOf } from './profile';

export type Poster = {
  url: string;
  title: string;
  /** "Novel", "TV"; titles of one series are cut off before they differ */
  label: string;
};

type Media = {
  format?: string;
  title: { romaji: string; english?: string };
  coverImage: { extraLarge?: string };
};
type KitsuTitle = {
  attributes: {
    canonicalTitle: string;
    subtype?: string;
    posterImage?: { large?: string };
  };
};

const KITSU = 'https://kitsu.io/api/edge';

const kinds: Record<string, string> = {
  MANGA: 'Manga',
  ONE_SHOT: 'One shot',
  ONESHOT: 'One shot',
  NOVEL: 'Novel',
  MANHWA: 'Manhwa',
  MANHUA: 'Manhua',
  DOUJIN: 'Doujin',
  TV: 'TV',
  TV_SHORT: 'TV',
  OVA: 'OVA',
  ONA: 'ONA',
  MOVIE: 'Movie',
  SPECIAL: 'Special',
  MUSIC: 'Music',
};
const kindOf = (kind = '') => kinds[kind.toUpperCase()] ?? 'Other';

/** The closest to a title first; sites put what is popular before it */
export function byCloseness<T>(
  title: string,
  found: T[],
  namesOf: (item: T) => (string | undefined)[],
) {
  const wanted = normalize(title);
  const score = (item: T) =>
    Math.max(
      0,
      ...namesOf(item).map((name) =>
        name ? similarity(wanted, normalize(name)) : 0,
      ),
    );
  return found
    .map((item) => ({ item, score: score(item) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

/** Everything by that name: a novel's manga and anime have good ones too */
async function fromAniList(term: string, title: string): Promise<Poster[]> {
  const { Page } = await askAniList<{ Page: { media: Media[] } }>(
    `query ($s: String) { Page(perPage: 20) { media(search: $s, isAdult: false) {
      format title { romaji english } coverImage { extraLarge } } } }`,
    { s: term },
  );
  return byCloseness(title, Page.media, (media) => [
    media.title.english,
    media.title.romaji,
  ]).flatMap(({ format, title: names, coverImage }) => {
    const name = names.english || names.romaji;
    return coverImage.extraLarge
      ? {
          url: coverImage.extraLarge,
          title: name,
          label: kindOf(format),
        }
      : [];
  });
}

/** Often other pictures than AniList's. Its manga include novels. */
async function fromKitsu(
  term: string,
  title: string,
  kind: 'anime' | 'manga',
): Promise<Poster[]> {
  const response = await fetch(
    `${KITSU}/${kind}?${new URLSearchParams({
      'filter[text]': term,
      'page[limit]': '12',
      [`fields[${kind}]`]: 'canonicalTitle,subtype,posterImage',
    })}`,
    { signal: AbortSignal.timeout(TIMEOUT) },
  );
  if (!response.ok) throw new Error(`Kitsu answered ${response.status}`);
  const { data } = (await response.json()) as { data: KitsuTitle[] };
  return byCloseness(title, data, ({ attributes }) => [
    attributes.canonicalTitle,
  ]).flatMap(
    ({ attributes: { canonicalTitle: name, subtype, posterImage } }) =>
      posterImage?.large
        ? { url: posterImage.large, title: name, label: kindOf(subtype) }
        : [],
  );
}

/**
 * Posters to choose from. `typed` is searched as it is; otherwise it is the
 * title without its season, so all of a series comes up.
 */
export async function findPosters(
  title: string,
  typed: string,
  anime: boolean,
) {
  const term = typed || searchTermOf(title);
  const wanted = typed || title;
  const answers = await Promise.allSettled([
    fromAniList(term, wanted),
    fromKitsu(term, wanted, anime ? 'anime' : 'manga'),
  ]);
  if (answers.every(({ status }) => status === 'rejected')) {
    throw new Error('Neither site answered');
  }
  const found = answers.flatMap((answer) =>
    answer.status === 'fulfilled' ? answer.value : [],
  );
  return answers.some(({ status }) => status === 'rejected')
    ? markIncomplete(found)
    : found;
}
