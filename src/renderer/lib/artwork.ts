import { TIMEOUT } from './anilist';
import { load } from './load';

/** Large pictures for an anime, from TheTVDB through ani.zip */
export type Artwork = {
  /** 1920 wide */
  fanart?: string;
  /** The title as it is drawn, on a transparent background */
  logo?: string;
  /** What is known of each episode, by number */
  episodes?: Record<string, { name?: string; pictureURL?: string }>;
};

type Answer = {
  images?: { coverType: string; url: string }[];
  episodes?: Record<string, { title?: { en?: string }; image?: string }>;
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
    const { images = [], episodes = {} } = (await response.json()) as Answer;
    const find = (type: string) =>
      images.find(({ coverType }) => coverType === type)?.url;
    const logo = find('Clearlogo');
    return {
      fanart: find('Fanart'),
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
