import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { EntryGrid, EntryGridSkeleton } from './EntryCard';
import Pagination from '../ui/Pagination';
import { LoadError, Message } from '../ui/States';
import { peek, useLoad } from '../../lib/load';
import { mangaSources } from '../../sources/manga';
import { MangaEntry } from '../../types';

const PLACEHOLDERS = 12;

/** Sources don't say how many pages they have; found by reaching the end */
const lastPages = new Map<string, number>();

/** Mount with a `key` per source. The page is kept in the route's `?page=`. */
export default function LatestUpdates({ source }: { source: string }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const goingBack = useNavigationType() === 'POP';
  const section = useRef<HTMLElement>(null);
  const page = Number(new URLSearchParams(search).get('page')) || 1;

  const keyOf = (n: number) => `latest:${source}/${n}`;
  const fetchPage = (n: number) => () => mangaSources[source].latest(n);
  const { data, error, retry } = useLoad(keyOf(page), fetchPage(page));
  // Fetched ahead, so turning the page is usually instant.
  const ahead = useLoad(
    data?.length ? keyOf(page + 1) : null,
    fetchPage(page + 1),
  );
  if (ahead.data?.length === 0) lastPages.set(source, page);
  if (data?.length === 0 && page > 1) {
    lastPages.set(source, Math.min(lastPages.get(source) ?? page, page - 1));
  }

  // The page on screen stays, dimmed, until the next one is here.
  const [shown, setShown] = useState<{
    page: number;
    entries: MangaEntry[];
    animate: boolean;
  } | null>(() => {
    const entries = peek<MangaEntry[]>(keyOf(page));
    return entries ? { page, entries, animate: !goingBack } : null;
  });
  useEffect(() => {
    if (!data) return;
    setShown((current) =>
      current?.page === page && current.entries === data
        ? current
        : { page, entries: data, animate: !goingBack || !current },
    );
  }, [data, page, goingBack]);

  const turnTo = (next: number) => {
    navigate(`${pathname}?page=${next}`, { state: { keepScroll: true } });
    section.current?.scrollIntoView();
  };

  const waiting = shown?.page !== page;

  return (
    <section ref={section} className="scroll-mt-16 px-8 pt-2">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Latest updates
      </h2>
      {error && <LoadError source={mangaSources[source].name} retry={retry} />}
      {!error && !shown && <EntryGridSkeleton count={PLACEHOLDERS} />}
      {!error && shown && (
        <div
          aria-busy={waiting}
          className={`transition-opacity duration-200 ${waiting ? 'pointer-events-none opacity-40' : ''}`}
        >
          {shown.entries.length === 0 ? (
            <Message title="No more updates">
              The source has nothing on this page. Go back to an earlier one.
            </Message>
          ) : (
            <EntryGrid
              key={shown.page}
              entries={shown.entries}
              source={source}
              animate={shown.animate}
            />
          )}
        </div>
      )}
      {(shown || page > 1) && (
        <Pagination
          page={page}
          last={lastPages.get(source)}
          onChange={turnTo}
        />
      )}
    </section>
  );
}
