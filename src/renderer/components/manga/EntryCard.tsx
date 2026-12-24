import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { progress } from '../../lib/store';
import { chapterLabel, safeDecode, splitChapterTitle } from '../../lib/text';
import { ChapterLink, MangaEntry, Opening } from '../../types';

const VISIBLE_CHAPTERS = 2;
/** Delay between one card appearing and the next */
const STAGGER = 30;

const grid = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3';
const card = 'relative flex gap-4 rounded bg-surface p-3';

function ChapterRow({
  chapter,
  to,
  opening,
  done,
}: {
  chapter: ChapterLink;
  to: string | null;
  opening: Opening;
  done?: boolean;
}) {
  const { name } = splitChapterTitle(chapter.title);
  const today = /second|minute|hour/.test(chapter.date ?? '');
  const content = (
    <>
      <span className="min-w-0 truncate">
        <bdi>{chapterLabel(chapter.title)}</bdi>
        {name && (
          <>
            {' - '}
            <bdi>{name}</bdi>
          </>
        )}
      </span>
      <span
        className={`shrink-0 text-xs ${today && !done ? 'text-ink' : 'text-muted'}`}
      >
        {done ? 'Read' : chapter.date}
      </span>
    </>
  );
  const layout =
    '-mx-2 flex h-8 items-center justify-between gap-3 rounded px-2 text-sm';
  if (!to) return <span className={layout}>{content}</span>;
  return (
    <Link
      to={to}
      state={opening}
      // Above the title's link, which covers the whole card
      className={`${layout} relative z-10 transition-colors hover:bg-ink hover:text-paper hover:[&_span]:text-paper ${done ? 'text-muted' : ''}`}
    >
      {content}
    </Link>
  );
}

/** A series with links straight into its newest chapters */
function EntryCard({ entry, source }: { entry: MangaEntry; source: string }) {
  const read = progress.use()[`${source}/${safeDecode(entry.path)}`]?.read;

  return (
    <article
      className={`${card} group h-full transition-colors duration-200 hover:bg-line`}
    >
      <Cover
        src={entry.posterUrl}
        title={entry.title}
        className="h-[144px] w-24 [&>img]:group-hover:scale-105"
      />
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <h3 className="line-clamp-2 font-semibold leading-6">
          <Link
            to={`/${source}/manga/${entry.path}`}
            className="after:absolute after:inset-0 after:rounded focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-spot"
          >
            <bdi>{entry.title}</bdi>
          </Link>
        </h3>
        {(entry.author || entry.status) && (
          <p className="mt-1 flex gap-3 text-sm text-muted">
            {entry.author && <bdi className="truncate">{entry.author}</bdi>}
            <span className="shrink-0">{entry.status}</span>
          </p>
        )}
        <ul className="mt-auto">
          {entry.chapters?.slice(0, VISIBLE_CHAPTERS).map((chapter) => (
            <li key={chapter.path || chapter.title}>
              <ChapterRow
                chapter={chapter}
                to={
                  chapter.path
                    ? `/${source}/read/${entry.path}/${chapter.path}`
                    : null
                }
                opening={{ title: entry.title, coverURL: entry.posterUrl }}
                done={read?.includes(safeDecode(chapter.path))}
              />
            </li>
          ))}
        </ul>
      </div>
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
    <ul className={grid}>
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
    <div className={grid} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={card}>
          <div className="skeleton h-[144px] w-24 !bg-line" />
          <div className="flex flex-1 flex-col py-1">
            <div className="skeleton h-4 w-3/4 !bg-line" />
            <div className="skeleton mt-auto h-3 w-full !bg-line" />
            <div className="skeleton mb-2 mt-5 h-3 w-full !bg-line" />
          </div>
        </div>
      ))}
    </div>
  );
}
