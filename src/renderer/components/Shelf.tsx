import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Cover from './ui/Cover';
import { Opening } from '../types';

export type Book = {
  to: string;
  title: string;
  posterURL: string;
  /** Who made it */
  byline?: string;
  description?: string;
  /** Its newest chapter or episode */
  newest?: { to: string; label: string };
};

const MAX_BOOKS = 10;
const HEIGHT = 400;
const OPEN = 268;
const GAP = 6;
const MIN_SPINE = 30;
const ROLL_EVERY = 5000;

const layout =
  'grid items-start gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]';

/** How the open book changed, which decides how it moves */
type Cause = 'roll' | 'pointer' | 'key';
const motion: Record<Cause, string> = {
  roll: 'duration-700 ease-in-out',
  pointer: 'duration-[420ms] ease-out',
  key: '!duration-0',
};

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The source's featured series as books: one faces out, the rest show spines,
 * and the shelf rolls on to the next by itself.
 *
 * Every cover is laid out at full size, then clipped to its spine and moved
 * with a transform, so opening one never triggers layout. Opening a spine
 * keeps it under the pointer whichever side the open cover was on.
 */
export default function Shelf({
  heading,
  books: all,
  open: openLabel,
  verb,
}: {
  heading: string;
  books: Book[];
  /** What the button to a series' page says */
  open: string;
  /** The verb before the newest chapter or episode */
  verb: string;
}) {
  const [shelf, width] = useWidth();
  const [{ open, cause }, setState] = useState<{ open: number; cause: Cause }>({
    open: 0,
    cause: 'roll',
  });
  const [rolling, setRolling] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const hover = useRef<ReturnType<typeof setTimeout>>();

  const books = all.slice(0, MAX_BOOKS);
  const fits = Math.floor((width - OPEN) / (MIN_SPINE + GAP)) + 1;
  const shown = books.slice(0, Math.max(1, width ? fits : books.length));
  const index = Math.min(open, shown.length - 1);
  const current = shown[index];
  const spine =
    shown.length > 1
      ? (width - OPEN - GAP * (shown.length - 1)) / (shown.length - 1)
      : 0;
  const clip = (OPEN - spine) / 2;

  useEffect(() => () => clearTimeout(hover.current), []);

  const holding = !rolling || hovered || focused;
  useEffect(() => {
    if (holding || shown.length < 2) return undefined;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setState((state) => ({
        open: (state.open + 1) % shown.length,
        cause: 'roll',
      }));
    }, ROLL_EVERY);
    return () => clearInterval(timer);
  }, [holding, shown.length]);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.min(shown.length - 1, Math.max(0, index + step));
    setState({ open: next, cause: 'key' });
    shelf.current?.querySelectorAll('a')[next]?.focus();
  };

  return (
    <section
      aria-label={heading}
      className="mb-14"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      // A click also focuses; only keyboard focus should hold the shelf.
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
    >
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-medium text-muted">{heading}</h2>
        <button
          type="button"
          onClick={() => setRolling(!rolling)}
          className="-m-2 rounded p-2 text-sm text-muted transition-colors hover:text-ink"
        >
          {rolling ? 'Pause' : 'Play'}
        </button>
      </div>

      <div className={layout}>
        <div
          key={current.to}
          className={`flex min-h-[280px] flex-col items-start xl:h-[400px] ${cause === 'key' ? '' : 'turn'}`}
        >
          <h1
            className={`line-clamp-3 font-bold leading-[1.12] ${
              current.title.length > 32 ? 'text-3xl' : 'text-5xl'
            }`}
          >
            <Link to={current.to} className="rounded-sm">
              <bdi>{current.title}</bdi>
            </Link>
          </h1>
          <p className="mt-3 w-full truncate font-medium">
            <bdi>{current.byline}</bdi>
          </p>
          <p className="mt-3 line-clamp-5 max-w-[60ch] leading-7 text-muted">
            {current.description}
          </p>
          {/* At the bottom, so the buttons stay put as the books change */}
          <div className="mt-auto flex flex-wrap gap-3 pt-6">
            <Link to={current.to} className="btn btn-primary">
              {openLabel}
            </Link>
            {current.newest && (
              <Link
                to={current.newest.to}
                state={
                  {
                    title: current.title,
                    coverURL: current.posterURL,
                  } satisfies Opening
                }
                className="btn btn-quiet"
              >
                <span>
                  {verb} <bdi>{current.newest.label}</bdi>
                </span>
              </Link>
            )}
          </div>
        </div>

        <div ref={shelf}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <ul
            className="relative overflow-hidden"
            style={{ height: HEIGHT }}
            onKeyDown={onKeyDown}
          >
            {width > 0 &&
              shown.map((book, i) => {
                const isOpen = i === index;
                const start =
                  i * (spine + GAP) + (i > index ? OPEN - spine : 0);
                const x = isOpen ? start : start - clip;
                return (
                  <li
                    key={book.to}
                    className={`motion-move absolute left-0 top-0 h-full transition-[transform,clip-path] ${motion[cause]}`}
                    style={{
                      width: OPEN,
                      transform: `translateX(${x}px)`,
                      clipPath: `inset(0 ${isOpen ? 0 : clip}px round 4px)`,
                    }}
                  >
                    <Link
                      to={book.to}
                      aria-label={book.title}
                      tabIndex={isOpen ? 0 : -1}
                      onMouseEnter={() => {
                        clearTimeout(hover.current);
                        hover.current = setTimeout(
                          () => setState({ open: i, cause: 'pointer' }),
                          70,
                        );
                      }}
                      onMouseLeave={() => clearTimeout(hover.current)}
                      className="block h-full -outline-offset-4"
                    >
                      <span
                        className="book-in block h-full"
                        style={{ animationDelay: `${i * 40}ms` }}
                      >
                        <span
                          className={`block h-full transition-opacity duration-500 ease-out ${isOpen ? '' : 'opacity-60 hover:opacity-100'}`}
                        >
                          <Cover
                            src={book.posterURL}
                            title={book.title}
                            eager
                            className="h-full w-full"
                          />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function ShelfSkeleton() {
  return (
    <div aria-hidden className="mb-14">
      <div className="skeleton mb-4 h-6 w-40" />
      <div className={layout}>
        <div className="min-h-[280px]">
          <div className="skeleton h-12 w-3/4" />
          <div className="skeleton mt-4 h-4 w-1/3" />
          <div className="skeleton mt-6 h-4 w-full" />
          <div className="skeleton mt-3 h-4 w-full" />
          <div className="skeleton mt-3 h-4 w-2/3" />
        </div>
        <div className="skeleton" style={{ height: HEIGHT }} />
      </div>
    </div>
  );
}
