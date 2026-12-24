import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { BookmarkIcon, CheckIcon } from '../ui/icons';
import { readNext } from '../../lib/continue';
import { progress } from '../../lib/store';
import { chapterLabel, safeDecode, shortDate } from '../../lib/text';
import { ChapterLink, MangaEntry, Opening } from '../../types';

/** Delay between one card appearing and the next */
const STAGGER = 25;

/** Straight into a chapter, from the panel over the cover */
function QuickLink({
  to,
  opening,
  children,
}: {
  to: string;
  opening: Opening;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      state={opening}
      className="flex h-9 items-center justify-between gap-2 rounded-md px-2.5 text-sm font-medium transition-colors duration-150 hover:bg-ink hover:text-paper"
    >
      {children}
    </Link>
  );
}

/**
 * A series by its cover, with its newest chapter under it. Pointing at the
 * cover brings up the chapters to go straight into.
 */
function EntryCard({ entry, source }: { entry: MangaEntry; source: string }) {
  const place = progress.use()[`${source}/${safeDecode(entry.path)}`];
  const chapters = entry.chapters ?? [];
  const newest = chapters[0] as ChapterLink | undefined;
  const about = `/${source}/manga/${entry.path}`;
  const opening = { title: entry.title, coverURL: entry.posterUrl };
  const readerOf = (path: string) => `/${source}/read/${entry.path}/${path}`;
  const isRead = ({ path }: ChapterLink) =>
    !!place?.read.includes(safeDecode(path));

  const caughtUp = !!newest && isRead(newest);
  const going = place && !caughtUp ? readNext(place) : undefined;
  const links = chapters.filter(
    ({ path }) => path && safeDecode(path) !== going?.chapterPath,
  );
  const recent = /second|minute|hour/.test(newest?.date ?? '');
  const newestLine = newest && (
    <>
      <bdi className="truncate">{chapterLabel(newest.title)}</bdi>
      <span
        title={newest.date}
        className={`shrink-0 ${recent && !caughtUp ? 'text-ink' : ''}`}
      >
        {newest.date && shortDate(newest.date)}
      </span>
    </>
  );
  const line =
    'mt-3 flex min-h-5 justify-between gap-3 text-sm leading-5 text-muted';

  return (
    <article className="group">
      <div className="relative overflow-hidden rounded-lg">
        <Link to={about} tabIndex={-1} aria-hidden className="block">
          <Cover
            src={entry.posterUrl}
            title={entry.title}
            className="aspect-[2/3] w-full !rounded-lg [&>img]:group-hover:scale-105"
          />
        </Link>
        {place && (
          <span
            className={`pointer-events-none absolute bottom-2 start-2 flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-md bg-black/80 py-1 pe-2.5 ps-2 text-[13px] font-semibold leading-5 transition-opacity duration-150 ${links.length || going ? 'group-focus-within:opacity-0 group-hover:opacity-0' : ''}`}
          >
            {caughtUp ? (
              <CheckIcon aria-hidden className="h-4 w-4 shrink-0" />
            ) : (
              <BookmarkIcon aria-hidden className="h-4 w-4 shrink-0" />
            )}
            <bdi className="truncate">
              {going ? chapterLabel(going.chapterTitle) : 'Caught up'}
            </bdi>
          </span>
        )}
        {(links.length > 0 || going) && (
          <div className="motion-move pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 bg-gradient-to-t from-black via-black/85 to-transparent p-1.5 pt-12 opacity-0 transition-[transform,opacity] duration-200 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [&>a]:group-focus-within:pointer-events-auto [&>a]:group-hover:pointer-events-auto">
            {going && (
              <QuickLink
                to={readerOf(encodeURIComponent(going.chapterPath))}
                opening={opening}
              >
                <bdi className="truncate">
                  {chapterLabel(going.chapterTitle)}
                </bdi>
                <BookmarkIcon
                  role="img"
                  aria-label="Where you are"
                  className="h-4 w-4 shrink-0"
                />
              </QuickLink>
            )}
            {links.map((chapter) => (
              <QuickLink
                key={chapter.path}
                to={readerOf(chapter.path)}
                opening={opening}
              >
                <bdi className="truncate">{chapterLabel(chapter.title)}</bdi>
                {isRead(chapter) && (
                  <CheckIcon
                    role="img"
                    aria-label="Read"
                    className="h-4 w-4 shrink-0"
                  />
                )}
              </QuickLink>
            ))}
          </div>
        )}
      </div>
      {newest?.path ? (
        <Link
          to={readerOf(newest.path)}
          state={opening}
          className={`${line} rounded-sm transition-colors duration-150 hover:text-ink`}
        >
          {newestLine}
        </Link>
      ) : (
        <p className={line}>
          {newestLine ?? (
            <bdi className="truncate">{entry.author || entry.status}</bdi>
          )}
        </p>
      )}
      <h3 className="mt-1 font-semibold leading-6">
        <Link
          to={about}
          className="line-clamp-2 rounded-sm text-ink/80 transition-colors duration-200 group-hover:text-ink focus-visible:text-ink"
        >
          <bdi>{entry.title}</bdi>
        </Link>
      </h3>
    </article>
  );
}

/** Give it a `key` that changes with its contents, so new cards animate in. */
export function EntryGrid({
  entries,
  source,
  animate = true,
}: {
  entries: MangaEntry[];
  source: string;
  animate?: boolean;
}) {
  return (
    <ul className="covers">
      {entries.map((entry, i) => (
        <li
          key={entry.path}
          className={animate ? 'rise-in' : ''}
          style={animate ? { animationDelay: `${i * STAGGER}ms` } : undefined}
        >
          <EntryCard entry={entry} source={source} />
        </li>
      ))}
    </ul>
  );
}

export function EntryGridSkeleton({ count }: { count: number }) {
  return (
    <div className="covers" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[2/3] w-full !rounded-lg" />
          <div className="skeleton mt-3 h-4 w-1/2" />
          <div className="skeleton mt-2.5 h-4 w-5/6" />
        </div>
      ))}
    </div>
  );
}
