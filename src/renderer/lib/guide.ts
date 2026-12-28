import createSignal from './signal';
import { invited } from './store';

/* What the guide consists of, and which tour is on. The words are in
   `components/guide/tours.ts`, what plays them in `Tour.tsx`. */

export type Step = {
  /** The page it is on; without one it stays where it is */
  to?: string | (() => string);
  /** The page of a title: one from the library, or a new one of a source */
  open?: 'anime' | 'manga' | 'new';
  /** Pressed first if what it is about isn't there yet, to open a form */
  press?: string;
  /** Or clicked with the right button */
  menu?: string;
  /**
   * What it is about: the name in a `data-tour`, or a selector when it has an
   * address or an id of its own. The first that can be seen counts.
   */
  at: string;
  title: string;
  text: string;
};

export type PageKind =
  | 'library'
  | 'category'
  | 'source'
  | 'anime'
  | 'manga'
  | 'calendar'
  | 'people'
  | 'person'
  | 'chat'
  | 'profile'
  | 'downloads'
  | 'settings'
  | 'search'
  | 'reader'
  | 'player'
  | 'none';

export type HowTo = {
  id: string;
  title: string;
  group: string;
  /** Other words to find it by */
  words: string;
  /** Kinds of pages it is offered on */
  pages: PageKind[];
  /** Left out where it could do nothing */
  when?: () => boolean;
  steps: Step[];
};

const OWN: Record<string, PageKind> = {
  '': 'library',
  favorites: 'library',
  category: 'category',
  calendar: 'calendar',
  chat: 'chat',
  profile: 'profile',
  downloads: 'downloads',
  settings: 'settings',
  search: 'search',
  es: 'player',
  year: 'none',
  testing: 'none',
};

/** What kind of page an address is */
export function pageKind(pathname: string): PageKind {
  const [, first = '', kind = ''] = pathname.split('/');
  if (first === 'people') return kind ? 'person' : 'people';
  if (first in OWN) return OWN[first];
  if (!kind) return 'source';
  if (kind === 'search') return 'search';
  if (kind === 'manga') return 'manga';
  if (kind === 'read') return 'reader';
  if (['animes', 'seasons', 'movies'].includes(kind)) return 'anime';
  return 'none';
}

export type Playing = { id: string; steps: Step[] };

/** The tour that is on, over everything else */
export const touring = createSignal<Playing | null>(null);

/** Whether what the ? opens is open */
export const helping = createSignal(false);

export function startTour(id: string, steps: Step[]) {
  helping.set(false);
  // Whoever starts one needs no invitation any more.
  if (invited.get()) invited.set(false);
  if (steps.length) touring.set({ id, steps });
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}+]+/gu, ' ')
    .trim();

/** Those with every word that was typed, in what they say or are also called */
export function findHowTos(all: HowTo[], query: string) {
  const typed = plain(query).split(' ').filter(Boolean);
  return all.filter(({ title, group, words, steps }) => {
    const said = ` ${plain([title, group, words, ...steps.map((one) => one.title)].join(' '))}`;
    return typed.every((word) => said.includes(` ${word}`));
  });
}

/* Finding what a step is about */

const selectorOf = (at: string) =>
  /^[\w-]+$/.test(at) ? `[data-tour="${at}"]` : at;

function canBeSeen(el: Element, shown: boolean) {
  const { width, height } = el.getBoundingClientRect();
  return (
    width > 0 &&
    height > 0 &&
    !el.closest('[aria-hidden="true"], [data-guide]') &&
    // Not in the tests' browser
    (el.checkVisibility?.({
      opacityProperty: shown,
      visibilityProperty: true,
    }) ??
      true)
  );
}

/** `shown` leaves out what only appears once it is pointed at */
export const findTarget = (at: string, shown = true) =>
  [...document.querySelectorAll<HTMLElement>(selectorOf(at))].find((el) =>
    canBeSeen(el, shown),
  );

/** Of the tour of a page only what is there, so it doesn't count the others */
export const stepsHere = (steps: Step[]) =>
  steps.filter(
    ({ at, to, press, menu }) =>
      to || [at, press, menu].some((name) => name && findTarget(name, false)),
  );

/* Where the bubble goes */

export type Box = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };

const GAP = 14;
const MARGIN = 16;

const WIDTH = 340;
const MIN_WIDTH = 250;
/** About as high as one gets */
const HEIGHT = 230;

/** Narrower where it only fits beside a large form */
export function bubbleWidth(target: Box, room: Size) {
  const below = room.height - target.y - target.height;
  if (Math.max(target.y, below) >= HEIGHT + GAP + MARGIN) return WIDTH;
  const right = room.width - target.x - target.width;
  const beside = Math.max(target.x, right) - GAP - MARGIN;
  return beside >= MIN_WIDTH ? Math.min(WIDTH, beside) : WIDTH;
}

const within = (at: number, size: number, room: number) =>
  Math.max(MARGIN, Math.min(at, room - size - MARGIN));

/**
 * Beside what it explains and inside the window. Where that takes up nearly all
 * of it, the bubble lies in its corner, which hides the least.
 */
export function placeBubble(target: Box, bubble: Size, room: Size) {
  const { x, y, width, height } = target;
  const across = within(
    x + width / 2 - bubble.width / 2,
    bubble.width,
    room.width,
  );
  const along = within(
    y + height / 2 - bubble.height / 2,
    bubble.height,
    room.height,
  );
  const right = x + width + GAP;
  const below = y + height + GAP;
  const left = x - GAP - bubble.width;
  const above = y - GAP - bubble.height;
  if (below + bubble.height + MARGIN <= room.height)
    return { x: across, y: below };
  if (right + bubble.width + MARGIN <= room.width)
    return { x: right, y: along };
  if (above >= MARGIN) return { x: across, y: above };
  if (left >= MARGIN) return { x: left, y: along };
  return {
    x: room.width - bubble.width - MARGIN,
    y: room.height - bubble.height - MARGIN,
  };
}
