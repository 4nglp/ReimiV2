import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { say } from './ui/Toast';
import { readNext } from '../lib/continue';
import {
  LeftOff,
  chapterAfter,
  findLeftOff,
  nextChapter,
} from '../lib/leftOff';
import { load, useLoad } from '../lib/load';
import { chapterNumber } from '../lib/marks';
import { progress } from '../lib/store';
import { ENGLISH_MANGA, findRelated } from '../sources/findRelated';
import { mangaSources } from '../sources/manga';
import { ChapterLink, Opening } from '../types';

const numberOf = ({ title }: Pick<ChapterLink, 'title'>) =>
  parseFloat(chapterNumber({ title }) ?? '') || 0;

/** Where the manga goes on from there, or from where one is in it already */
async function chapterToOpen(manga: string, end: LeftOff) {
  const details = await load(`details:${ENGLISH_MANGA}/${manga}`, () =>
    mangaSources[ENGLISH_MANGA].details(manga),
  );
  const saved = progress.get()[`${ENGLISH_MANGA}/${manga}`];
  const going = saved && readNext(saved);
  const next = chapterAfter(details.chapters, numberOf, end);
  const further =
    going && numberOf({ title: going.chapterTitle }) > end.chapter;
  return { details, path: further ? going.chapterPath : next?.path };
}

/** Goes from an anime on to its manga, at the chapter it ends at */
export default function useReadOn(
  /** Of the anime on AniList; without it nothing is looked up */
  id: number | undefined,
  /** How many episodes the site has of it */
  count: number,
) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { data } = useLoad(id ? `left off:${id}/${count}` : null, async () => ({
    end: await findLeftOff(id!, count),
  }));
  const end = data?.end ?? null;

  /** `replace` is for the player, which one doesn't go back to */
  const open = async (replace = false) => {
    if (!end || busy) return;
    const { manga } = end;
    const name = mangaSources[ENGLISH_MANGA].name;
    setBusy(true);
    try {
      const { to } = await findRelated(ENGLISH_MANGA, manga);
      if (!to) {
        say(`${name} doesn’t have ${manga.english || manga.romaji}`);
        return;
      }
      const [, , , path] = to.split('/');
      const { details, path: chapter } = await chapterToOpen(path, end);
      if (!chapter) {
        navigate(to, { replace });
        say(`${name} doesn’t have chapter ${nextChapter(end)}`);
        return;
      }
      navigate(
        `/${ENGLISH_MANGA}/read/${path}/${encodeURIComponent(chapter)}`,
        {
          replace,
          state: {
            title: details.title,
            coverURL: details.posterURL,
          } satisfies Opening,
        },
      );
    } catch (error) {
      console.error(error);
      say(`${name} can’t be reached right now`);
    } finally {
      setBusy(false);
    }
  };
  return { end, busy, open };
}
