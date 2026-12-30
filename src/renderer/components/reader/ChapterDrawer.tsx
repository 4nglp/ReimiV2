import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { HiddenName } from '../ui/Spoiler';
import { CloseIcon } from '../ui/icons';
import { ChapterLink } from '../../types';
import {
  chapterLabel,
  chapterSearchTerm,
  findChapters,
  safeDecode,
  splitChapterTitle,
} from '../../lib/text';
import { useKeyNames } from '../../lib/keys';
import { ahead, spoilerId, useHidden } from '../../lib/spoilers';

/** Shorter lists are quicker to look at than to search */
const SEARCHABLE = 10;

export default function ChapterDrawer({
  open,
  series,
  chapters,
  current,
  position,
  read,
  onSelect,
  onClose,
}: {
  open: boolean;
  /** `<source>/<manga>` */
  series: string;
  chapters: ChapterLink[];
  current: string;
  /** How far into the current chapter, e.g. "2 / 11" */
  position: string;
  read: string[];
  onSelect: (path: string) => void;
  onClose: () => void;
}) {
  const keyFor = useKeyNames('reader');
  const panel = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState('');
  const term = chapterSearchTerm(filter);

  const rows = useMemo(
    () =>
      chapters.map((chapter) => ({
        ...splitChapterTitle(chapter.title),
        label: chapterLabel(chapter.title),
        path: safeDecode(chapter.path),
      })),
    [chapters],
  );
  const done = useMemo(() => new Set(read), [read]);
  const isHidden = useHidden();
  const toCome = useMemo(
    () => ahead(rows.map(({ path }) => path).reverse(), read, current),
    [rows, read, current],
  );
  const visible = term ? findChapters(rows, term) : rows;

  useEffect(() => {
    if (!open) return;
    setFilter('');
    const active = panel.current?.querySelector<HTMLElement>(
      '[aria-current="true"]',
    );
    active?.scrollIntoView({ block: 'center' });
    active?.focus({ preventScroll: true });
  }, [open]);

  // Letters typed here are not the reader's shortcuts.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !filter) return;
    e.stopPropagation();
    if (e.key === 'Escape') setFilter('');
    else if (e.key === 'Enter' && term && visible[0]) onSelect(visible[0].path);
  };

  return (
    <div
      className={`absolute inset-0 z-30 ${open ? '' : 'pointer-events-none'}`}
      // React 18 has no `inert` prop; an unknown attribute passes through.
      {...(open ? {} : { inert: '' })}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close chapter list"
        onClick={onClose}
        className={`absolute inset-0 h-full w-full cursor-default bg-black/60 transition-opacity duration-300 ease-drawer ${open ? '' : 'opacity-0'}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-label="Chapters"
        className={`motion-move absolute inset-y-0 right-0 flex w-[480px] max-w-[90vw] flex-col border-s border-line/70 bg-paper transition-[transform,opacity] duration-300 ease-drawer ${open ? '' : 'translate-x-full opacity-0'}`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 pe-3 ps-6">
          <h2 className="text-xl font-bold">Chapters</h2>
          <span className="me-auto text-sm tabular-nums text-muted">
            {chapters.length}
          </span>
          <button
            type="button"
            aria-label="Close"
            title={`Close (${keyFor('list')})`}
            onClick={onClose}
            className="btn btn-icon text-muted hover:text-ink"
          >
            <CloseIcon aria-hidden className="h-[18px] w-[18px]" />
          </button>
        </div>
        {chapters.length > SEARCHABLE && (
          <div className="find relative mx-3 mb-2 flex h-11 shrink-0 items-center rounded-lg bg-surface">
            <input
              type="text"
              inputMode="search"
              aria-label="Find a chapter"
              placeholder="Find by number or name"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={onKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent px-4 text-[15px] outline-none placeholder:text-muted"
            />
          </div>
        )}
        <ol className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain pb-3 pe-0.5 ps-3 pt-1 [scrollbar-gutter:stable]">
          {visible.map(({ path, label, name }) => {
            const active = path === current;
            const finished = done.has(path) && !active;
            const id = spoilerId(series, path);
            const tone = finished ? 'text-muted' : '';
            return (
              <li
                key={path}
                className="[contain-intrinsic-size:auto_48px] [content-visibility:auto]"
              >
                <button
                  type="button"
                  aria-current={active || undefined}
                  onClick={() => onSelect(path)}
                  className={`flex h-12 w-full items-center gap-3 rounded-lg px-3 -outline-offset-2 transition-colors duration-150 ${active ? 'bg-ink text-paper focus-visible:outline-paper/50' : `hover:bg-surface ${tone}`}`}
                >
                  <bdi className="max-w-[60%] shrink-0 truncate font-semibold tabular-nums">
                    {label}
                  </bdi>
                  {finished && <span className="shrink-0 text-sm">Read</span>}
                  {active && (
                    <span className="shrink-0 text-sm tabular-nums">
                      {position}
                    </span>
                  )}
                  {name && isHidden(id, toCome.has(path)) ? (
                    <HiddenName
                      id={id}
                      label={label}
                      name={name}
                      className="ms-auto min-w-0 truncate text-[15px]"
                    />
                  ) : (
                    <bdi className="min-w-0 flex-1 truncate text-right text-[15px]">
                      {name}
                    </bdi>
                  )}
                </button>
              </li>
            );
          })}
          {visible.length === 0 && (
            <li className="px-3 py-6 text-muted">
              No chapter matches “{filter.trim()}”.
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}
