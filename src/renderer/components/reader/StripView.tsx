import {
  ReactNode,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import PageImage from './PageImage';
import useDragScroll from './useDragScroll';
import { LoadedPage } from '../../lib/chapterImages';
import useScrollSpeed, { scrollFactor } from '../../lib/scrollSpeed';
import { prefs } from '../../lib/store';
import { ViewHandle, Zoom } from './PagedView';

type StripViewProps = {
  pages: LoadedPage[];
  page: number;
  end: ReactNode;
  onPage: (page: number) => void;
  onZoom: (zoom: Zoom) => void;
};

/** The strip's width at 100% */
const WIDTH = 860;
const MIN_ZOOM = 0.5;
const STEP = 0.1;

const StripView = forwardRef<ViewHandle, StripViewProps>(function StripView(
  { pages, page, end, onPage, onZoom },
  ref,
) {
  const scroller = useRef<HTMLDivElement>(null);
  useDragScroll(scroller);
  useScrollSpeed(scroller);
  /** The page last seen by scrolling, to tell jumps apart from scrolling */
  const visible = useRef(0);
  const { stripZoom } = prefs.use();
  /** As wide as the window */
  const [max, setMax] = useState(stripZoom);
  const zoom = Math.min(stripZoom, max);
  /** What to hold still while zooming: a page, and how far down it */
  const anchor = useRef<{ el: Element; share: number; y: number }>();

  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => setMax(Math.max(MIN_ZOOM, el.clientWidth / WIDTH));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (page === visible.current) return;
    visible.current = page;
    scroller.current?.querySelector(`[data-page="${page}"]`)?.scrollIntoView();
  }, [page]);

  useLayoutEffect(() => {
    if (!anchor.current) return;
    const { el, share, y } = anchor.current;
    const { top, height } = el.getBoundingClientRect();
    scroller.current!.scrollTop += top + share * height - y;
    anchor.current = undefined;
  }, [zoom]);

  const report = useRef({ onPage, onZoom });
  report.current = { onPage, onZoom };
  useEffect(() => {
    report.current.onZoom({ value: zoom, min: MIN_ZOOM, max });
  }, [zoom, max]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const middle = entries.find((entry) => entry.isIntersecting);
        if (!middle) return;
        visible.current = Number((middle.target as HTMLElement).dataset.page);
        report.current.onPage(visible.current);
      },
      { root: scroller.current, rootMargin: '-50% 0px -50% 0px' },
    );
    scroller
      .current!.querySelectorAll('[data-page]')
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pages]);

  const zoomTo = (wanted: number, y = scroller.current!.clientHeight / 2) => {
    const next = Math.max(MIN_ZOOM, Math.min(max, wanted));
    if (next === zoom) return;
    const el = [...scroller.current!.querySelectorAll('[data-page]')].find(
      (item) => item.getBoundingClientRect().bottom > y,
    );
    if (el) {
      const { top, height } = el.getBoundingClientRect();
      anchor.current = { el, share: (y - top) / height, y };
    }
    prefs.update((all) => ({ ...all, stripZoom: next }));
  };

  useImperativeHandle(ref, () => ({
    scroll: (direction) => {
      const el = scroller.current!;
      el.scrollTop += direction * el.clientHeight * 0.2 * scrollFactor();
      return true;
    },
    zoom: (direction) =>
      zoomTo(
        // To the next round number
        direction ? Math.round((zoom + direction * STEP) * 10) / 10 : 1,
      ),
  }));

  // React attaches wheel listeners as passive, so preventDefault needs this.
  const onWheel = useRef<(e: WheelEvent) => void>();
  onWheel.current = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    // Touchpads send many small steps where a mouse sends one.
    const step = Math.max(-STEP, Math.min(STEP, -e.deltaY / 200));
    zoomTo(zoom + step, e.clientY);
  };
  useEffect(() => {
    const el = scroller.current!;
    const listener = (e: WheelEvent) => onWheel.current?.(e);
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, []);

  return (
    <div
      ref={scroller}
      className="absolute inset-0 overflow-y-auto [overflow-anchor:none]"
    >
      <div className="mx-auto max-w-full" style={{ width: WIDTH * zoom }}>
        {pages.map((item, i) => (
          <div key={item.src} data-page={i + 1}>
            <PageImage
              page={item}
              number={i + 1}
              className="block w-full"
              style={item.size && { aspectRatio: item.size.w / item.size.h }}
              onRecover={() => {}}
            />
          </div>
        ))}
      </div>
      {/* Not zoomed: its text has to fit */}
      <div data-page={pages.length + 1}>{end}</div>
    </div>
  );
});

export default StripView;
