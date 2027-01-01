import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ChapterDrawer from '../../components/reader/ChapterDrawer';
import ChapterEnd from '../../components/reader/ChapterEnd';
import ChapterLoading from '../../components/reader/ChapterLoading';
import PagedView, { ViewHandle, Zoom } from '../../components/reader/PagedView';
import ReaderSettings from '../../components/reader/ReaderSettings';
import PlaceStrip from '../../components/reader/PlaceStrip';
import Scrubber from '../../components/reader/Scrubber';
import StripView from '../../components/reader/StripView';
import useControls, {
  ReaderProps,
  barClass,
  neighbours,
} from '../../components/reader/useControls';
import Together, { TogetherButton } from '../../components/together/Together';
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
import { useDeleteRead } from '../../lib/downloads';
import { useGoToSeries } from '../../lib/history';
import { ActionId, actionAt, useKeyNames } from '../../lib/keys';
import { load, useLoad } from '../../lib/load';
import { readUpTo, syncChapters } from '../../lib/marks';
import { usePosters } from '../../lib/posters';
import { AREA, flowOf } from '../../lib/readerBar';
import { useReaderView } from '../../lib/readerView';
import useRecap from '../../lib/recap';
import { isRead, prefs, progress, views } from '../../lib/store';
import {
  isForPanel,
  Entry,
  change,
  openingOf,
  panelOpen,
  party,
  useChapterTogether,
  useReadTogether,
} from '../../lib/together';
import { chapterLabel, safeDecode, splitChapterTitle } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { ChapterLink, Opening } from '../../types';
import TextReader from './TextReader';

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
}: ReaderProps & { pages: LoadedPage[] }) {
  const progressKey = `${source}/${manga}`;
  const saved = progress.use()[progressKey];
  const settings = useReaderView(progressKey, details?.type || saved?.type);
  const total = pages.length;
  const onFinish = useDeleteRead(progressKey, path);

  // Resume where this chapter was left; a finished one starts over.
  const [page, setPage] = useState(() => {
    const last = progress.get()[progressKey];
    if (last?.chapterPath !== path || isRead(last)) return 1;
    return Math.max(1, Math.min(last.page, total));
  });
  const [drawer, setDrawer] = useState(false);
  const [settingsAt, setSettingsAt] = useState<Corner | null>(null);
  const closeSettings = useCallback(() => setSettingsAt(null), []);
  const {
    at,
    bar,
    revealBar,
    top,
    bottom,
    cursor,
    reveal,
    onMouseMove,
    onMouseLeave,
  } = useControls(!!settingsAt, drawer || panelOpen.use());
  const [zoom, setZoom] = useState<Zoom>({ value: 1, min: 1, max: 1 });
  const [zoomed, setZoomed] = useState('');
  const lastZoom = useRef({ mode: '', value: 1 });
  const zoomTimer = useRef<ReturnType<typeof setTimeout>>();
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<ViewHandle>(null);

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
    if (finished) onFinish();
    progress.update((all) => {
      const read = all[progressKey]?.read ?? [];
      return {
        ...all,
        [progressKey]: {
          title: details.title,
          posterURL: details.posterURL,
          type: details.type || undefined,
          chapterPath: path,
          chapterTitle: title,
          page: shown,
          total,
          next: next && { path: safeDecode(next.path), title: next.title },
          newest: all[progressKey]?.newest,
          ended: all[progressKey]?.ended,
          updatedAt: Date.now(),
          read: finished ? readUpTo(details, read, path) : read,
        },
      };
    });
  }, [details, next, onFinish, page, path, progressKey, title, total]);

  useReadTogether({
    path,
    label: chapterLabel(title),
    page,
    total,
    onPage: setPage,
  });

  useEffect(() => {
    if (details) syncChapters(progressKey, details);
  }, [details, progressKey, path]);

  useEffect(() => () => clearTimeout(zoomTimer.current), []);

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
      onFinish();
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

  const keyFor = useKeyNames('reader');
  const onKey = useRef<(e: KeyboardEvent) => void>();
  onKey.current = (e) => {
    if (e.altKey || e.metaKey || isForPanel(e)) return;
    if (e.code === 'Escape') {
      if (settingsAt) closeSettings();
      else if (drawer) setDrawer(false);
      else if (panelOpen.get()) panelOpen.set(false);
      else onLeave();
      return;
    }
    if (drawer) {
      if (actionAt('reader', e) === 'list') setDrawer(false);
      return;
    }
    const forwardStep = settings.forward === 'right' ? 1 : -1;
    const move = (direction: 1 | -1) => {
      if (!view.current?.scroll(direction)) turn(direction);
    };
    const actions: Record<ActionId<'reader'>, () => void> = {
      right: () => turn(forwardStep),
      left: () => turn(-forwardStep as 1 | -1),
      next: () => turn(e.shiftKey ? -1 : 1),
      down: () => move(1),
      up: () => move(-1),
      first: () => setPage(1),
      last: () => setPage(total),
      zoomIn: () => view.current?.zoom(1),
      zoomOut: () => view.current?.zoom(-1),
      zoomReset: () => view.current?.zoom(0),
      fullscreen: onFullscreen,
      series: onDetails,
      list: () => setDrawer(true),
      nextChapter: () => openNext(),
      previousChapter: () => openLink(previous),
    };
    const action = actionAt('reader', e);
    if (!action) return;
    // On a focused button, these press it.
    if (
      /^(Space|Enter)$/.test(e.code) &&
      (e.target as HTMLElement).closest('button')
    )
      return;
    e.preventDefault();
    actions[action]();
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey.current?.(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const cover = usePosters()(
    details?.posterURL ?? saved?.posterURL,
    `/${source}/manga/${manga}`,
  );
  const end = (
    <ChapterEnd
      id={progressKey}
      title={title}
      series={details?.title}
      posterURL={cover}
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
    coverURL: cover,
    path: `/${source}/manga/${manga}`,
  });
  return (
    <div
      ref={container}
      className={`absolute inset-0 ${cursor}`}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!drawer) setSettingsAt({ x: e.clientX, y: e.clientY });
      }}
      onClick={releaseFocus}
    >
      {/* Leaves room for the bar, which never covers the page */}
      <div className={`absolute ${AREA[at]}`}>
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

        <div
          data-bar
          className={`top-0 z-20 gap-2 bg-gradient-to-b from-black via-black/85 to-transparent px-5 pb-14 pt-5 ${barClass(top)}`}
          {...reveal('top')}
        >
          <BarHeading
            title={details?.title ?? safeDecode(manga)}
            label={about}
            onBack={onLeave}
          />
        </div>

        <div
          data-bar
          className={`bottom-0 z-20 gap-1 bg-gradient-to-t from-black via-black/85 to-transparent px-2.5 pb-2 pt-14 ${barClass(bottom)}`}
          {...reveal('bottom')}
        >
          <BarButton
            label="Previous chapter"
            hint={previous && chapterLabel(previous.title)}
            keys={keyFor('previousChapter')}
            disabled={!previous}
            onClick={() => openLink(previous)}
          >
            Previous
          </BarButton>
          <BarButton
            label="Next chapter"
            hint={next && chapterLabel(next.title)}
            keys={keyFor('nextChapter')}
            disabled={!next}
            onClick={() => openNext()}
          >
            Next
          </BarButton>
          <span className="!pointer-events-none flex-1" />
          {at === 'hidden' && (
            <span dir="ltr" className="px-3 text-sm tabular-nums">
              {`${shown} / ${total}`}
            </span>
          )}
          <div
            role="group"
            data-tour="bar-zoom"
            aria-label="Zoom"
            className="flex"
          >
            <BarButton
              icon={ZoomOutIcon}
              label="Zoom out"
              keys={keyFor('zoomOut')}
              disabled={zoom.value <= zoom.min}
              onClick={() => view.current?.zoom(-1)}
            />
            <button
              type="button"
              title={`Back to 100% (${keyFor('zoomReset')})`}
              onClick={() => view.current?.zoom(0)}
              className={`${BAR_BUTTON} w-16 tabular-nums`}
            >
              {Math.round(zoom.value * 100)}%
            </button>
            <BarButton
              icon={ZoomInIcon}
              label="Zoom in"
              keys={keyFor('zoomIn')}
              disabled={zoom.value >= zoom.max}
              onClick={() => view.current?.zoom(1)}
            />
          </div>
          <BarButton
            tour="bar-chapters"
            label="Chapters"
            keys={keyFor('list')}
            disabled={!details}
            onClick={() => setDrawer(true)}
          >
            Chapters
          </BarButton>
          <TogetherButton />
          <SettingsButton
            open={!!settingsAt}
            onClick={() =>
              setSettingsAt(settingsAt ? null : cornerOf(container))
            }
          />
          <BarButton
            icon={isFullscreen ? ExitFullscreenIcon : FullscreenIcon}
            label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            keys={keyFor('fullscreen')}
            onClick={onFullscreen}
          />
        </div>
      </div>

      <PlaceStrip
        at={at}
        active={bar}
        now={`${shown}`}
        of={`${total}`}
        {...revealBar}
      >
        <Scrubber
          pages={pages}
          page={shown}
          place={at}
          flow={flowOf(prefs.get(), settings.forward)}
          active={bar}
          onChange={setPage}
        />
      </PlaceStrip>

      <Together
        kind="reading"
        quiet={!top && !bottom}
        page={page}
        here={{
          entry: {
            path,
            series: `/${source}/manga/${encodeURIComponent(manga)}`,
            title: details?.title ?? saved?.title ?? safeDecode(manga),
            label: chapterLabel(title),
            cover: details?.posterURL ?? saved?.posterURL ?? '',
            movie: false,
          },
          place: page,
        }}
        onGo={(doing) =>
          doing.path === path ? setPage(doing.page) : onOpen(doing.path)
        }
      />

      {zoomed && <Note text={zoomed} detail="Zoom" />}
      {settingsAt && (
        <ReaderSettings
          at={settingsAt}
          series={progressKey}
          shown={settings}
          onClose={closeSettings}
        />
      )}

      {details && (
        <ChapterDrawer
          open={drawer}
          series={progressKey}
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
  const go = (path: string, state = opening) =>
    navigate(
      `/${s}/read/${encodeURIComponent(m)}/${encodeURIComponent(path)}`,
      { replace: true, state },
    );
  useChapterTogether({
    series: `/${s}/manga/${encodeURIComponent(m)}`,
    path: n,
    onEntry: (entry: Entry) => go(entry.path, openingOf(entry)),
  });
  const open = (path: string) => {
    const now = party.get();
    const listed = details.data?.chapters.find(
      (one) => safeDecode(one.path) === path,
    );
    // For everyone, if the pages are turned together; then here as for them
    if (now?.kind === 'reading' && now.same) {
      const label = chapterLabel(listed?.title ?? path);
      change({ entry: { ...now.entry, path, label }, place: 1 });
    } else go(path);
  };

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

  const text = chapter.data?.text;
  const images = useChapterImages(
    `${s}/${m}/${n}`,
    text ? undefined : chapter.data?.pages,
  );
  const { current, next, previous } = neighbours(details.data?.chapters, n);
  // A novel's chapters are mostly named in their text only.
  const title =
    (text && chapter.data?.title) || current?.title || chapter.data?.title || n;
  // Nothing shows until the whole chapter is here, so no page makes you wait.
  const empty = (text ?? chapter.data?.pages)?.length === 0;
  // A series read before has its title and cover here already.
  const known = progress.get()[`${s}/${m}`];
  // Or it would open in one view and change to the title's own.
  const isKnown =
    !!details.data ||
    details.error ||
    !!known?.type ||
    !!views.get()[`${s}/${m}`];
  const loaded = text
    ? text.length > 0
    : !!images.pages && !images.missing && isKnown;
  const strip =
    useReaderView(`${s}/${m}`, details.data?.type || known?.type).mode ===
    'strip';
  const { recap, endRecap } = useRecap({
    source: s,
    manga: m,
    path: n,
    title,
    chapter: chapter.data,
    loaded: images.pages,
    strip,
    previous,
    settled: !!details.data || !!details.error,
  });
  // After a long time away it waits until one goes on.
  const ready = loaded && !recap;
  const posterOf = usePosters();

  // The reader handles its own keys once a chapter is showing.
  useEffect(() => {
    if (ready) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
      const held = e.altKey || e.ctrlKey || e.metaKey;
      if (actionAt('reader', e) === 'series' && !held && source) toDetails();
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

  const shared = {
    source: s,
    manga: m,
    path: n,
    title,
    details: details.data,
    isFullscreen,
    onFullscreen: toggleFullscreen,
    onOpen: open,
    onLeave: leave,
    onDetails: toDetails,
  };

  return (
    <div
      ref={container}
      className="relative h-full overflow-hidden bg-black text-ink"
    >
      {ready && text && (
        <TextReader
          key={`${s}/${m}/${n}`}
          text={text}
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...shared}
        />
      )}
      {ready && !text && (
        <Reader
          key={`${s}/${m}/${n}`}
          pages={images.pages!}
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...shared}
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
            <Message
              title={`This chapter has no ${text ? 'text' : 'pages'}`}
              action={back}
            >
              The source hasn't uploaded {text ? 'it' : 'them'} yet.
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
              series={`${s}/${m}`}
              type={details.data?.type || known?.type}
              title={details.data?.title ?? known?.title ?? opening?.title}
              posterURL={posterOf(
                opening?.coverURL ??
                  details.data?.posterURL ??
                  known?.posterURL,
                `/${s}/manga/${m}`,
              )}
              chapter={current || chapter.data ? title : ''}
              settled={images.settled}
              total={chapter.data?.pages.length}
              fraction={images.fraction}
              parts={images.parts}
              recap={recap}
              ready={loaded}
              onStart={endRecap}
              onLeave={leave}
            />
          )}
        </div>
      )}
    </div>
  );
}
