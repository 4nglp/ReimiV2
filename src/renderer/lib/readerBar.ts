import { Prefs } from './store';

/* Where the readers' progress bar is, and which way it fills */

export type BarAt = Prefs['barAt'];
/** Where it goes to from its beginning */
export type Flow = 'right' | 'left' | 'down' | 'up';

type Chosen = Pick<Prefs, 'barAt' | 'barAcross' | 'barDown'>;

const PLACES: BarAt[] = ['bottom', 'top', 'left', 'right', 'hidden'];

/** What is saved may come from a file or a newer version. */
export const placeOf = ({ barAt }: Pick<Prefs, 'barAt'>): BarAt =>
  PLACES.includes(barAt) ? barAt : 'bottom';

export const isUpright = (at: BarAt) => at === 'left' || at === 'right';

/** Unless one was chosen, it goes the way the pages do. */
export function flowOf(chosen: Chosen, forward: Prefs['forward']): Flow {
  if (isUpright(placeOf(chosen)))
    return chosen.barDown === 'up' ? 'up' : 'down';
  if (chosen.barAcross === 'left' || chosen.barAcross === 'right')
    return chosen.barAcross;
  return forward;
}

/** Which page is at a point of the bar */
export function pageAlong(
  flow: Flow,
  point: { x: number; y: number },
  box: { left: number; top: number; width: number; height: number },
  total: number,
) {
  const upright = flow === 'down' || flow === 'up';
  const from = upright
    ? (point.y - box.top) / box.height
    : (point.x - box.left) / box.width;
  const along = flow === 'left' || flow === 'up' ? 1 - from : from;
  return Math.min(total, Math.max(1, Math.ceil(along * total)));
}

/** The room it leaves for the page, which it never covers */
export const AREA: Record<BarAt, string> = {
  bottom: 'inset-x-0 bottom-6 top-0',
  top: 'inset-x-0 bottom-0 top-6',
  left: 'inset-y-0 left-10 right-0',
  right: 'inset-y-0 left-0 right-10',
  hidden: 'inset-0',
};

/** How the parts of a line follow each other */
export const DIRECTION: Record<Flow, string> = {
  right: 'flex-row',
  left: 'flex-row-reverse',
  down: 'flex-col',
  up: 'flex-col-reverse',
};
