import {
  PointerEvent,
  ReactNode,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  forwardRef,
} from 'react';
import PageImage from './PageImage';
import { LoadedPage } from '../../lib/chapterImages';
import useScrollSpeed, { scrollFactor } from '../../lib/scrollSpeed';
import { Prefs } from '../../lib/store';

export type ViewHandle = {
  /** Scrolls within the page; false when already at that edge */
  scroll: (direction: 1 | -1) => boolean;
  /** 0 goes back to 100% */
  zoom: (direction: 1 | -1 | 0) => void;
};

/** 1 is 100% */
export type Zoom = { value: number; min: number; max: number };

type PagedViewProps = {
  pages: LoadedPage[];
  /** 1-based; pages.length + 1 is the end card */
  page: number;
  fit: Prefs['fit'];
  forward: Prefs['forward'];
  end: ReactNode;
  onTurn: (step: 1 | -1) => void;
  onZoom: (zoom: Zoom) => void;
};

type Size = { w: number; h: number };

/** Neighbours stay mounted so turning to them needs no decoding */
const DECODE_AHEAD = 2;
const MAX_ZOOM = 4;
const COMFORT_WIDTH = 1100;
/** Of the wheel: the least between two pages, and what a mouse sends at once */
const TURN_PAUSE = 150;
const NOTCH = 50;
/** So long without moving is a new movement */
const REST = 120;

const PagedView = forwardRef<ViewHandle, PagedViewProps>(function PagedView(
  { pages, page, fit, forward, end, onTurn, onZoom },
  ref,
) {
  const stage = useRef<HTMLDivElement>(null);
  useScrollSpeed(stage);
  const [view, setView] = useState<Size>({ w: 0, h: 0 });
  const [recovered, setRecovered] = useState<Record<number, Size>>({});
  const [zoom, setZoom] = useState(1);
  /** The point to hold still while zooming, as fractions of the content */
  const anchor = useRef<{ x: number; y: number; px: number; py: number }>();
  /** When it last turned the page, and when it last moved at all */
  const wheel = useRef({ turned: -Infinity, last: -Infinity });
  const drag = useRef<{ x: number; y: number; moved: boolean }>();

  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setView({ w: el.clientWidth, h: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    stage.current?.scrollTo(0, 0);
  }, [page]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || !anchor.current) return;
    const { x, y, px, py } = anchor.current;
    el.scrollLeft = x * el.scrollWidth - px;
    el.scrollTop = y * el.scrollHeight - py;
    anchor.current = undefined;
  }, [zoom]);

  const report = useRef(onZoom);
  report.current = onZoom;
  useEffect(() => {
    report.current({ value: zoom, min: 1, max: MAX_ZOOM });
  }, [zoom]);

  const zoomBy = (direction: 1 | -1, point?: { x: number; y: number }) => {
    const el = stage.current!;
    const px = point?.x ?? el.clientWidth / 2;
    const py = point?.y ?? el.clientHeight / 2;
    const next = Math.min(
      MAX_ZOOM,
      Math.max(1, zoom * (direction > 0 ? 1.15 : 1 / 1.15)),
    );
    if (next === zoom) return;
    anchor.current = {
      x: (el.scrollLeft + px) / el.scrollWidth,
      y: (el.scrollTop + py) / el.scrollHeight,
      px,
      py,
    };
    setZoom(next < 1.02 ? 1 : next);
  };

  useImperativeHandle(ref, () => ({
    scroll: (direction) => {
      const el = stage.current!;
      const before = el.scrollTop;
      el.scrollTop += direction * el.clientHeight * 0.15 * scrollFactor();
      return el.scrollTop !== before;
    },
    zoom: (direction) => (direction ? zoomBy(direction) : setZoom(1)),
  }));

  /**
   * The browser scrolls a page that is larger than the window. One that is in
   * sight as a whole has nothing to scroll, so there it turns the page, but
   * never leaves the chapter.
   */
  const wheelOn = ({ deltaY, timeStamp }: WheelEvent) => {
    if (fit !== 'screen' || zoom > 1 || !deltaY) return;
    const { turned, last } = wheel.current;
    wheel.current.last = timeStamp;
    if (timeStamp - turned < TURN_PAUSE) return;
    // A touchpad goes on for a while after the fingers have left it.
    if (Math.abs(deltaY) < NOTCH && timeStamp - last < REST) return;
    const step = deltaY > 0 ? 1 : -1;
    if (page + step < 1 || page + step > pages.length + 1) return;
    wheel.current.turned = timeStamp;
    onTurn(step);
  };

  // React attaches wheel listeners as passive, so preventDefault needs this.
  const onWheel = useRef<(e: WheelEvent) => void>();
  onWheel.current = (e) => {
    if (!e.ctrlKey) {
      wheelOn(e);
      return;
    }
    e.preventDefault();
    if (page > pages.length) return;
    zoomBy(e.deltaY < 0 ? 1 : -1, { x: e.clientX, y: e.clientY });
  };
  useEffect(() => {
    const el = stage.current!;
    const listener = (e: WheelEvent) => onWheel.current?.(e);
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, []);

  const widthOf = (index: number) => {
    const size = pages[index].size ?? recovered[index];
    if (!size || !view.w) return undefined;
    const base =
      fit === 'screen'
        ? Math.min(view.w, view.h * (size.w / size.h))
        : Math.min(
            view.w,
            // Spreads get the full width; single pages stop at a readable one.
            size.w > size.h ? view.w : COMFORT_WIDTH,
          );
    return base * zoom;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 5) return;
    stage.current!.scrollBy(-dx, -dy);
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = drag.current;
    drag.current = undefined;
    if (!start || start.moved) return;
    const side = e.clientX > window.innerWidth / 2 ? 'right' : 'left';
    onTurn(side === forward ? 1 : -1);
  };

  const atEnd = page > pages.length;

  return (
    <div
      ref={stage}
      className={`absolute inset-0 flex touch-none select-none overflow-auto [scrollbar-width:none] ${zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = undefined;
      }}
    >
      {atEnd && <div className="m-auto">{end}</div>}
      {pages.map((item, i) => {
        const number = i + 1;
        if (number < page - 1 || number > page + DECODE_AHEAD) return null;
        const width = widthOf(i);
        return (
          <div
            key={item.src}
            className={number === page ? 'm-auto shrink-0' : 'hidden'}
          >
            <PageImage
              page={item}
              number={number}
              className="block max-w-none"
              style={width ? { width } : { visibility: 'hidden' }}
              onRecover={(size) =>
                setRecovered((prev) => ({ ...prev, [i]: size }))
              }
            />
          </div>
        );
      })}
    </div>
  );
});

export default PagedView;
