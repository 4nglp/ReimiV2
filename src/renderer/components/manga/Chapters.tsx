import {
  HTMLAttributes,
  KeyboardEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Menu from '../ui/Menu';
import useMarks, { OnMark } from '../ui/useMarks';
import DownloadMenu from './DownloadMenu';
import { FansHere } from '../profile/Fans';
import { sayUndo } from '../ui/Toast';
import Segmented from '../ui/Segmented';
import { HiddenName } from '../ui/Spoiler';
import { CloseIcon, MoreIcon } from '../ui/icons';
import { Fan } from '../../lib/circle';
import { readNext } from '../../lib/continue';
import {
  DownloadState,
  download,
  removeDownloads,
  stopDownloads,
  useDownloadStates,
} from '../../lib/downloads';
import { online } from '../../lib/online';
import useReorder from '../../lib/reorder';
import { ahead, spoilerId, useHidden } from '../../lib/spoilers';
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
import { ChapterLink, MangaDetails } from '../../types';

/** Longer lists are split into groups of this many */
const GROUP = 100;
/** More groups than this are in a menu */
const MOST_GROUPS = 6;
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

const DOWNLOAD_WORDS: Record<DownloadState, string> = {
  saved: 'Downloaded',
  saving: 'Downloading',
  waiting: 'Waiting',
  failed: 'Not downloaded',
};

function ChapterRow({
  row,
  to,
  read,
  stopped,
  hidden,
  term,
  target,
  picked,
  download: kept,
  fans,
  handlers,
}: {
  row: Row;
  to: string;
  read: boolean;
  /** Set on the chapter being read, to where it was left: "4 / 20", or nothing yet */
  stopped?: { place: string; hint?: string };
  /** Set when its name would give something away, to what shows it */
  hidden: string | false;
  term: string;
  /** Enter in the search field opens this one */
  target: boolean;
  /** In the range being chosen, or its menu is open */
  picked: boolean;
  /** Whether it can be read offline, or will be */
  download?: string;
  /** Those one follows who are on this one */
  fans: Fan[];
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
  // Whoever finds it by its name knows it.
  const known = !!term && !!row.name?.toLowerCase().includes(term);

  return (
    <li
      data-key={row.key}
      data-tour="chapter"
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
          <FansHere fans={fans} />
        </span>
        <span
          className={`truncate text-center ${ARABIC.test(row.name ?? '') ? 'text-sm leading-8' : ''}`}
        >
          {hidden && row.name && !known ? (
            <HiddenName
              id={hidden}
              label={chapterLabel(row.title)}
              name={row.name}
            />
          ) : (
            <Found text={row.name} term={term} />
          )}
        </span>
        <span className="flex items-center justify-end gap-4 text-sm tabular-nums text-muted">
          {kept && <span>{kept}</span>}
          {row.date}
        </span>
      </Link>
    </li>
  );
}

/** Chapters come newest first. The open group is kept in `?group=`. */
export default function Chapters({
  id,
  details,
  base,
  saved,
  novel = false,
  fansAt,
  onMark,
}: {
  /** `<source>/<manga>` */
  id: string;
  details: MangaDetails;
  base: string;
  saved?: Progress;
  /** Has no pages, so it says how much of a chapter is read */
  novel?: boolean;
  /** Those one follows who are on a chapter, by its label */
  fansAt: (label: string) => Fan[];
  onMark: OnMark;
}) {
  const { states, share } = useDownloadStates(id);
  // Without a connection only those that open are listed.
  const isOnline = online.use();
  const chapters = useMemo(
    () =>
      isOnline
        ? details.chapters
        : details.chapters.filter(
            ({ path }) => states.get(safeDecode(path)) === 'saved',
          ),
    [isOnline, details.chapters, states],
  );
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
  const isHidden = useHidden();
  const toCome = useMemo(
    () =>
      ahead(
        oldestFirst.map(({ key }) => key),
        read,
        saved?.chapterPath,
      ),
    [oldestFirst, read, saved?.chapterPath],
  );
  const downloadOf = (key: string) => {
    const state = states.get(key);
    // All of them are, there.
    if (!state || !isOnline) return undefined;
    // Short ones are done before a number says anything.
    return state === 'saving' && share > 0
      ? percent(share, 1)
      : DOWNLOAD_WORDS[state];
  };
  const remove = (paths: string[]) =>
    sayUndo(
      `${countChapters(paths.length)} removed from downloads`,
      removeDownloads(id, paths),
    );
  /** For one chapter, or those of a range */
  const downloading = (paths: string[]) => {
    const missing = paths.filter(
      (path) => !states.has(path) || states.get(path) === 'failed',
    );
    if (missing.length) {
      return {
        label: 'Download',
        run: () => {
          download(id, details, missing);
        },
      };
    }
    const kept = paths.filter((path) => states.get(path) === 'saved');
    return kept.length
      ? { label: 'Remove download', run: () => remove(kept) }
      : {
          label: 'Stop download',
          run: () => stopDownloads(paths.map((path) => ({ key: id, path }))),
        };
  };
  const {
    rowProps,
    isPicked,
    picking,
    chooseRange,
    openAll,
    allOpen,
    overlays,
  } = useMarks({
    other: downloading,
    rows: oldestFirst,
    done: read,
    words: { one: 'chapter', many: 'chapters', state: 'read' },
    onMark,
  });

  const groups = Array.from(
    { length: Math.ceil(ordered.length / GROUP) },
    (_, i) => ordered.slice(i * GROUP, (i + 1) * GROUP),
  );
  /** The one with the chapter to go on with */
  const reading = caughtUp
    ? -1
    : groups.findIndex((part) =>
        part.some((row) => row.key === going?.chapterPath),
      );
  const asked = new URLSearchParams(search).get('group');
  const group = Math.min(
    asked === null ? Math.max(0, reading) : Number(asked) || 0,
    Math.max(0, groups.length - 1),
  );
  const [choosing, setChoosing] = useState<{ x: number; y: number } | null>(
    null,
  );
  const closeRanges = useCallback(() => setChoosing(null), []);
  const rangeOf = (part: Row[]) =>
    `${part[0].number} – ${part[part.length - 1].number}`;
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
    if (asked !== null) {
      navigate(pathname, { replace: true, state: { keepScroll: true } });
    }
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
  const noChapters = isOnline
    ? 'No chapters have been published yet.'
    : 'None of its chapters are downloaded.';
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
          {!isOnline && (
            <span className="ms-3 text-base font-normal text-muted">
              downloaded of {details.chapters.length.toLocaleString('en')}
            </span>
          )}
          {readCount > 0 && (
            <span className="ms-3 text-base font-normal text-muted">
              {readCount} read
            </span>
          )}
        </h2>
        {rows.length > 0 && (
          <div className="flex items-center gap-2">
            {isOnline && (
              <DownloadMenu
                // In the order they are read, from the one to continue with
                paths={oldestFirst.map(({ key }) => key)}
                from={caughtUp ? undefined : going?.chapterPath}
                read={read}
                states={states}
                onDownload={(paths) => download(id, details, paths)}
                onRange={rows.length > 1 ? chooseRange : undefined}
                onStop={() =>
                  stopDownloads(
                    rows.map(({ key: path }) => ({ key: id, path })),
                  )
                }
                onRemove={remove}
              />
            )}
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
              data-tour="mark"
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

      {groups.length > MOST_GROUPS && !term && (
        <div className="mb-2 flex items-center gap-3">
          <button
            type="button"
            data-menu
            aria-haspopup="menu"
            aria-expanded={!!choosing}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              setChoosing({ x: box.left, y: box.bottom + 8 });
            }}
            className="btn btn-quiet h-10 tabular-nums"
          >
            Chapters {rangeOf(groups[group])}
          </button>
          {reading >= 0 && reading !== group && (
            <button
              type="button"
              onClick={() => openGroup(reading)}
              className="btn h-10 px-3 text-muted hover:text-ink"
            >
              Back to where you are
            </button>
          )}
        </div>
      )}
      {choosing && (
        <Menu
          at={choosing}
          onClose={closeRanges}
          items={groups.map((part, i) => ({
            label: rangeOf(part),
            note:
              (i === group && 'Shown') ||
              (i === reading && 'Reading') ||
              undefined,
            onSelect: () => openGroup(i),
          }))}
        />
      )}
      {groups.length > 1 && groups.length <= MOST_GROUPS && !term && (
        <div
          role="group"
          aria-label="Chapter range"
          className="-mx-3 mb-2 flex flex-wrap"
        >
          {groups.map((part, i) => {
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
                {rangeOf(part)}
                {i === reading && i !== group && (
                  <span className="ms-2 text-ink">Reading</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="border-t border-line py-8 text-muted">
          {term ? `No chapter matches “${filter.trim()}”.` : noChapters}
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
              download={downloadOf(row.key)}
              hidden={
                isHidden(spoilerId(id, row.key), toCome.has(row.key)) &&
                spoilerId(id, row.key)
              }
              fans={fansAt(chapterLabel(row.title))}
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
