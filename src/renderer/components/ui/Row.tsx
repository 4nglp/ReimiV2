import { ReactNode, useEffect, useRef, useState } from 'react';
import { NextIcon, PreviousIcon } from './icons';

/**
 * One line of covers, as wide as those in a `.covers` grid. The arrows are
 * only there when it doesn't fit.
 */
export default function Row({
  title,
  wide = false,
  children,
}: {
  title: string;
  /** For cards that need more room than a cover */
  wide?: boolean;
  children: ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const el = list.current!;
    const measure = () => {
      // Positions are fractions of a pixel on scaled screens.
      const end = el.scrollWidth - el.clientWidth - 2;
      setMore({ before: el.scrollLeft > 2, after: el.scrollLeft < end });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [children]);

  const turn = (direction: 1 | -1) => {
    const el = list.current!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      // Its padding is 8 and the gap 20, so the next one starts at the edge.
      left: direction * (el.clientWidth + 12),
      behavior: still ? 'auto' : 'smooth',
    });
  };

  return (
    <section aria-label={title} className="mb-12">
      <div className="mb-4 flex h-11 items-center gap-2">
        <h2 className="me-auto font-heading text-2xl font-semibold">{title}</h2>
        {(more.before || more.after) && (
          <>
            <button
              type="button"
              aria-label="Back"
              disabled={!more.before}
              onClick={() => turn(-1)}
              className="btn btn-quiet btn-icon"
            >
              <PreviousIcon aria-hidden className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="More"
              disabled={!more.after}
              onClick={() => turn(1)}
              className="btn btn-quiet btn-icon"
            >
              <NextIcon aria-hidden className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
      <ul
        ref={list}
        className={`covers covers-row ${wide ? 'covers-wide' : ''}`}
      >
        {children}
      </ul>
    </section>
  );
}
