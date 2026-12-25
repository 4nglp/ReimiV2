import { Subtitle } from '../../types';

export type Episode = {
  ext: string;
  title: string;
  path: string;
  coverURL: string;
  season: string;
  episode: string;
};
export type EpisodeDetails = {
  type: string;
  post: string;
  nume: string;
  src: string;
};
export type WatchDetails = {
  epTitle: string;
  prevEp: string;
  nextEp: string;
  seasons: string;
};
export type EpisodesList = {
  title: string;
  path: string;
};
export type Server = {
  nume: string;
  name: string;
};
export type SearchResults = {
  title: string;
  path: string;
  posterURL: string;
  releaseYear: string;
  type: string;
  rating: string;
};
export type EpisodeControls = {
  epTitle: string;
  posterURL: string;
  previousEp: string;
  backToDetails: string;
  nextEp: string;
};
export type Season = {
  title: string;
  posterURL: string;
  status: string;
  path: string;
};
export type AnimesDetails = {
  title: string;
  posterURL: string;
  bannerURL: string;
  genres: string[];
  description: string;
  type: string;
  seasons: Season[];
  seasonsNumber: string;
  eps: string;
};
export type Copy = {
  /** "Mp4upload 1080p" */
  label: string;
  host: string;
  /** Opens in the host's own player instead of ours */
  embed: boolean;
  /** The page holding its embed; stops working after a while */
  page: string;
  /** `page` is the embed itself */
  direct?: boolean;
  /** Where they aren't part of the picture */
  subtitles?: Subtitle[];
};
export type Movie = {
  title: string;
  /** Usually the English one */
  altTitle: string;
  posterURL: string;
  bannerURL: string;
  description: string;
  genres: string[];
};
export type M = {
  type: string;
  post: string;
  nume: string;
  src: string;
};
export type Ep = {
  title: string;
  coverURL: string;
  path: string;
};
export type SeasonDetails = {
  title: string;
  /** Its number on MyAnimeList */
  malId: number | null;
  /** Path of the anime it belongs to */
  series: string;
  posterURL: string;
  bannerURL: string;
  genres: string[];
  description: string;
  status: string;
  eps: Ep[];
};
