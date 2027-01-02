import { sayUndo } from '../components/ui/Toast';
import { isNovel } from '../sources/manga';
import type { AnimeSeason } from '../sources/anime';
import type { MangaDetails } from '../types';
import { askAniList } from './anilist';
import { load, peek } from './load';
import { Undo, markChapters, markEpisodes } from './marks';
import { removeFromHistory, removedKeys } from './past';
import { asUser } from './profile';
import {
  account,
  caught,
  hideProgress,
  prefs,
  progress,
  watching,
} from './store';
import {
  chapterLabel,
  episodeLabel,
  episodeNumber,
  safeDecode,
  splitChapterTitle,
} from './text';

/**
 * The other way around from `tracking`: what was read or watched elsewhere,
 * or here on another site, is marked here too, up to where AniList says one
 * is. It only ever adds marks, and takes each step there once, so what is
 * unmarked here stays so.
 */

type Kind = 'ANIME' | 'MANGA';
/** A title on the account's list */
export type There = {
  id: number;
  malId: number | null;
  status: string;
  progress: number;
  /** Episodes or chapters, once that is known */
  total: number | null;
};
type Item = { path: string; title: string; number: number };

export const chapterItems = ({ chapters }: Pick<MangaDetails, 'chapters'>) =>
  chapters
    .map(({ title, path }) => ({
      title,
      path: safeDecode(path),
      number: parseFloat(splitChapterTitle(title).number),
    }))
    .reverse();

export const episodeItems = ({ eps }: Pick<AnimeSeason, 'eps'>) =>
  eps.map(({ title, path }) => ({
    title,
    path: safeDecode(path),
    number: parseFloat(episodeNumber(episodeLabel(title))),
  }));

const numbersOf = (items: Item[]) =>
  items.map(({ number }) => number).filter((number) => !Number.isNaN(number));

/**
 * The number here of the last one finished there: the opposite of `divide`,
 * with the same seasons in parts or numbered on from the one before.
 */
export function placeOf(items: Item[], list: There[], manga = false) {
  const numbers = numbersOf(items);
  if (!numbers.length || !list.length) return 0;
  const newest = Math.max(...numbers);
  if (list.every(({ status }) => status === 'COMPLETED')) return newest;
  if (manga) return Math.min(list[0].progress, newest);

  let done = 0;
  for (let i = 0; i < list.length; i += 1) {
    const { progress: seen, total, status } = list[i];
    const whole = status === 'COMPLETED' && total ? total : seen;
    done += whole;
    if (!total || whole < total) break;
  }
  const first = Math.min(...numbers);
  const total = list.reduce((sum, item) => sum + (item.total ?? Infinity), 0);
  const numberedOn = first > 1 && (newest > total || total === Infinity);
  return Math.min(done && numberedOn ? first - 1 + done : done, newest);
}

/** All up to that number, with the specials in between */
export function upTo(items: Item[], number: number) {
  const after = items.findIndex((item) => item.number > number);
  return after === -1 ? items : items.slice(0, after);
}

/** Those to mark; none when one is as far here, whatever was left out */
export function missing(items: Item[], done: string[], place: number) {
  const has = new Set(done);
  const furthest = Math.max(
    0,
    ...numbersOf(items.filter(({ path }) => has.has(path))),
  );
  return place > furthest
    ? upTo(items, place).filter(({ path }) => !has.has(path))
    : [];
}

/* What was taken from there already */

const nameOf = (key: string, id: number) => `${key} ${id}`;

/** Also for what is sent from here, which needn't come back */
export function setCaught(key: string, id: number, place: number) {
  const name = nameOf(key, id);
  if (place <= (caught.get()[name] ?? 0)) return;
  caught.update((all) => ({ ...all, [name]: place }));
}

/* The account's list */

const listKey = (user: number, kind: Kind) => `anilist list:${user}/${kind}`;

/** All of it at once, as asking for each title would soon be too much */
const getList = (user: { id: number; token: string }, kind: Kind) =>
  load(listKey(user.id, kind), () =>
    asUser(async () => {
      const { MediaListCollection } = await askAniList<{
        MediaListCollection: {
          lists: {
            entries: {
              status: string;
              progress: number | null;
              media: {
                id: number;
                idMal: number | null;
                episodes: number | null;
                chapters: number | null;
              };
            }[];
          }[];
        };
      }>(
        `query ($user: Int, $type: MediaType) { MediaListCollection(userId: $user, type: $type) {
          lists { entries { status progress media { id idMal episodes chapters } } } } }`,
        { user: user.id, type: kind },
        user.token,
      );
      // One can be in several lists.
      return new Map<number, There>(
        MediaListCollection.lists.flatMap(({ entries }) =>
          entries.map(({ status, progress: seen, media }) => [
            media.id,
            {
              id: media.id,
              malId: media.idMal,
              status,
              progress: seen ?? 0,
              total: media.episodes ?? media.chapters,
            },
          ]),
        ),
      );
    }),
  );

/** Keeps the list right after something was sent */
export function learn(user: number, kind: Kind, there: There) {
  peek<Map<number, There>>(listKey(user, kind))?.set(there.id, there);
}

/* Taking it over */

const active = () => {
  const user = account.get();
  return user && !user.expired && prefs.get().catchUp ? user : null;
};

async function take(
  key: string,
  kind: Kind,
  number: number,
  items: Item[],
  getDone: () => string[],
  mark: (paths: string[]) => Undo,
  title: string,
  quiet: boolean,
) {
  const user = active();
  if (!user || !items.length) return;
  const all = [...(await getList(user, kind)).values()];
  // Someone else may have logged in by now, or have turned it off.
  if (active()?.id !== user.id) return;
  const list = all
    .filter(({ id, malId }) => (kind === 'MANGA' ? id : malId) === number)
    .sort((a, b) => a.id - b.id);
  const place = placeOf(items, list, kind === 'MANGA');
  if (place <= (caught.get()[nameOf(key, number)] ?? 0)) return;
  setCaught(key, number, place);
  const picked = missing(items, getDone(), place);
  if (!picked.length) return;
  // AniList being further is no reason for it to be in the history again.
  const wasRemoved = removedKeys().has(key);
  const undo = mark(picked.map(({ path }) => path));
  if (wasRemoved) removeFromHistory(key);
  if (quiet) return;
  const last = [...picked].reverse().find((item) => item.number > 0);
  const label = kind === 'MANGA' ? chapterLabel : episodeLabel;
  sayUndo(
    `${title}: marked up to ${label((last ?? picked[picked.length - 1]).title)}, as on AniList`,
    undo,
  );
}

/** Never in the way: without an answer nothing is marked. */
const quietly = (work: Promise<void>) =>
  work.catch((error) => console.error(error));

/** `quiet`: without saying so, when many are taken over */
export async function catchUpManga(
  key: string,
  details: MangaDetails,
  quiet = false,
) {
  // Those lead to the manga there, whose chapters are others.
  if (!details.anilistId || isNovel(key)) return;
  const id = details.anilistId;
  await quietly(
    take(
      key,
      'MANGA',
      id,
      chapterItems(details),
      () => progress.get()[key]?.read ?? [],
      (paths) => {
        const known = !!progress.get()[key];
        const { undo } = markChapters(key, details, paths, true);
        // Finished long ago, so there is nothing to continue.
        const { read, ended } = progress.get()[key];
        if (!known && ended && read.length >= ended) hideProgress(key);
        return undo;
      },
      details.title,
      quiet,
    ),
  );
}

export async function catchUpAnime(
  key: string,
  season: AnimeSeason,
  quiet = false,
) {
  // Movies are matched by name, and are watched here or not.
  if (!season.malId || /(^|\/)movies\//.test(key)) return;
  await quietly(
    take(
      key,
      'ANIME',
      season.malId,
      episodeItems(season),
      () => watching.get()[key]?.watched ?? [],
      (paths) => markEpisodes(key, season, paths, true).undo,
      season.title,
      quiet,
    ),
  );
}
