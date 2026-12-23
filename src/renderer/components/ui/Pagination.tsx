import { NextIcon, PreviousIcon } from './icons';

type PaginationProps = {
  page: number;
  /** Undefined while the source hasn't revealed how many pages it has */
  last?: number;
  onChange: (page: number) => void;
};

/** The first page and those around the current one; null marks a gap. */
function visiblePages(page: number, last = Infinity) {
  const around = [page - 2, page - 1, page, page + 1, page + 2];
  // The first screens show as many numbers as the later ones.
  const wanted = page < 4 ? [1, 2, 3, 4, 5] : [1, ...around];
  if (last !== Infinity) wanted.push(last);
  const pages = [...new Set(wanted)]
    .filter((n) => n >= 1 && n <= last)
    .sort((a, b) => a - b);
  return pages.flatMap((n, i) =>
    i > 0 && n - pages[i - 1] > 1 ? [null, n] : [n],
  );
}

export default function Pagination({ page, last, onChange }: PaginationProps) {
  return (
    <nav
      aria-label="Pages"
      className="mt-8 flex flex-wrap items-center justify-center gap-1"
    >
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="btn btn-quiet me-2"
      >
        <PreviousIcon aria-hidden className="-ms-1 h-4 w-4" />
        Previous
      </button>
      {visiblePages(page, last).map((n, i) =>
        n === null ? (
          <span
            key={i === 1 ? 'gap-start' : 'gap-end'}
            className="w-6 text-center text-muted"
          >
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-label={`Page ${n}`}
            aria-current={n === page ? 'page' : undefined}
            onClick={() => n !== page && onChange(n)}
            className={`btn min-w-11 px-2 tabular-nums ${n === page ? 'bg-ink text-paper' : 'text-muted hover:bg-surface hover:text-ink'}`}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        disabled={last !== undefined && page >= last}
        onClick={() => onChange(page + 1)}
        className="btn btn-quiet ms-2"
      >
        Next
        <NextIcon aria-hidden className="-me-1 h-4 w-4" />
      </button>
    </nav>
  );
}
