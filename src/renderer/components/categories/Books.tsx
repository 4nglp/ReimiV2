import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { useCovers } from '../../lib/continue';
import { online, opensOffline } from '../../lib/online';
import { fitBooks } from '../../lib/shelf';
import { SeriesItem } from '../../lib/store';

const HEIGHT = 300;
/** Not downloaded, while there is no connection */
const AWAY = '[&>img]:brightness-[0.35] [&>img]:grayscale';
/** A pointer that only passes over a spine doesn't open it */
const HOVER = 70;
/** How far a book goes on under the one on top, whose corners are round */
const UNDER = 10;
/** Starts gently, as a hand does, and takes its time to settle */
const TIME = 540;
const EASE = 'cubic-bezier(0.4, 0.1, 0.1, 1)';

/** How much is cut off a book, from the left and from the right */
type Cut = { left: number; right: number };
const clipOf = ({ left, right }: Cut) =>
  `inset(0px ${right}px 0px ${left}px round 6px)`;

/** As it is right now, also halfway through a move */
function cutOf(book: Element): Cut {
  // "inset(0px 150px 0px 0px round 6px)"; the browser leaves out repeats
  const [top = 0, right = top, , left = right] = (
    getComputedStyle(book)
      .clipPath.match(/inset\(([^r)]*)/)?.[1]
      .trim()
      .split(/\s+/) ?? []
  ).map(parseFloat);
  return { left, right };
}

/** To the edge of the book on top, which is this far in from that side */
const shadeAt = (side: 'left' | 'right', edge: number) =>
  `translateX(${side === 'left' ? edge : -edge}px)`;

/** What the book on top casts on the one under it */
function Shade({
  side,
  at,
  on,
}: {
  /** Where the book on top is */
  side: 'left' | 'right';
  at: number;
  on: boolean;
}) {
  return (
    <span
      aria-hidden
      data-shade={side}
      className={`pointer-events-none absolute inset-y-0 w-6 from-black/70 to-transparent transition-opacity ${side === 'left' ? 'bg-gradient-to-r' : 'bg-gradient-to-l'} ${on ? '' : 'opacity-0'} motion-reduce:transition-none`}
      style={{
        [side]: 0,
        transform: shadeAt(side, on ? at : 0),
        transitionDuration: `${TIME}ms`,
        transitionTimingFunction: EASE,
      }}
    />
  );
}

/**
 * The titles of a category as books lying on each other: the open one is on
 * top, the others look out from under it on both sides until they are pointed
 * at. Its name is said above them, next to how many there are.
 *
 * Each stays in its place, cut to the part that isn't covered. Opening one
 * moves the cuts, so there are no gaps on the way either, and it is lifted a
 * little while it comes to the top.
 */
export default function Books({
  items,
  count,
  width,
  active,
}: {
  items: SeriesItem[];
  /** "3 titles" */
  count: string;
  width: number;
  /** Whether its category is open; nothing here takes clicks otherwise */
  active: boolean;
}) {
  const coverOf = useCovers();
  const isOnline = online.use();
  const [open, setOpen] = useState('');
  const hover = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(hover.current), []);
  const list = useRef<HTMLUListElement>(null);
  /** How the books were when another one was opened */
  const before = useRef<Cut[] | null>(null);
  const openBook = (path: string) => {
    before.current = [...(list.current?.children ?? [])].map(cutOf);
    setOpen(path);
  };

  const shelf = fitBooks(width, HEIGHT, items.length);
  const shown = items.slice(0, shelf.shown);
  const rest = items.length - shown.length;
  const at = Math.max(
    0,
    shown.findIndex(({ path }) => path === open),
  );
  const covered = shelf.open - shelf.spine;
  const cut = Math.max(0, covered - UNDER);
  const restOf = (i: number): Cut => ({
    left: i > at ? cut : 0,
    right: i < at ? cut : 0,
  });

  useLayoutEffect(() => {
    const cuts = before.current;
    before.current = null;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!cuts || still) return;
    const timing = { duration: TIME, easing: EASE };
    [...(list.current?.children ?? [])].forEach((book, i) => {
      const to = restOf(i);
      const from = cuts[i] ?? to;
      if (from.left === to.left && from.right === to.right) return;
      // What went on under its neighbour would show at once now that it is
      // above that one.
      const seen = (now: number, then: number) =>
        now === cut && then < now ? covered : now;
      const edge = (value: number) => (value === cut ? covered : value);
      book.querySelectorAll<HTMLElement>('[data-shade]').forEach((shade) => {
        const side = shade.dataset.shade as keyof Cut;
        shade.animate(
          [from, to].map((all) => ({
            transform: shadeAt(side, edge(all[side])),
          })),
          timing,
        );
      });
      book.animate(
        [
          {
            clipPath: clipOf({
              left: seen(from.left, to.left),
              right: seen(from.right, to.right),
            }),
          },
          { clipPath: clipOf(to) },
        ],
        timing,
      );
      if (i !== at) return;
      book.animate(
        [
          { transform: 'none', easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
          {
            transform: 'translateY(-7px) scale(1.035)',
            offset: 0.38,
            easing: 'cubic-bezier(0.4, 0, 0.1, 1)',
          },
          { transform: 'none' },
        ],
        TIME,
      );
    });
    // Only when another one is opened; the widths come with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  // The nearer to the open one, the higher up
  const styleOf = (i: number) => ({
    left: i * shelf.spine,
    width: shelf.open,
    zIndex: items.length - Math.abs(i - at),
    clipPath: clipOf(restOf(i)),
  });

  return (
    <>
      <p className="flex gap-3">
        <span className="shrink-0 text-ink/70">{count}</span>
        <bdi
          key={shown[at]?.path}
          className="truncate font-medium [animation:fade-in_300ms_ease-out]"
        >
          {shown[at]?.title}
        </bdi>
      </p>
      <ul
        ref={list}
        className="relative isolate mt-3"
        style={{ height: HEIGHT }}
      >
        {shown.map((item, i) => (
          <li
            key={item.path}
            className={`absolute top-0 h-full ${active ? 'pointer-events-auto' : ''}`}
            style={styleOf(i)}
            onMouseEnter={() => {
              clearTimeout(hover.current);
              hover.current = setTimeout(() => openBook(item.path), HOVER);
            }}
            onMouseLeave={() => clearTimeout(hover.current)}
          >
            <Link
              to={item.path}
              aria-label={item.title}
              draggable={false}
              onFocus={(e) => {
                if (e.target.matches(':focus-visible')) openBook(item.path);
              }}
              className="block h-full rounded-md -outline-offset-2"
            >
              <Cover
                src={coverOf(item)}
                title={item.title}
                eager
                className={`h-full w-full !rounded-none !bg-surface after:hidden ${isOnline || opensOffline(item.path) ? '' : AWAY}`}
              />
            </Link>
            <Shade side="left" at={covered} on={i > at} />
            <Shade side="right" at={covered} on={i < at} />
          </li>
        ))}
        {rest > 0 && (
          <li
            className="absolute top-0 flex h-full justify-end bg-surface text-sm font-bold"
            style={styleOf(shown.length)}
          >
            <span
              className="flex items-center justify-center"
              style={{ width: shelf.spine }}
            >
              +{rest}
            </span>
            <Shade side="left" at={covered} on />
          </li>
        )}
      </ul>
    </>
  );
}
