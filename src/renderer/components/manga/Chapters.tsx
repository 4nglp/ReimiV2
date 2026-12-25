import {
  HTMLAttributes,
  KeyboardEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useMarks, { OnMark } from '../ui/useMarks';
import Segmented from '../ui/Segmented';
import { CloseIcon, MoreIcon } from '../ui/icons';
import { readNext } from '../../lib/continue';
import useReorder from '../../lib/reorder';
import { Progress, prefs } from '../../lib/store';
import {
  chapterLabel,
  chapterSearchTerm,
  countChapters,
  findChapters,
  percent,
  safeDecode,
  splitChapterTitle,
} from '../../lib/text';
import { ChapterLink } from '../../types';

/** Longer lists are split into groups of this many */
const GROUP = 100;
/** Shorter lists are quicker to look at than to search */
const SEARCHABLE = 10;

/** Cairo is scaled up, so at `text-sm` it matches the chapter number */
const ARABIC = /[\u0600-\u06ff]/;

type Row = ChapterLink & { key: string; number: string; name?: string };

/** Marks the part of a chapter's number or name that was searched for */
function Found({ text, term }: { text?: string; term: string }) {
  const at = term && text ? text.toLowerCase().indexOf(term) : -1;
  if (!text || at < 0) return <bdi>{text}</bdi>;
  return (
    <bdi>
      {text.slice(0, at)}
      <mark className="bg-ink text-paper">
        {text.slice(at, at + term.length)}
      </mark>
      {text.slice(at + term.length)}
    </bdi>
  );
}

function ChapterRow({
  row,
  to,
  read,
  stopped,
  term,
  target,
  picked,
  handlers,
}: {
  row: Row;
  to: string;
  read: boolean;
  /** Set on the chapter being read, to where it was left: "4 / 20", or nothing yet */
  stopped?: { place: string; hint?: string };
  term: string;
  /** Enter in the search field opens this one */
  target: boolean;
  /** In the range being chosen, or its menu is open */
  picked: boolean;
  handlers: HTMLAttributes<HTMLLIElement>;
}) {
  let state = null;
  if (target) {
    state = (
      <kbd className="shrink-0 rounded border border-control px-1.5 py-0.5 font-sans text-xs">
        Enter
      </kbd>
    );
  } else if (stopped) {
    state = (
      <span title={stopped.hint} className="shrink-0 text-sm tabular-nums">
        {stopped.place || 'Up next'}
      </span>
    );
  } else if (read) {
    state = <span className="shrink-0 text-sm">Read</span>;
  }
  const quiet = read && !stopped && !target;

  return (
    <li
      data-key={row.key}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...handlers}
      className="border-b border-line [contain-intrinsic-size:auto_57px] [content-visibility:auto]"
    >
      <Link
        to={to}
        className={`grid h-14 grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-6 rounded-lg px-3 -outline-offset-2 transition-colors duration-150 hover:bg-surface ${target || picked ? 'bg-surface' : ''} ${quiet ? 'text-muted' : ''}`}
      >
        <span className="flex items-center gap-3">
          <span className="font-semibold tabular-nums">
            <Found text={chapterLabel(row.title)} term={term} />
          </span>
          {state}
        </span>
        <span
          className={`truncate text-center ${ARABIC.test(row.name ?? '') ? 'text-sm leading-8' : ''}`}
        >
          <Found text={row.name} term={term} />
        </span>
        <span className="text-end text-sm tabular-nums text-muted">
          {row.date}
        </span>
      </Link>
    </li>
  );
}

/** `chapters` come newest first. The open group is kept in `?group=`. */
export default function Chapters({
  chapters,
  base,
  saved,
  novel = false,
  onMark,
}: {
  chapters: ChapterLink[];
  base: string;
  saved?: Progress;
  /** Has no pages, so it says how much of a chapter is read */
  novel?: boolean;
  onMark: OnMark;
}) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { chapterOrder } = prefs.use();
  const [filter, setFilter] = useState('');
  const term = chapterSearchTerm(filter);
  const section = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const rows = useMemo(
    () =>
      chapters.map((chapter) => ({
        ...chapter,
        ...splitChapterTitle(chapter.title),
        key: safeDecode(chapter.path),
      })),
    [chapters],
  );
  const ordered = useMemo(
    () => (chapterOrder === 'oldest' ? [...rows].reverse() : rows),
    [rows, chapterOrder],
  );
  const read = useMemo(() => new Set(saved?.read), [saved?.read]);
  const readCount = rows.filter((row) => read.has(row.key)).length;
  const going = saved && readNext(saved);
  const caughtUp = !!going?.caughtUp;
  const stopped = { place: '', hint: undefined as string | undefined };
  if (going?.total && novel) stopped.place = percent(going.page, going.total);
  else if (going?.total) {
    stopped.place = `${going.page} / ${going.total}`;
    stopped.hint = `Page ${going.page} of ${going.total}`;
  }
  const oldestFirst = useMemo(() => [...rows].reverse(), [rows]);
  const { rowProps, isPicked, picking, openAll, allOpen, overlays } = useMarks({
    rows: oldestFirst,
    done: read,
    words: { one: 'chapter', many: 'chapters', state: 'read' },
    onMark,
  });

  const groups = Array.from(
    { length: Math.ceil(ordered.length / GROUP) },
    (_, i) => ordered.slice(i * GROUP, (i + 1) * GROUP),
  );
  const group = Math.min(
    Number(new URLSearchParams(search).get('group')) || 0,
    Math.max(0, groups.length - 1),
  );
  const visible = term ? findChapters(ordered, term) : (groups[group] ?? []);

  const animateFrom = useReorder(list, `${chapterOrder}/${group}`);

  // Replaces the entry: Back should leave the page, not undo the group.
  const goToGroup = (next: number) =>
    navigate(`${pathname}?group=${next}`, {
      replace: true,
      state: { keepScroll: true },
    });
  const openGroup = (next: number) => {
    if (next === group) return;
    animateFrom(next > group ? 1 : -1);
    goToGroup(next);
  };
  const sort = (next: typeof chapterOrder) => {
    if (next === chapterOrder) return;
    animateFrom(next === 'oldest' ? 1 : -1);
    prefs.update((all) => ({ ...all, chapterOrder: next }));
    if (group > 0) goToGroup(0);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && filter) {
      // Otherwise Escape also leaves the page.
      e.preventDefault();
      setFilter('');
    } else if (e.key === 'Enter' && term && visible[0]) {
      navigate(`${base}/${visible[0].path}`);
    }
  };
  const nextGroup = !term && groups[group + 1];

  return (
    <section
      ref={section}
      aria-label="Chapters"
      // Room to scroll the last rows clear of the bar
      className={`min-w-0 scroll-mt-16 ${picking ? 'pb-24' : ''}`}
    >
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-2xl font-bold">
          {countChapters(chapters.length)}
          {readCount > 0 && (
            <span className="ms-3 text-base font-normal text-muted">
              {readCount} read
            </span>
          )}
        </h2>
        {rows.length > 1 && (
          <div className="flex items-center gap-2">
            <Segmented
              label="Order"
              value={chapterOrder}
              onChange={sort}
              options={[
                { value: 'newest', label: 'Newest' },
                { value: 'oldest', label: 'Oldest' },
              ]}
            />
            <button
              type="button"
              data-menu
              aria-label="Mark chapters"
              title="Mark chapters"
              aria-haspopup="menu"
              aria-expanded={allOpen}
              onClick={openAll}
              className="btn btn-quiet btn-icon"
            >
              <MoreIcon aria-hidden className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {rows.length > SEARCHABLE && (
        <div className="sticky top-0 z-20 -mx-1 bg-paper px-1 py-3">
          <div className="find relative flex h-12 items-center rounded-lg bg-surface">
            <input
              ref={input}
              type="text"
              inputMode="search"
              aria-label="Find a chapter"
              placeholder="Find a chapter by number or name"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={onKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent px-4 outline-none placeholder:text-muted"
            />
            {filter && (
              <>
                <span role="status" className="text-sm tabular-nums text-muted">
                  {visible.length} found
                </span>
                <button
                  type="button"
                  aria-label="Clear"
                  title="Clear (Esc)"
                  onClick={() => {
                    setFilter('');
                    input.current?.focus();
                  }}
                  className="mx-1.5 flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-line hover:text-ink"
                >
                  <CloseIcon aria-hidden className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {groups.length > 1 && !term && (
        <div
          role="group"
          aria-label="Chapter range"
          className="-mx-3 mb-2 flex flex-wrap"
        >
          {groups.map((part, i) => {
            const here =
              saved && part.some((row) => row.key === going?.chapterPath);
            return (
              <button
                key={part[0].key}
                type="button"
                aria-pressed={i === group}
                onClick={() => openGroup(i)}
                className={`h-10 rounded-lg px-3 text-sm tabular-nums transition-colors ${
                  i === group
                    ? 'font-semibold text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {part[0].number} – {part[part.length - 1].number}
                {here && i !== group && (
                  <span className="ms-2 text-ink">Reading</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="border-t border-line py-8 text-muted">
          {term
            ? `No chapter matches “${filter.trim()}”.`
            : 'No chapters have been published yet.'}
        </p>
      ) : (
        <ol
          ref={list}
          className={`border-t border-line ${rows.length > SEARCHABLE ? 'mt-1' : 'mt-3'}`}
        >
          {visible.map((row, i) => (
            <ChapterRow
              key={row.path}
              row={row}
              to={`${base}/${row.path}`}
              read={read.has(row.key)}
              stopped={
                going?.chapterPath === row.key && !caughtUp
                  ? stopped
                  : undefined
              }
              picked={isPicked(row.key)}
              handlers={rowProps(row.key)}
              term={term}
              target={!!term && i === 0}
            />
          ))}
        </ol>
      )}
      {nextGroup && (
        <button
          type="button"
          onClick={() => {
            openGroup(group + 1);
            section.current?.scrollIntoView();
          }}
          className="btn btn-quiet mt-6 w-full"
        >
          Show {nextGroup[0].number} – {nextGroup[nextGroup.length - 1].number}
        </button>
      )}
      {overlays}
    </section>
  );
}
