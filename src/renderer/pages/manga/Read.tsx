import {
  FocusEvent,
  MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ChapterDrawer from '../../components/reader/ChapterDrawer';
import ChapterEnd from '../../components/reader/ChapterEnd';
import ChapterLoading from '../../components/reader/ChapterLoading';
import PagedView, { ViewHandle, Zoom } from '../../components/reader/PagedView';
import ReaderSettings from '../../components/reader/ReaderSettings';
import Scrubber, { STRIP } from '../../components/reader/Scrubber';
import StripView from '../../components/reader/StripView';
import {
  BAR_BUTTON,
  BarButton,
  BarHeading,
  Note,
  SettingsButton,
  releaseFocus,
} from '../../components/ui/Bar';
import { Corner, cornerOf } from '../../components/ui/Panel';
import {
  ExitFullscreenIcon,
  FullscreenIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from '../../components/ui/icons';
import { LoadError, Message } from '../../components/ui/States';
import {
  LoadedPage,
  loadChapterImages,
  useChapterImages,
} from '../../lib/chapterImages';
import useDiscord from '../../lib/discord';
import { useGoToSeries } from '../../lib/history';
import { load, useLoad } from '../../lib/load';
import { readUpTo, syncChapters } from '../../lib/marks';
import { isRead, prefs, progress } from '../../lib/store';
import { chapterLabel, safeDecode, splitChapterTitle } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { ChapterLink, MangaDetails, Opening } from '../../types';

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
  onDetails: () => void;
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
  onDetails,
}: ReaderProps) {
  const settings = prefs.use();
  const progressKey = `${source}/${manga}`;
  const saved = progress.use()[progressKey];
  const total = pages.length;

  // Resume where this chapter was left; a finished one starts over.
  const [page, setPage] = useState(() => {
    const last = progress.get()[progressKey];
    if (last?.chapterPath !== path || isRead(last)) return 1;
    return Math.max(1, Math.min(last.page, total));
  });
  const [pointed, setPointed] = useState<Edge>(null);
  const [focused, setFocused] = useState<Edge>(null);
  const [resting, setResting] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [settingsAt, setSettingsAt] = useState<Corner | null>(null);
  const closeSettings = useCallback(() => setSettingsAt(null), []);
  const [zoom, setZoom] = useState<Zoom>({ value: 1, min: 1, max: 1 });
  const [zoomed, setZoomed] = useState('');
  const lastZoom = useRef({ mode: '', value: 1 });
  const zoomTimer = useRef<ReturnType<typeof setTimeout>>();
  const container = useRef<HTMLDivElement>(null);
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
    // Going on from the last page finishes it; seeing that page doesn't yet.
    const finished = page > total;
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
          next: next && { path: safeDecode(next.path), title: next.title },
          newest: all[progressKey]?.newest,
          updatedAt: Date.now(),
          read: finished ? readUpTo(details, read, path) : read,
        },
      };
    });
  }, [details, next, page, path, progressKey, title, total]);

  useEffect(() => {
    if (details) syncChapters(progressKey, details);
  }, [details, progressKey, path]);

  useEffect(
    () => () => {
      clearTimeout(restTimer.current);
      clearTimeout(zoomTimer.current);
    },
    [],
  );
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
  const bottom = pointed === 'bottom' || focused === 'bottom' || !!settingsAt;

  const onZoom = (now: Zoom) => {
    const { mode, value } = lastZoom.current;
    lastZoom.current = { mode: settings.mode, value: now.value };
    setZoom(now);
    // Another view has its own; the bar shows it already while it is there.
    if (mode !== settings.mode || value === now.value || bottom) return;
    setZoomed(`${Math.round(now.value * 100)}%`);
    clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => setZoomed(''), 800);
  };

  const openLink = (chapter?: ChapterLink) =>
    chapter && onOpen(safeDecode(chapter.path));

  const openNext = () => {
    // From the last page straight on, without the screen after it
    if (next && details && page >= total) {
      progress.update((all) => ({
        ...all,
        [progressKey]: {
          ...all[progressKey],
          read: readUpTo(details, all[progressKey].read, path),
        },
      }));
    }
    openLink(next);
  };

  const turn = (step: 1 | -1) => {
    if (step === 1 && page > total) {
      openNext();
      return;
    }
    setPage(Math.max(1, page + step));
  };

  // Physical keys, so WASD works with any layout.
  const onKey = useRef<(e: KeyboardEvent) => void>();
  onKey.current = (e) => {
    if (e.altKey || e.metaKey) return;
    if (e.code === 'Escape') {
      if (settingsAt) closeSettings();
      else if (drawer) setDrawer(false);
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
      Digit0: () => view.current?.zoom(0),
      Numpad0: () => view.current?.zoom(0),
      KeyF: onFullscreen,
      KeyB: onDetails,
      KeyC: () => setDrawer(true),
      KeyN: () => openNext(),
      KeyV: () => openLink(previous),
    };
    if (e.code === 'Space' && !(e.target as HTMLElement).closest('button')) {
      actions.Space = () => turn(e.shiftKey ? -1 : 1);
    }
    const action = actions[e.code];
    if (!action || (e.ctrlKey && !/Equal|Minus|Numpad|Digit0/.test(e.code)))
      return;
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
      onNext={() => openNext()}
      onLeave={onDetails}
    />
  );
  const { name } = splitChapterTitle(title);
  const shown = Math.min(page, total);
  const about = name ? `${chapterLabel(title)} - ${name}` : chapterLabel(title);
  useDiscord({
    kind: 'reading',
    title: details?.title ?? saved?.title ?? '',
    label: `${chapterLabel(title)} (${shown} / ${total})`,
    coverURL: details?.posterURL ?? saved?.posterURL,
  });
  // The pages behind can be clicked everywhere but on the controls.
  const bar = (visible: boolean) =>
    `pointer-events-none absolute inset-x-0 flex items-center transition-opacity duration-200 ${visible ? '[&>*]:pointer-events-auto' : 'opacity-0'}`;

  return (
    <div
      ref={container}
      className={`absolute inset-0 ${resting && !top && !bottom ? 'cursor-none' : ''}`}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setPointed(null)}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!drawer) setSettingsAt({ x: e.clientX, y: e.clientY });
      }}
      onClick={releaseFocus}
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
            onZoom={onZoom}
          />
        )}
        {settings.mode === 'strip' && (
          <StripView
            ref={view}
            pages={pages}
            page={page}
            end={end}
            onPage={setPage}
            onZoom={onZoom}
          />
        )}
      </div>

      <div
        data-bar
        className={`top-0 z-20 gap-2 bg-gradient-to-b from-black via-black/85 to-transparent px-5 pb-14 pt-5 ${bar(top)}`}
        {...reveal('top')}
      >
        <BarHeading
          title={details?.title ?? safeDecode(manga)}
          label={about}
          onBack={onLeave}
        />
      </div>

      <div className="absolute inset-x-0 bottom-0 z-20" {...reveal('bottom')}>
        <div
          data-bar
          className={`bottom-full gap-1 bg-gradient-to-t from-black via-black/85 to-transparent px-2.5 pb-2 pt-14 ${bar(bottom)}`}
        >
          <BarButton
            label="Previous chapter"
            hint={previous && chapterLabel(previous.title)}
            keys="V"
            disabled={!previous}
            onClick={() => openLink(previous)}
          >
            Previous
          </BarButton>
          <BarButton
            label="Next chapter"
            hint={next && chapterLabel(next.title)}
            keys="N"
            disabled={!next}
            onClick={() => openNext()}
          >
            Next
          </BarButton>
          <span className="!pointer-events-none flex-1" />
          <div role="group" aria-label="Zoom" className="flex">
            <BarButton
              icon={ZoomOutIcon}
              label="Zoom out"
              keys="−"
              disabled={zoom.value <= zoom.min}
              onClick={() => view.current?.zoom(-1)}
            />
            <button
              type="button"
              title="Back to 100% (0)"
              onClick={() => view.current?.zoom(0)}
              className={`${BAR_BUTTON} w-16 tabular-nums`}
            >
              {Math.round(zoom.value * 100)}%
            </button>
            <BarButton
              icon={ZoomInIcon}
              label="Zoom in"
              keys="+"
              disabled={zoom.value >= zoom.max}
              onClick={() => view.current?.zoom(1)}
            />
          </div>
          <BarButton
            label="Chapters"
            keys="C"
            disabled={!details}
            onClick={() => setDrawer(true)}
          >
            Chapters
          </BarButton>
          <SettingsButton
            open={!!settingsAt}
            onClick={() =>
              setSettingsAt(settingsAt ? null : cornerOf(container))
            }
          />
          <BarButton
            icon={isFullscreen ? ExitFullscreenIcon : FullscreenIcon}
            label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            keys="F"
            onClick={onFullscreen}
          />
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

      {zoomed && <Note text={zoomed} detail="Zoom" />}
      {settingsAt && <ReaderSettings at={settingsAt} onClose={closeSettings} />}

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
  /** What the page before knew, for a series never opened */
  const opening = useLocation().state as Opening | null;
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

  const goToSeries = useGoToSeries();
  const toDetails = useCallback(() => {
    if (left.current) return;
    left.current = true;
    goToSeries(`/${s}/manga/${encodeURIComponent(m)}`);
  }, [goToSeries, s, m]);

  // Chapters replace each other in history, so leaving always goes back to
  // the screen the reader was opened from.
  const open = (path: string) =>
    navigate(
      `/${s}/read/${encodeURIComponent(m)}/${encodeURIComponent(path)}`,
      { replace: true, state: opening },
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
      const held = e.altKey || e.ctrlKey || e.metaKey;
      if (e.code === 'KeyB' && !held && source) toDetails();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ready, leave, source, toDetails]);

  const back = (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={source ? toDetails : leave}
    >
      {source ? 'Back to details' : 'Back'}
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
          onDetails={toDetails}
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
              title={details.data?.title ?? known?.title ?? opening?.title}
              posterURL={
                opening?.coverURL ?? details.data?.posterURL ?? known?.posterURL
              }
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
