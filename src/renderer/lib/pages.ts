import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { recall, useLoad } from './load';

/** Sources don't say how many pages they have; found by reaching the end */
const lastPages = new Map<string, number>();

/**
 * A list in pages, for `Pagination`. The page is kept in the route's `?page=`;
 * `name` identifies the list, so mount with a `key` per name.
 */
export default function usePages<T>(
  name: string,
  fetchPage: (page: number) => Promise<T[]>,
) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const goingBack = useNavigationType() === 'POP';
  const section = useRef<HTMLElement>(null);
  const page = Number(new URLSearchParams(search).get('page')) || 1;

  const keyOf = (n: number) => `${name}/${n}`;
  const { data, error, outdated, retry } = useLoad(keyOf(page), () =>
    fetchPage(page),
  );
  // Fetched ahead, so turning the page is usually instant.
  const ahead = useLoad(data?.length ? keyOf(page + 1) : null, () =>
    fetchPage(page + 1),
  );
  if (ahead.data?.length === 0) lastPages.set(name, page);
  // It has grown since.
  else if (ahead.data && lastPages.get(name) === page) lastPages.delete(name);
  if (data?.length === 0 && page > 1) {
    lastPages.set(name, Math.min(lastPages.get(name) ?? page, page - 1));
  }

  // The page on screen stays, dimmed, until the next one is here.
  const [shown, setShown] = useState<{
    page: number;
    entries: T[];
    animate: boolean;
  } | null>(() => {
    const entries = recall<T[]>(keyOf(page));
    return entries ? { page, entries, animate: !goingBack } : null;
  });
  useEffect(() => {
    if (!data) return;
    setShown((current) =>
      current?.page === page && current.entries === data
        ? current
        : {
            page,
            entries: data,
            // Not when what was kept is brought up to date
            animate: !current || (current.page !== page && !goingBack),
          },
    );
  }, [data, page, goingBack]);

  const turnTo = (next: number) => {
    const params = new URLSearchParams(search);
    params.set('page', String(next));
    navigate(`${pathname}?${params}`, { state: { keepScroll: true } });
    section.current?.scrollIntoView();
  };

  return {
    /** For the element to return to when the page is turned */
    section,
    page,
    last: lastPages.get(name),
    shown,
    waiting: shown?.page !== page,
    error,
    /** It couldn't be brought up to date */
    outdated,
    retry,
    turnTo,
  };
}
