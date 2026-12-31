import { FocusEvent, MouseEvent, useState } from 'react';
import { touring } from '../../lib/guide';
import { placeOf } from '../../lib/readerBar';
import { prefs } from '../../lib/store';
import useIdleCursor from '../../lib/idleCursor';
import { safeDecode } from '../../lib/text';
import { ChapterLink, MangaDetails } from '../../types';

/* What the readers of pages and of text have in common */

export type ReaderProps = {
  source: string;
  manga: string;
  path: string;
  title: string;
  details?: MangaDetails;
  isFullscreen: boolean;
  onFullscreen: () => void;
  onOpen: (path: string) => void;
  onLeave: () => void;
  onDetails: () => void;
};

/**
 * The edge of the screen the pointer is at, which is where controls show; at
 * the `side` there is only the progress bar, if it was put there.
 */
type Edge = 'top' | 'bottom' | 'side' | null;

/** Close to an edge opens it; it then stays until the pointer is well clear. */
function edgeAt(
  { x, y }: { x: number; y: number },
  open: Edge,
  side: 'left' | 'right' | null,
): Edge {
  const across = side === 'left' ? x : window.innerWidth - x;
  if (side && across < (open === 'side' ? 64 : 40)) return 'side';
  if (y < (open === 'top' ? 88 : 48)) return 'top';
  if (y > window.innerHeight - (open === 'bottom' ? 104 : 40)) return 'bottom';
  return null;
}

/**
 * `held` keeps the bottom ones, while something they opened is there; `listing`
 * is whether the list of chapters is open.
 */
export default function useControls(held: boolean, listing: boolean) {
  const [pointed, setPointed] = useState<Edge>(null);
  const [focused, setFocused] = useState<Edge>(null);
  const at = placeOf(prefs.use());
  const side = at === 'left' || at === 'right' ? at : null;
  /** The edge that lights the progress bar */
  const barEdge = side ? 'side' : (at as 'top' | 'bottom' | 'hidden');
  const cursor = useIdleCursor(held || listing);

  const onMouseMove = (e: MouseEvent) => {
    // Dragging a page or the bar past an edge changes nothing.
    if (!e.buttons)
      setPointed(edgeAt({ x: e.clientX, y: e.clientY }, pointed, side));
  };
  /** Controls reached with the keyboard show themselves too */
  const reveal = (edge: Edge) => ({
    onFocus: (e: FocusEvent) =>
      setFocused(e.target.matches(':focus-visible') ? edge : null),
    onBlur: () => setFocused(null),
  });
  const top = pointed === 'top' || focused === 'top';
  // The guide points at them.
  const shown = !!touring.use();
  const bottom = pointed === 'bottom' || focused === 'bottom' || held || shown;
  const bar = pointed === barEdge || focused === barEdge || held || shown;
  return {
    at,
    bar,
    /** Reached with the keyboard, the bar shows what is at its edge too */
    revealBar: reveal(barEdge === 'hidden' ? null : barEdge),
    top,
    bottom,
    cursor,
    reveal,
    onMouseMove,
    onMouseLeave: () => setPointed(null),
  };
}

/** The pages behind can be clicked everywhere but on the controls. */
export const barClass = (visible: boolean) =>
  `pointer-events-none absolute inset-x-0 flex items-center transition-opacity duration-200 ${visible ? '[&>*]:pointer-events-auto' : 'opacity-0'}`;

/** The list is newest first. */
export function neighbours(chapters: ChapterLink[] | undefined, path: string) {
  const index = chapters?.findIndex((c) => safeDecode(c.path) === path) ?? -1;
  if (!chapters || index < 0) return {};
  return {
    current: chapters[index],
    next: chapters[index - 1] as ChapterLink | undefined,
    previous: chapters[index + 1] as ChapterLink | undefined,
  };
}
