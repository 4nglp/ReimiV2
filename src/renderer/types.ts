export type Entry = {
  ext: string;
  title: string;
  path: string;
  posterURL: string;
};
export type Chapter = {
  title: string;
  path: string;
  pages: string[];
  date?: string;
  nextChapterPath?: string;
  prevChapterPath?: string;
};
export type mangaDetails = {
  ext: string;
  title: string;
  description: string;
  genres: string[];
  author: string;
  artist: string;
  pubYear: string;
  posterURL: string;
  chapters: Chapter[];
  altTitle?: string;
  status?: string;
};
export type Results = {
  title: string;
  path: string;
  posterURL: string;
};

/** What the manga screens work with, whichever source it came from. */
export type ChapterLink = { title: string; path: string; date?: string };
export type MangaEntry = {
  title: string;
  path: string;
  posterUrl: string;
  chapters?: ChapterLink[];
  author?: string;
  status?: string;
  description?: string;
  type?: string;
  /* Only on the ones a site puts forward */
  bannerURL?: string;
  largeCoverURL?: string;
  genres?: string[];
  score?: string;
  pubYear?: string;
  /** The anime made from it, by its number on MyAnimeList */
  animeId?: number;
  /** Only where the source knows it itself */
  anilistId?: number;
  /** Or else what a novel may be called there */
  names?: string[];
};
export type MangaInfo = {
  title: string;
  posterURL: string;
  /** Wide artwork for the top of the details page */
  bannerURL?: string;
  description: string;
  genres: string[];
  altTitle?: string;
  author?: string;
  artist?: string;
  status?: string;
  pubYear?: string;
  type?: string;
  score?: string;
  /** How many the original has, to compare with what the source lists */
  totalChapters?: string;
  /** Its number on AniList */
  anilistId?: number;
  /** What a novel may be called there, if its number isn't known */
  names?: string[];
  /** Its page there, or that of the manga or anime a novel became */
  anilistURL?: string;
  /** Around 1000 pixels wide, where the site has it */
  largeCoverURL?: string;
  /** The anime made from it, by its number on MyAnimeList */
  animeId?: number;
};
export type MangaDetails = MangaInfo & { chapters: ChapterLink[] };
export type ChapterPages = {
  title: string;
  pages: string[];
  /** The paragraphs of a novel, which has no pages */
  text?: string[];
};

/**
 * What a link to the player or the reader brings along (as router state), so
 * the loading screen has the cover at once
 */
export type Opening = {
  title: string;
  coverURL?: string;
  /** Stands in for a cover that isn't known yet */
  pictureURL?: string;
  /** The episode's own name */
  name?: string;
  /** The page of its series, whose poster may have been changed */
  series?: string;
};

/** What is said, as text over the video */
export type Subtitle = {
  /** "English (US) (CC)" */
  name: string;
  /** "en", "es-419" */
  language: string;
  url: string;
  /** Only what is written in the picture, for those who follow the words */
  signs: boolean;
};

/** A title as AniList has it */
export type Title = {
  id: number;
  type: 'ANIME' | 'MANGA';
  romaji: string;
  name: string;
  /** What else it is called */
  synonyms: string[];
  coverURL: string;
  /** "TV, 2009" */
  note: string;
  /** Episodes or chapters; 0 while it isn't known */
  total: number;
};
