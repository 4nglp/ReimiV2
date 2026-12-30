import { useMemo, useState } from 'react';
import { useDrawnPages } from './barePages';
import { readNext } from './continue';
import { LoadedPage, useChapterImages } from './chapterImages';
import { useLoad } from './load';
import { PAUSE } from './novelText';
import { Progress, prefs, progress } from './store';
import { chapterLabel, safeDecode } from './text';
import { mangaSources } from '../sources/manga';
import { ChapterLink, ChapterPages } from '../types';

/*
 * After a long time away, what one read last is shown again before a chapter
 * opens: the pages before the place it goes on from, which are often those of
 * the chapter before.
 */

const AWAY = 14 * 24 * 60 * 60_000;
export const PAGES = 3;
/** Some more than are shown, as the last ones may be empty or credits */
const TO_LOOK_AT = 5;
/** Strips are cut into many pieces: this much of them, but not too many */
const OF_A_STRIP = 0.12;
const MOST_PIECES = 14;
export const PARAGRAPHS = 6;

/** The page it goes on from (0 at its start), or `null` if there is no need */
export function placeAfterBreak(
  item: Progress | undefined,
  path: string,
  now: number,
): number | null {
  if (!item || now - item.updatedAt < AWAY) return null;
  const { chapterPath, page, caughtUp } = readNext(item);
  // Another chapter was chosen, or this one is read again.
  return chapterPath === path && !caughtUp ? page : null;
}

/** The last `count` before `page`; of all of them without one */
export function lastBefore<T>(all: T[], count: number, page?: number): T[] {
  const end = page === undefined ? all.length : page - 1;
  return all.slice(Math.max(0, end - count), end);
}

export const pagesOf = (total: number, strip: boolean) =>
  strip
    ? Math.min(MOST_PIECES, Math.max(TO_LOOK_AT, Math.ceil(total * OF_A_STRIP)))
    : TO_LOOK_AT;

export type Recap = {
  /** The chapter it is from */
  label: string;
  /** Nothing yet while they load */
  pages?: LoadedPage[];
  /** They belong under each other */
  strip: boolean;
  text?: string[];
};

/** `null` when there is nothing to show, or no more */
export default function useRecap({
  source,
  manga,
  path,
  title,
  chapter,
  loaded,
  strip,
  previous,
  settled,
}: {
  source: string;
  manga: string;
  path: string;
  title: string;
  chapter?: ChapterPages;
  /** The pages of `chapter`, once they are here */
  loaded?: LoadedPage[];
  /** Whether the title is read as one */
  strip: boolean;
  previous?: ChapterLink;
  /** Whether it is known which chapter comes before */
  settled: boolean;
}): { recap: Recap | null; endRecap: () => void } {
  const id = `${source}/${manga}`;
  // Reading changes when it was read last, so that is looked at once.
  const [asked, setAsked] = useState(() => {
    const page = prefs.get().recap
      ? placeAfterBreak(progress.get()[id], path, Date.now())
      : null;
    return page === null ? null : { path, page };
  });
  const on = asked?.path === path && !!mangaSources[source];
  const page = asked?.page ?? 0;

  // Far enough in, this chapter has them itself.
  const own =
    !!chapter &&
    page > (chapter.text ? PARAGRAPHS : pagesOf(chapter.pages.length, strip));
  const before = previous && safeDecode(previous.path);
  const wanted = on && !!chapter && !own && !!before;
  const last = useLoad(wanted ? `chapter:${id}/${before}` : null, () =>
    mangaSources[source].chapter(manga, before!),
  );
  const from = own ? chapter : last.data;
  const urls = useMemo(() => {
    if (!last.data || last.data.text) return undefined;
    const { pages } = last.data;
    return lastBefore(pages, pagesOf(pages.length, strip));
  }, [last.data, strip]);
  const images = useChapterImages(
    `recap:${id}/${path}/${urls?.length}`,
    wanted ? urls : undefined,
  );
  const here =
    on && own && loaded
      ? lastBefore(loaded, pagesOf(loaded.length, strip), page)
      : images.pages;
  const drawn = useDrawnPages(on ? here : undefined);

  const endRecap = () => setAsked(null);
  const nothing = { recap: null, endRecap };
  if (!on) return nothing;
  if (chapter && !own && ((settled && !before) || last.error)) return nothing;

  const label = chapterLabel(own ? title : (previous?.title ?? ''));
  if (from?.text) {
    const text = lastBefore(
      from.text.filter((paragraph) => paragraph !== PAUSE),
      PARAGRAPHS,
      own ? page : undefined,
    );
    return text.length
      ? { recap: { label, text, strip: false }, endRecap }
      : nothing;
  }
  const whole = drawn?.filter(({ failed }) => !failed);
  const pages = strip ? whole : whole?.slice(-PAGES);
  if (images.missing || pages?.length === 0 || (from && !from.pages.length)) {
    return nothing;
  }
  return { recap: { label, pages, strip }, endRecap };
}
