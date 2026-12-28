import createSignal from './signal';
import { Opening } from '../types';

/** What the player needs to know of an episode or a movie */
export type Playing = { t: string; movie: boolean; opening: Opening | null };

/** What goes on in the corner while one looks around */
export const mini = createSignal<Playing | null>(null);

export type Place = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** The corner that is nearest to a point in a space of that size */
export const nearest = (
  x: number,
  y: number,
  width: number,
  height: number,
): Place =>
  `${y < height / 2 ? 'top' : 'bottom'}-${x < width / 2 ? 'left' : 'right'}`;

/** Where it was dragged to, for the next time too */
export const place = createSignal<Place>('bottom-right');
