import {
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import Cover from './ui/Cover';
import { Opening } from '../types';

const GAP = 6;
const MIN_SPINE = 30;

/** How the open book changed, which decides how it moves */
export type Cause = 'roll' | 'pointer' | 'key';
const motion: Record<Cause, string> = {
  roll: 'duration-700 ease-in-out',
  pointer: 'duration-[420ms] ease-out',
  key: '!duration-0',
};

type Size = {
  height: number;
  /** How wide the open one is */
  open: number;
  /** The others share the room that is left, up to this much each */
  maxSpine?: number;
};

/** How wide this many books get when there is room */
export const widthOf = (total: number, { open, maxSpine = 0 }: Size) =>
  open + (total - 1) * (maxSpine + GAP);

/** How many books fit on the element `ref` is given to */
export function useFit(total: number, size: Size) {
  const { open, maxSpine = Infinity } = size;
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const empty = total === 0;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, [empty]);

  const fits = Math.floor((width - open) / (MIN_SPINE + GAP)) + 1;
  const count = Math.max(1, Math.min(total, width ? fits : total));
  const spine =
    count > 1
      ? Math.min(maxSpine, (width - open - GAP * (count - 1)) / (count - 1))
      : 0;
  return { ref, width, count, spine, size };
}

/**
 * Covers as books: one faces out, the rest show spines.
 *
 * Every cover is laid out at full size, then clipped to its spine and moved
 * with a transform, so opening one never triggers layout. Opening a spine
 * keeps it under the pointer whichever side the open cover was on.
 */
export default function Books({
  books,
  fit: { ref, width, spine, size },
  index,
  cause,
  onOpen,
  onMenu,
  overlay,
}: {
  books: {
    to: string;
    state?: Opening;
    title: string;
    posterURL: string;
  }[];
  fit: {
    ref: RefObject<HTMLDivElement>;
    width: number;
    spine: number;
    size: Size;
  };
  /** The open one */
  index: number;
  cause: Cause;
  onOpen: (index: number, cause: Cause) => void;
  /** Right click */
  onMenu?: (e: MouseEvent, index: number) => void;
  /** Shown over the open one while the pointer is on it */
  overlay?: ReactNode;
}) {
  const hover = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(hover.current), []);

  const { height, open } = size;
  const clip = (open - spine) / 2;
  // Fewer than there is room for stand at the end of the shelf.
  const offset = Math.max(0, width - open - (books.length - 1) * (spine + GAP));

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.min(books.length - 1, Math.max(0, index + step));
    onOpen(next, 'key');
    ref.current?.querySelectorAll('a')[next]?.focus();
  };

  return (
    <div ref={ref}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <ul
        className="relative overflow-hidden"
        style={{ height }}
        onKeyDown={onKeyDown}
      >
        {width > 0 &&
          books.map((book, i) => {
            const isOpen = i === index;
            const start =
              offset + i * (spine + GAP) + (i > index ? open - spine : 0);
            const x = isOpen ? start : start - clip;
            return (
              <li
                key={book.to}
                className={`motion-move absolute left-0 top-0 h-full transition-[transform,clip-path] ${motion[cause]}`}
                style={{
                  width: open,
                  transform: `translateX(${x}px)`,
                  clipPath: `inset(0 ${isOpen ? 0 : clip}px round ${overlay ? 8 : 4}px)`,
                }}
                onContextMenu={onMenu && ((e) => onMenu(e, i))}
              >
                <Link
                  to={book.to}
                  state={book.state}
                  aria-label={book.title}
                  tabIndex={isOpen ? 0 : -1}
                  onMouseEnter={() => {
                    clearTimeout(hover.current);
                    hover.current = setTimeout(() => onOpen(i, 'pointer'), 70);
                  }}
                  onMouseLeave={() => clearTimeout(hover.current)}
                  className="group/book block h-full -outline-offset-4"
                >
                  <span
                    className="book-in relative block h-full"
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <span
                      className={`block h-full transition-opacity duration-500 ease-out ${isOpen ? '' : 'opacity-60 hover:opacity-100'}`}
                    >
                      <Cover
                        src={book.posterURL}
                        title={book.title}
                        eager
                        className={`h-full w-full ${overlay ? '!rounded-lg' : ''} ${overlay && isOpen ? '[&>img]:group-hover/book:scale-105' : ''}`}
                      />
                    </span>
                    {overlay && isOpen && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-200 ease-out group-hover/book:opacity-100 group-focus-visible/book:opacity-100">
                        {overlay}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
