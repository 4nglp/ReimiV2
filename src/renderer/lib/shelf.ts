/** Between two of them */
const GAP = 8;
/** As wide as a cover this high */
const COVER = 2 / 3;
/** The open one is at least this wide, or less when there are many */
const ROOM = 560;
const LITTLE_ROOM = 440;
/** Still wide enough for a name on its side */
const MIN_SPINE = 52;

export type Shelf = {
  open: number;
  spine: number;
  /** More than there is room for, when even the narrowest don't fit */
  total: number;
};

/** How wide the open one is, and the spines of the others */
export function fitShelf(width: number, height: number, count: number): Shelf {
  const others = count - 1;
  if (others < 1) return { open: width, spine: 0, total: width };
  const left = width - others * GAP;
  const spineFor = (open: number) => (left - open) / others;
  const widest = Math.floor(height * COVER);
  const spine = Math.max(
    MIN_SPINE,
    Math.min(widest, spineFor(ROOM)),
    // Rather a narrower open one than spines that can't be read
    Math.min(MIN_SPINE * 1.25, spineFor(LITTLE_ROOM)),
  );
  const open = Math.max(LITTLE_ROOM, left - spine * others);
  return { open, spine, total: open + others * (spine + GAP) };
}

const THIN = 40;
const THICK = 60;

/**
 * The same for the titles in one. These lie on each other without gaps, and a
 * spine is as much as looks out from under the next. The ones that don't fit
 * leave the last place to say how many they are.
 */
export function fitBooks(width: number, height: number, count: number) {
  const open = Math.round(height * COVER);
  const places = 1 + Math.max(0, Math.floor((width - open) / THIN));
  const used = Math.min(count, places);
  const spine =
    used > 1
      ? Math.min(THICK, Math.max(THIN, (width - open) / (used - 1)))
      : THIN;
  return { open, spine, shown: count > places ? places - 1 : count };
}

/**
 * Where each one starts. Opening a spine leaves it under the pointer,
 * whichever side the open one was on.
 */
export const placeOf = (
  { open, spine }: Pick<Shelf, 'open' | 'spine'>,
  index: number,
  at: number,
) => index * (spine + GAP) + (index > at ? open - spine : 0);
