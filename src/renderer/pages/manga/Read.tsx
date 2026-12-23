import {
  FocusEvent,
  MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ChapterDrawer from '../../components/reader/ChapterDrawer';
import ChapterEnd from '../../components/reader/ChapterEnd';
import ChapterLoading from '../../components/reader/ChapterLoading';
import PagedView, { ViewHandle } from '../../components/reader/PagedView';
import Scrubber, { STRIP } from '../../components/reader/Scrubber';
import StripView from '../../components/reader/StripView';
import Segmented from '../../components/ui/Segmented';
import {
  BackIcon,
  ChaptersIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  NextIcon,
  PreviousIcon,
} from '../../components/ui/icons';
import { LoadError, Message } from '../../components/ui/States';
import {
  LoadedPage,
  loadChapterImages,
  useChapterImages,
} from '../../lib/chapterImages';
import { load, useLoad } from '../../lib/load';
import { prefs, progress } from '../../lib/store';
import { chapterLabel, safeDecode, splitChapterTitle } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { ChapterLink, MangaDetails } from '../../types';

const HIDE_CURSOR_AFTER = 2000;

/** The edge of the screen the pointer is at, which is where controls show */
type Edge = 'top' | 'bottom' | null;

/** Close to an edge opens it; it then stays until the pointer is well clear. */
function edgeAt(y: number, open: Edge): Edge {
  if (y < (open === 'top' ? 88 : 48)) return 'top';
  if (y > window.innerHeight - (open === 'bottom' ? 104 : 40)) return 'bottom';
  return null;
}

/** The list is newest first. */
function neighbours(chapters: ChapterLink[] | undefined, path: string) {
  const index = chapters?.findIndex((c) => safeDecode(c.path) === path) ?? -1;
  if (!chapters || index < 0) return {};
  return {
    current: chapters[index],
    next: chapters[index - 1] as ChapterLink | undefined,
    previous: chapters[index + 1] as ChapterLink | undefined,
  };
}

type ReaderProps = {
  source: string;
  manga: string;
  path: string;
  title: string;
  pages: LoadedPage[];
  details?: MangaDetails;
  isFullscreen: boolean;
  onFullscreen: () => void;
  onOpen: (path: string) => void;
  onLeave: () => void;
};

function Reader({
  source,
  manga,
  path,
  title,
  pages,
  details,
  isFullscreen,
  onFullscreen,
  onOpen,
  onLeave,
}: ReaderProps) {
  const settings = prefs.use();
  const progressKey = `${source}/${manga}`;
  const saved = progress.use()[progressKey];
  const total = pages.length;

  // Resume where this chapter was left; a finished one starts over.
  const [page, setPage] = useState(() => {
    const last = progress.get()[progressKey];
    return last?.chapterPath === path && last.page < total ? last.page : 1;
  });
  const [pointed, setPointed] = useState<Edge>(null);
  const [focused, setFocused] = useState<Edge>(null);
  const [resting, setResting] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const view = useRef<ViewHandle>(null);
  const restTimer = useRef<ReturnType<typeof setTimeout>>();

  const { next, previous } = neighbours(details?.chapters, path);

  // Once reading starts, the next chapter downloads in the background.
  const nextPath = next && safeDecode(next.path);
  const reading = page > 1 || total === 1;
  useEffect(() => {
    if (!reading || !nextPath) return;
    const key = `${source}/${manga}/${nextPath}`;
    load(`chapter:${key}`, () => mangaSources[source].chapter(manga, nextPath))
      .then((chapter) => {
        if (chapter.pages.length) loadChapterImages(key, chapter.pages);
      })
      .catch(() => {});
  }, [reading, nextPath, source, manga]);

  useEffect(() => {
    // Without the details there is no title or cover to list it by.
    if (!details) return;
    const shown = Math.min(page, total);
    progress.update((all) => {
      const read = all[progressKey]?.read ?? [];
      return {
        ...all,
        [progressKey]: {
          title: details.title,
          posterURL: details.posterURL,
          chapterPath: path,
          chapterTitle: title,
          page: shown,
          total,
          updatedAt: Date.now(),
          read:
            shown === total && !read.includes(path) ? [...read, path] : read,
        },
      };
    });
  }, [details, page, path, progressKey, title, total]);

  useEffect(() => () => clearTimeout(restTimer.current), []);
  const onMouseMove = (e: MouseEvent) => {
    setResting(false);
    clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => setResting(true), HIDE_CURSOR_AFTER);
    // Dragging a page or the bar past an edge changes nothing.
    if (!e.buttons) setPointed(edgeAt(e.clientY, pointed));
  };
  /** Controls reached with the keyboard show themselves too */
  const reveal = (edge: Edge) => ({
    onFocus: (e: FocusEvent) =>
      setFocused(e.target.matches(':focus-visible') ? edge : null),
    onBlur: () => setFocused(null),
  });
  const top = pointed === 'top' || focused === 'top';
  const bottom = pointed === 'bottom' || focused === 'bottom';

  const turn = (step: 1 | -1) => {
    if (step === 1 && page > total) {
      if (next) onOpen(safeDecode(next.path));
      return;
    }
    setPage(Math.max(1, page + step));
  };

  const setPref = (change: Partial<typeof settings>) =>
    prefs.update((current) => ({ ...current, ...change }));

  // Physical keys, so WASD works with any layout.
  const onKey = useRef<(e: KeyboardEvent) => void>();
  onKey.current = (e) => {
    if (e.altKey || e.metaKey) return;
    if (e.code === 'Escape') {
      if (drawer) setDrawer(false);
      else onLeave();
      return;
    }
    if (drawer) {
      if (e.code === 'KeyC') setDrawer(false);
      return;
    }
    const forwardStep = settings.forward === 'right' ? 1 : -1;
    const move = (direction: 1 | -1) => {
      if (!view.current?.scroll(direction)) turn(direction);
    };
    const actions: Record<string, () => void> = {
      ArrowRight: () => turn(forwardStep),
      KeyD: () => turn(forwardStep),
      ArrowLeft: () => turn(-forwardStep as 1 | -1),
      KeyA: () => turn(-forwardStep as 1 | -1),
      ArrowDown: () => move(1),
      KeyS: () => move(1),
      ArrowUp: () => move(-1),
      KeyW: () => move(-1),
      Home: () => setPage(1),
      End: () => setPage(total),
      Equal: () => view.current?.zoom(1),
      NumpadAdd: () => view.current?.zoom(1),
      Minus: () => view.current?.zoom(-1),
      NumpadSubtract: () => view.current?.zoom(-1),
      KeyF: onFullscreen,
      KeyC: () => setDrawer(true),
    };
    if (e.code === 'Space' && !(e.target as HTMLElement).closest('button')) {
      actions.Space = () => turn(e.shiftKey ? -1 : 1);
    }
    const action = actions[e.code];
    if (!action || (e.ctrlKey && !/Equal|Minus|Numpad/.test(e.code))) return;
    e.preventDefault();
    action();
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey.current?.(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const end = (
    <ChapterEnd
      title={title}
      series={details?.title}
      posterURL={details?.posterURL}
      next={next}
      onNext={() => next && onOpen(safeDecode(next.path))}
      onLeave={onLeave}
    />
  );
  const { name } = splitChapterTitle(title);
  const shown = Math.min(page, total);
  const slide =
    'motion-move transition-[transform,opacity] duration-200 ease-out';

  return (
    <div
      className={`absolute inset-0 ${resting && !top && !bottom ? 'cursor-none' : ''}`}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setPointed(null)}
    >
      {/* Ends above the page bar, which never covers the page */}
      <div className="absolute inset-x-0 bottom-6 top-0">
        {settings.mode === 'paged' && (
          <PagedView
            ref={view}
            pages={pages}
            page={page}
            fit={settings.fit}
            forward={settings.forward}
            end={end}
            onTurn={turn}
          />
        )}
        {settings.mode === 'strip' && (
          <StripView
            ref={view}
            pages={pages}
            page={page}
            end={end}
            onPage={setPage}
          />
        )}
      </div>

      <div
        className={`absolute inset-x-0 top-0 z-20 flex h-16 items-center gap-3 bg-paper/95 px-5 ${slide} ${top ? '' : 'pointer-events-none -translate-y-full opacity-0'}`}
        {...reveal('top')}
      >
        <button
          type="button"
          title="Back (Esc)"
          onClick={onLeave}
          className="btn -ms-2 px-3 text-muted hover:text-ink"
        >
          <BackIcon aria-hidden className="h-[18px] w-[18px]" />
          Back
        </button>
        <div className="me-auto min-w-0">
          <h1 className="truncate font-medium leading-6">
            <bdi>{details?.title ?? safeDecode(manga)}</bdi>
          </h1>
          <p className="truncate text-sm text-muted">
            <bdi>{chapterLabel(title)}</bdi>
            {name && (
              <>
                {': '}
                <bdi>{name}</bdi>
              </>
            )}
          </p>
        </div>
        <Segmented
          label="View"
          value={settings.mode === 'strip' ? 'strip' : settings.fit}
          onChange={(value) => {
            setPage(shown);
            setPref(
              value === 'strip'
                ? { mode: 'strip' }
                : { mode: 'paged', fit: value },
            );
          }}
          options={[
            { value: 'screen', label: 'Fit page' },
            { value: 'width', label: 'Fit width' },
            { value: 'strip', label: 'Strip' },
          ]}
        />
        <button
          type="button"
          title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          onClick={onFullscreen}
          className="btn btn-icon text-muted hover:text-ink"
        >
          {isFullscreen ? (
            <ExitFullscreenIcon aria-hidden className="h-5 w-5" />
          ) : (
            <FullscreenIcon aria-hidden className="h-5 w-5" />
          )}
        </button>
        <button
          type="button"
          title="Chapters (C)"
          disabled={!details}
          onClick={() => setDrawer(true)}
          className="btn btn-quiet"
        >
          <ChaptersIcon aria-hidden className="h-[18px] w-[18px]" />
          Chapters
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-20" {...reveal('bottom')}>
        <div
          className={`absolute inset-x-0 bottom-full flex h-14 items-center justify-between bg-paper/95 px-4 ${slide} ${bottom ? '' : 'pointer-events-none translate-y-2 opacity-0'}`}
        >
          {previous ? (
            <button
              type="button"
              aria-label={`Previous: ${chapterLabel(previous.title)}`}
              onClick={() => onOpen(safeDecode(previous.path))}
              className="btn -ms-3 px-3 text-muted hover:text-ink"
            >
              <PreviousIcon aria-hidden className="h-4 w-4" />
              <bdi>{chapterLabel(previous.title)}</bdi>
            </button>
          ) : (
            <span />
          )}
          {next && (
            <button
              type="button"
              aria-label={`Next: ${chapterLabel(next.title)}`}
              onClick={() => onOpen(safeDecode(next.path))}
              className="btn -me-3 px-3 text-muted hover:text-ink"
            >
              <bdi>{chapterLabel(next.title)}</bdi>
              <NextIcon aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className={`relative ${STRIP}`}>
          <Scrubber
            pages={pages}
            page={shown}
            forward={settings.forward}
            active={bottom}
            onChange={setPage}
          />
          <span
            dir="ltr"
            className={`min-w-12 text-end text-xs tabular-nums transition-colors duration-150 ${bottom ? 'text-ink' : 'text-muted'}`}
          >
            {shown} / {total}
          </span>
        </div>
      </div>

      {details && (
        <ChapterDrawer
          open={drawer}
          chapters={details.chapters}
          current={path}
          position={`${shown} / ${total}`}
          read={saved?.read ?? []}
          onClose={() => setDrawer(false)}
          onSelect={(selected) =>
            selected === path ? setDrawer(false) : onOpen(selected)
          }
        />
      )}
    </div>
  );
}

export default function Read() {
  const { s = '', m = '', n = '' } = useParams();
  const navigate = useNavigate();
  const container = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  /** Set when the reader itself exits fullscreen, so it isn't taken for Esc */
  const staying = useRef(false);
  const left = useRef(false);

  const source = mangaSources[s];
  const chapter = useLoad(source ? `chapter:${s}/${m}/${n}` : null, () =>
    source.chapter(m, n),
  );
  const details = useLoad(source ? `details:${s}/${m}` : null, () =>
    source.details(m),
  );

  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    navigate(-1);
  }, [navigate]);

  // Chapters replace each other in history, so leaving always goes back to
  // the screen the reader was opened from.
  const open = (path: string) =>
    navigate(
      `/${s}/read/${encodeURIComponent(m)}/${encodeURIComponent(path)}`,
      { replace: true },
    );

  useEffect(() => {
    const onChange = () => {
      const active = !!document.fullscreenElement;
      setIsFullscreen(active);
      if (!active && !staying.current) leave();
      staying.current = false;
    };
    document.addEventListener('fullscreenchange', onChange);
    if (prefs.get().fullscreen && !document.fullscreenElement) {
      // Refused when the reader wasn't opened by a click; it works windowed.
      container.current?.requestFullscreen().catch(() => {});
    }
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [leave]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      staying.current = true;
      document.exitFullscreen();
    } else {
      container.current?.requestFullscreen().catch(() => {});
    }
  };

  const images = useChapterImages(`${s}/${m}/${n}`, chapter.data?.pages);
  const { current, next } = neighbours(details.data?.chapters, n);
  const title = current?.title || chapter.data?.title || n;
  // Nothing shows until the whole chapter is here, so no page makes you wait.
  const ready = !!images.pages && !images.missing;
  const empty = chapter.data?.pages.length === 0;
  // A series read before has its title and cover here already.
  const known = progress.get()[`${s}/${m}`];

  // The reader handles its own keys once a chapter is showing.
  useEffect(() => {
    if (ready) return undefined;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ready, leave]);

  const back = (
    <button type="button" className="btn btn-quiet" onClick={leave}>
      Back to details
    </button>
  );

  return (
    <div
      ref={container}
      className="relative h-full overflow-hidden bg-black text-ink"
    >
      {ready && (
        <Reader
          key={`${s}/${m}/${n}`}
          source={s}
          manga={m}
          path={n}
          title={title}
          pages={images.pages!}
          details={details.data}
          isFullscreen={isFullscreen}
          onFullscreen={toggleFullscreen}
          onOpen={open}
          onLeave={leave}
        />
      )}
      {!ready && (
        <div className="flex h-full flex-col items-center justify-center">
          {!source && (
            <Message title="This source is no longer available" action={back} />
          )}
          {chapter.error && (
            <>
              <LoadError source={source.name} retry={chapter.retry} />
              {back}
            </>
          )}
          {empty && (
            <Message title="This chapter has no pages" action={back}>
              The source hasn't uploaded them yet.
            </Message>
          )}
          {images.missing && (
            <Message
              title="This chapter's images are gone"
              action={
                <>
                  {next && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => open(safeDecode(next.path))}
                    >
                      Next chapter
                    </button>
                  )}
                  {back}
                </>
              }
            >
              {source.name} still lists the chapter, but its pages were deleted
              from the site.
            </Message>
          )}
          {source && !chapter.error && !empty && !images.missing && (
            <ChapterLoading
              title={details.data?.title ?? known?.title}
              posterURL={details.data?.posterURL ?? known?.posterURL}
              chapter={current || chapter.data ? title : ''}
              settled={images.settled}
              total={chapter.data?.pages.length}
              fraction={images.fraction}
              parts={images.parts}
              onLeave={leave}
            />
          )}
        </div>
      )}
    </div>
  );
}
