import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChapterDrawer from '../../components/reader/ChapterDrawer';
import ChapterEnd from '../../components/reader/ChapterEnd';
import Scrambled from '../../components/reader/Scrambled';
import PlaceStrip from '../../components/reader/PlaceStrip';
import TextSettings from '../../components/reader/TextSettings';
import TextView, {
  MAX_ZOOM,
  MIN_ZOOM,
  TextHandle,
} from '../../components/reader/TextView';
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
import { ActionId, actionAt, useKeyNames } from '../../lib/keys';
import useDiscord from '../../lib/discord';
import { useDeleteRead } from '../../lib/downloads';
import { load } from '../../lib/load';
import { readUpTo, syncChapters } from '../../lib/marks';
import { directionOfAll, isScrambled } from '../../lib/novelText';
import { usePosters } from '../../lib/posters';
import { AREA, DIRECTION, flowOf, isUpright } from '../../lib/readerBar';
import { isRead, prefs, progress } from '../../lib/store';
import { isForPanel, panelOpen, useReadTogether } from '../../lib/together';
import {
  chapterLabel,
  percent,
  safeDecode,
  splitChapterTitle,
} from '../../lib/text';
import { numberOf } from '../../sources/elsewhere';
import { mangaSources } from '../../sources/manga';
import { ChapterLink } from '../../types';

/** Scrolling passes many paragraphs a second; the place is saved after it */
const SAVE_AFTER = 400;

/**
 * The reader of novels. Its pages are the paragraphs, so the place is the same
 * at any size of the text; what is shown of it is how much is read.
 */
export default function TextReader({
  source,
  manga,
  path,
  title,
  text,
  details,
  isFullscreen,
  onFullscreen,
  onOpen,
  onLeave,
  onDetails,
}: ReaderProps & { text: string[] }) {
  const settings = prefs.use();
  const { textZoom } = settings;
  const progressKey = `${source}/${manga}`;
  const saved = progress.use()[progressKey];
  const total = text.length;
  const onFinish = useDeleteRead(progressKey, path);

  // Resume where this chapter was left; a finished one starts over.
  const [page, setPage] = useState(() => {
    const last = progress.get()[progressKey];
    if (last?.chapterPath !== path || isRead(last)) return 1;
    // Its text may have changed on the site since.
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
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<TextHandle>(null);

  const { next, previous } = neighbours(details?.chapters, path);

  // Once reading starts, the next chapter is brought in the background.
  const nextPath = next && safeDecode(next.path);
  const reading = page > 1 || total === 1;
  useEffect(() => {
    if (!reading || !nextPath) return;
    load(`chapter:${source}/${manga}/${nextPath}`, () =>
      mangaSources[source].chapter(manga, nextPath),
    ).catch(() => {});
  }, [reading, nextPath, source, manga]);

  /** Going on from the end finishes it; seeing the end doesn't yet. */
  const save = (finished = page > total) => {
    // Without the details there is no title or cover to list it by.
    if (!details) return;
    if (finished) onFinish();
    progress.update((all) => {
      const read = all[progressKey]?.read ?? [];
      return {
        ...all,
        [progressKey]: {
          title: details.title,
          posterURL: details.posterURL,
          chapterPath: path,
          chapterTitle: title,
          page: Math.min(page, total),
          total,
          next: next && { path: safeDecode(next.path), title: next.title },
          newest: all[progressKey]?.newest,
          ended: all[progressKey]?.ended,
          updatedAt: Date.now(),
          read: finished ? readUpTo(details, read, path) : read,
        },
      };
    });
  };
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout> }>();
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    clearTimeout(waiting.current?.timer);
    const write = () => {
      waiting.current = undefined;
      latest.current();
    };
    waiting.current = { timer: setTimeout(write, SAVE_AFTER) };
  }, [details, page, total]);
  useEffect(
    () => () => {
      if (!waiting.current) return;
      clearTimeout(waiting.current.timer);
      latest.current();
    },
    [],
  );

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

  const openLink = (chapter?: ChapterLink) =>
    chapter && onOpen(safeDecode(chapter.path));
  const openNext = () => {
    // From the end straight on, without the screen after it
    if (next && page >= total) save(true);
    openLink(next);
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
    if (/^Page(Up|Down)$/.test(e.code) && !e.ctrlKey) {
      e.preventDefault();
      view.current?.turn(e.code === 'PageDown' ? 1 : -1);
      return;
    }
    const actions: Record<ActionId<'reader'>, () => void> = {
      // There are no pages beside each other.
      right: () => {},
      left: () => {},
      next: () => {
        if (e.shiftKey) view.current?.turn(-1);
        else if (page > total || !view.current?.turn(1)) openNext();
      },
      down: () => view.current?.scroll(1),
      up: () => view.current?.scroll(-1),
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

  const { name } = splitChapterTitle(title);
  const scrambled = useMemo(() => isScrambled(text), [text]);
  const label = chapterLabel(title);
  const read = percent(page, total);
  // It goes the way the text is read, unless it was changed.
  const flow = flowOf(
    settings,
    useMemo(() => (directionOfAll(text) === 'ltr' ? 'right' : 'left'), [text]),
  );
  const upright = isUpright(at);
  const cover = usePosters()(
    details?.posterURL ?? saved?.posterURL,
    `/${source}/manga/${manga}`,
  );
  useDiscord({
    kind: 'reading',
    title: details?.title ?? saved?.title ?? '',
    label,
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
      {/* Leaves room for the bar, which never covers the text */}
      <div className={`absolute ${AREA[at]}`}>
        <TextView
          ref={view}
          text={text}
          page={page}
          onPage={setPage}
          heading={
            <>
              <header className="mb-[2.5em] text-center" dir="auto">
                <p dir="ltr" className="text-base font-medium text-muted">
                  {label}
                </p>
                {name && (
                  <h1 className="mt-2 text-[1.7em] font-bold leading-[1.6]">
                    {name}
                  </h1>
                )}
              </header>
              {scrambled && (
                <Scrambled
                  source={source}
                  names={[details?.title, details?.altTitle].filter(
                    (one): one is string => !!one,
                  )}
                  number={numberOf({ title })}
                />
              )}
            </>
          }
          end={
            <ChapterEnd
              id={progressKey}
              title={title}
              series={details?.title}
              posterURL={cover}
              next={next}
              onNext={openNext}
              onLeave={onDetails}
            />
          }
        />

        <div
          data-bar
          className={`top-0 z-20 gap-2 bg-gradient-to-b from-black via-black/85 to-transparent px-5 pb-14 pt-5 ${barClass(top)}`}
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...reveal('top')}
        >
          <BarHeading
            title={details?.title ?? safeDecode(manga)}
            label={name ? `${label} - ${name}` : label}
            onBack={onLeave}
          />
        </div>

        <div
          data-bar
          className={`bottom-0 z-20 gap-1 bg-gradient-to-t from-black via-black/85 to-transparent px-2.5 pb-2 pt-14 ${barClass(bottom)}`}
          // eslint-disable-next-line react/jsx-props-no-spreading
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
            onClick={openNext}
          >
            Next
          </BarButton>
          <span className="!pointer-events-none flex-1" />
          {at === 'hidden' && (
            <span dir="ltr" className="px-3 text-sm tabular-nums">
              {read}
            </span>
          )}
          <div
            role="group"
            data-tour="bar-zoom"
            aria-label="Size of the text"
            className="flex"
          >
            <BarButton
              icon={ZoomOutIcon}
              label="Smaller text"
              keys={keyFor('zoomOut')}
              disabled={textZoom <= MIN_ZOOM}
              onClick={() => view.current?.zoom(-1)}
            />
            <button
              type="button"
              title={`Back to 100% (${keyFor('zoomReset')})`}
              onClick={() => view.current?.zoom(0)}
              className={`${BAR_BUTTON} w-16 tabular-nums`}
            >
              {Math.round(textZoom * 100)}%
            </button>
            <BarButton
              icon={ZoomInIcon}
              label="Larger text"
              keys={keyFor('zoomIn')}
              disabled={textZoom >= MAX_ZOOM}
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

      {/* eslint-disable-next-line react/jsx-props-no-spreading */}
      <PlaceStrip at={at} active={bar} now={read} {...revealBar}>
        <div
          data-tour="bar-place"
          className={`relative flex min-h-0 min-w-0 flex-1 items-center rounded ${upright ? 'w-full flex-col' : 'h-full'} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink`}
        >
          <div
            aria-hidden
            className={`motion-move flex overflow-hidden rounded-[2px] bg-ink/25 transition-[transform,opacity] duration-150 ease-out ${upright ? 'h-full w-1.5' : 'h-1.5 w-full'} ${DIRECTION[flow]} ${bar ? '' : `opacity-70 ${upright ? 'scale-x-50' : 'scale-y-50'}`}`}
          >
            <span className="shrink-0 bg-ink" style={{ flexBasis: read }} />
          </div>
          <input
            type="range"
            dir={flow === 'left' || flow === 'up' ? 'rtl' : 'ltr'}
            aria-label="Place in the chapter"
            aria-orientation={upright ? 'vertical' : 'horizontal'}
            aria-valuetext={read}
            min={1}
            max={total}
            value={Math.min(page, total)}
            onChange={(e) => setPage(Number(e.target.value))}
            // The reader's own shortcuts handle keys; here they'd double up.
            onKeyDown={(e) => e.preventDefault()}
            style={{ writingMode: upright ? 'vertical-lr' : undefined }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
      </PlaceStrip>

      <Together
        kind="reading"
        isText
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

      {settingsAt && <TextSettings at={settingsAt} onClose={closeSettings} />}

      {details && (
        <ChapterDrawer
          open={drawer}
          series={progressKey}
          chapters={details.chapters}
          current={path}
          position={read}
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
