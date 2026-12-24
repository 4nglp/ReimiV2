import { TIMEOUT } from './anilist';
import { load, markIncomplete } from './load';

/** Large pictures for an anime, from TheTVDB through ani.zip */
export type Artwork = {
  /** 1920 wide */
  fanart?: string;
  /** It is a later season or a movie, and those pictures are the series' */
  shared?: boolean;
  kitsuId?: number;
  /** The title as it is drawn, on a transparent background */
  logo?: string;
  /** What is known of each episode, by number */
  episodes?: Record<string, { name?: string; pictureURL?: string }>;
};

type Answer = {
  mappings?: { kitsu_id?: number | null };
  images?: { coverType: string; url: string }[];
  episodes?: Record<
    string,
    { title?: { en?: string }; image?: string; seasonNumber?: number }
  >;
};

/** By its number on MyAnimeList. Rejects when it can't be reached. */
export const findArtwork = (malId: number): Promise<Artwork> =>
  load(`artwork:${malId}`, async () => {
    const response = await fetch(
      `https://api.ani.zip/mappings?mal_id=${malId}`,
      { signal: AbortSignal.timeout(TIMEOUT) },
    );
    // It doesn't know every anime.
    if (response.status === 404) return {};
    if (!response.ok) throw new Error(`ani.zip answered ${response.status}`);
    const {
      images = [],
      episodes = {},
      mappings,
    } = (await response.json()) as Answer;
    const find = (type: string) =>
      images.find(({ coverType }) => coverType === type)?.url;
    const logo = find('Clearlogo');
    return {
      fanart: find('Fanart'),
      shared: Object.values(episodes)[0]?.seasonNumber !== 1,
      kitsuId: mappings?.kitsu_id ?? undefined,
      // Some are icons, which have a background.
      logo: logo?.endsWith('.png') ? logo : undefined,
      episodes: Object.fromEntries(
        Object.entries(episodes).map(([number, { title, image }]) => [
          number,
          { name: title?.en, pictureURL: image },
        ]),
      ),
    };
  });

/** Kitsu's picture, which each season and movie has of its own */
const findOwn = (kitsuId: number) =>
  load(`kitsu:${kitsuId}`, async () => {
    const response = await fetch(
      `https://kitsu.io/api/edge/anime/${kitsuId}?fields[anime]=coverImage`,
      { signal: AbortSignal.timeout(TIMEOUT) },
    );
    if (response.status === 404) return '';
    if (!response.ok) throw new Error(`Kitsu answered ${response.status}`);
    const { data } = await response.json();
    return (data?.attributes?.coverImage?.original as string) ?? '';
  });

/**
 * The wide pictures of an anime, best first. TheTVDB's are the series', so a
 * later season or a movie shows its own before them. Kitsu's comes first as it
 * is the largest, although the anime's page may show another scene. Never
 * rejects.
 */
export async function widePictures(art: Artwork, bannerURL?: string) {
  const filled = (urls: (string | undefined)[]) =>
    urls.filter((url): url is string => !!url);
  if (!art.shared) return filled([art.fanart, bannerURL]);
  try {
    const own = art.kitsuId ? await findOwn(art.kitsuId) : '';
    return filled([own, bannerURL, art.fanart]);
  } catch (error) {
    console.error(error);
    return markIncomplete(filled([bannerURL, art.fanart]));
  }
}

/** What stands for a name that isn't known */
const NO_NAME = /^(?:Episode \d+|TB[AD]|Untitled)$/i;

/** Names of episodes by number: AniList's, and ani.zip's where it has none */
export const namesFrom = (
  { episodes = {} }: Artwork,
  aniList: Record<string, string> = {},
) =>
  Object.fromEntries(
    [
      ...Object.entries(episodes).map(([number, { name }]) => [number, name]),
      ...Object.entries(aniList),
    ].flatMap(([number, name]) =>
      name && !NO_NAME.test(name) ? [[number, name.replace(/`/g, "'")]] : [],
    ),
  );
