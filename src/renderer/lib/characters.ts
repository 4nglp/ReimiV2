import { askAniList } from './anilist';

export type Character = { url: string; name: string; from: string };

type Answer = {
  Page: {
    characters: {
      name: { full: string };
      image: { large: string | null };
      media: { nodes: { title: { romaji: string; english: string | null } }[] };
    }[];
  };
};

/** Characters called that, or without a name those most people love */
export async function findCharacters(name: string): Promise<Character[]> {
  const { Page } = await askAniList<Answer>(
    `query ($name: String, $sort: [CharacterSort]) {
      Page(perPage: 24) {
        characters(search: $name, sort: $sort) {
          name { full }
          image { large }
          media(perPage: 1, sort: POPULARITY_DESC) {
            nodes { title { romaji english } }
          }
        }
      }
    }`,
    name
      ? { name, sort: ['SEARCH_MATCH', 'FAVOURITES_DESC'] }
      : { sort: ['FAVOURITES_DESC'] },
  );
  return Page.characters.flatMap(({ name: { full }, image, media }) => {
    // The picture of those who have none
    if (!image.large || image.large.includes('/default')) return [];
    const title = media.nodes[0]?.title;
    return {
      url: image.large,
      name: full,
      from: title?.english ?? title?.romaji ?? '',
    };
  });
}
