import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Books, { Cause, useFit } from './Books';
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
const SIZE = { height: 400, open: 268 };
const ROLL_EVERY = 5000;

const layout =
  'grid items-start gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]';

/**
 * The source's featured series as books: one faces out, the rest show spines,
 * and the shelf rolls on to the next by itself.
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
  const [{ open, cause }, setState] = useState<{ open: number; cause: Cause }>({
    open: 0,
    cause: 'roll',
  });
  const [rolling, setRolling] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const books = all.slice(0, MAX_BOOKS);
  const fit = useFit(books.length, SIZE);
  const shown = books.slice(0, fit.count);
  const index = Math.min(open, shown.length - 1);
  const current = shown[index];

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

        <Books
          books={shown}
          fit={fit}
          index={index}
          cause={cause}
          onOpen={(next, by) => setState({ open: next, cause: by })}
        />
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
        <div className="skeleton" style={{ height: SIZE.height }} />
      </div>
    </div>
  );
}
