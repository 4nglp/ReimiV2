import {
  ReactNode,
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { PAUSE, directionIn, directionOfAll } from '../../lib/novelText';
import useScrollSpeed, { scrollFactor } from '../../lib/scrollSpeed';
import { prefs } from '../../lib/store';

export type TextHandle = {
  scroll: (direction: 1 | -1) => void;
  /** A screen on or back; false when there is nothing further that way */
  turn: (direction: 1 | -1) => boolean;
  /** 0 is back to 100% */
  zoom: (direction: 1 | -1 | 0) => void;
};

export const MIN_ZOOM = 0.7;
export const MAX_ZOOM = 2;
export const STEP = 0.1;
/** Of the text at 100%, in pixels */
export const SIZE = 20;
/** Room left above a paragraph that is gone back to */
const ABOVE = 40;
/** What stays in sight from one screen to the next */
const OVERLAP = 72;

const Paragraphs = memo(function Paragraphs({
  text,
  direction,
}: {
  text: string[];
  direction: 'ltr' | 'rtl';
}) {
  const side = direction === 'ltr' ? 'text-left' : 'text-right';
  return (
    <>
      {text.map((paragraph, i) =>
        paragraph === PAUSE ? (
          <p
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            data-paragraph
            aria-hidden
            className="mb-[1.1em] text-center tracking-[0.5em] text-muted"
          >
            {PAUSE}
          </p>
        ) : (
          <p
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            data-paragraph
            dir={directionIn(direction, paragraph)}
            className={`mb-[1.1em] [overflow-wrap:anywhere] ${side}`}
          >
            {paragraph}
          </p>
        ),
      )}
    </>
  );
});

type TextViewProps = {
  heading: ReactNode;
  text: string[];
  /** The paragraph at the top; the last one once the end is in sight */
  page: number;
  end: ReactNode;
  onPage: (page: number) => void;
};

/** A chapter of text in one column, scrolled through */
const TextView = forwardRef<TextHandle, TextViewProps>(function TextView(
  { heading, text, page, end, onPage },
  ref,
) {
  const reads = useMemo(() => directionOfAll(text), [text]);
  const scroller = useRef<HTMLDivElement>(null);
  useScrollSpeed(scroller);
  const article = useRef<HTMLElement>(null);
  const closing = useRef<HTMLDivElement>(null);
  const paragraphs = useRef<HTMLElement[]>([]);
  /** The page last seen by scrolling, to tell jumps apart from scrolling */
  const visible = useRef(0);
  /** What is at the top: a paragraph, and how much of it is past */
  const place = useRef({ index: 0, share: 0 });
  const { textZoom, textSpacing, textWidth } = prefs.use();

  const report = useRef(onPage);
  report.current = onPage;

  const see = () => {
    const { scrollTop, clientHeight } = scroller.current!;
    const list = paragraphs.current;
    const line = scrollTop + ABOVE;
    let low = 0;
    let high = list.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (list[middle].offsetTop + list[middle].offsetHeight > line)
        high = middle;
      else low = middle + 1;
    }
    const { offsetTop, offsetHeight } = list[low];
    place.current = { index: low, share: (line - offsetTop) / offsetHeight };

    const last = list[list.length - 1];
    let now = low + 1;
    if (closing.current!.offsetTop < scrollTop + clientHeight / 2) {
      now = list.length + 1;
    } else if (last.offsetTop + last.offsetHeight <= scrollTop + clientHeight) {
      now = list.length;
    }
    if (now === visible.current) return;
    visible.current = now;
    report.current(now);
  };

  useLayoutEffect(() => {
    paragraphs.current = [
      ...article.current!.querySelectorAll<HTMLElement>('[data-paragraph]'),
    ];
  }, [text]);

  // Where it was left, and wherever the bar or a key goes
  useLayoutEffect(() => {
    if (page === visible.current) return;
    visible.current = page;
    const el = scroller.current!;
    const list = paragraphs.current;
    if (page <= 1) el.scrollTop = 0;
    else if (page > list.length) el.scrollTop = closing.current!.offsetTop;
    else if (page === list.length) {
      const last = list[page - 1];
      el.scrollTop =
        last.offsetTop + last.offsetHeight - el.clientHeight + ABOVE;
    } else el.scrollTop = list[page - 1].offsetTop - ABOVE;
    see();
  }, [page]);

  // The same words stay at the top when the size of anything changes.
  useLayoutEffect(() => {
    const el = scroller.current!;
    let size = '';
    const observer = new ResizeObserver(() => {
      const now = `${article.current!.offsetWidth} ${article.current!.offsetHeight} ${el.clientHeight}`;
      const first = !size;
      if (now === size) return;
      size = now;
      if (first) return;
      const { index, share } = place.current;
      const { offsetTop, offsetHeight } = paragraphs.current[index];
      // At the very beginning the heading stays in sight.
      if (el.scrollTop > 0) {
        el.scrollTop = offsetTop + share * offsetHeight - ABOVE;
      }
      see();
    });
    observer.observe(el);
    observer.observe(article.current!);
    return () => observer.disconnect();
  }, []);

  const zoomTo = (wanted: number) => {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, wanted));
    prefs.update((all) => ({ ...all, textZoom: next }));
  };

  useImperativeHandle(ref, () => ({
    scroll: (direction) => {
      const el = scroller.current!;
      el.scrollTop += direction * el.clientHeight * 0.2 * scrollFactor();
    },
    turn: (direction) => {
      const el = scroller.current!;
      const before = el.scrollTop;
      el.scrollTop += direction * (el.clientHeight - OVERLAP);
      return Math.abs(el.scrollTop - before) > 1;
    },
    zoom: (direction) =>
      zoomTo(
        // To the next round number
        direction ? Math.round((textZoom + direction * STEP) * 10) / 10 : 1,
      ),
  }));

  // React attaches wheel listeners as passive, so preventDefault needs this.
  const onWheel = useRef<(e: WheelEvent) => void>();
  onWheel.current = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    // Touchpads send many small steps where a mouse sends one.
    zoomTo(textZoom + Math.max(-STEP, Math.min(STEP, -e.deltaY / 200)));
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
      onScroll={see}
      className="absolute inset-0 overflow-y-auto [overflow-anchor:none]"
    >
      <article
        ref={article}
        dir={reads}
        className="mx-auto box-content max-w-[calc(100%-64px)] pb-16 pt-24 text-ink/90"
        style={{
          width: textWidth,
          fontSize: SIZE * textZoom,
          lineHeight: textSpacing,
        }}
      >
        {heading}
        <Paragraphs text={text} direction={reads} />
      </article>
      <div ref={closing} dir="ltr">
        {end}
      </div>
    </div>
  );
});

export default TextView;
