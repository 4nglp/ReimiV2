import { ChapterRow, chapterLists } from './store';

/* The pages of long chapter lists that are full, kept for the next time */

const MAX_KEPT = 10;
/** In all, so there is room left for everything else that is saved */
const MAX_ROWS = 12000;

export default function keepPages(
  name: string,
  at: number,
  pages: ChapterRow[][],
) {
  let rows = 0;
  const all = Object.entries(chapterLists.get()).filter(
    ([other]) => other !== name,
  );
  const next = [[name, { at, pages }] as const, ...all]
    .slice(0, MAX_KEPT)
    .filter(([, kept]) => {
      rows += kept.pages.flat().length;
      return rows <= MAX_ROWS;
    });
  try {
    chapterLists.set(Object.fromEntries(next));
  } catch (error) {
    // No room; they are asked for again next time.
    console.error(error);
  }
}
