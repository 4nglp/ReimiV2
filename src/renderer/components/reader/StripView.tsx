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
import { LoadedPage } from '../../lib/chapterImages';
import { ViewHandle } from './PagedView';

type StripViewProps = {
  pages: LoadedPage[];
  page: number;
  end: ReactNode;
  onPage: (page: number) => void;
};

const StripView = forwardRef<ViewHandle, StripViewProps>(function StripView(
  { pages, page, end, onPage },
  ref,
) {
  const scroller = useRef<HTMLDivElement>(null);
  /** The page last seen by scrolling, to tell jumps apart from scrolling */
  const visible = useRef(0);
  const [width, setWidth] = useState(860);

  useLayoutEffect(() => {
    if (page === visible.current) return;
    visible.current = page;
    scroller.current?.querySelector(`[data-page="${page}"]`)?.scrollIntoView();
  }, [page]);

  const report = useRef(onPage);
  report.current = onPage;
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const middle = entries.find((entry) => entry.isIntersecting);
        if (!middle) return;
        visible.current = Number((middle.target as HTMLElement).dataset.page);
        report.current(visible.current);
      },
      { root: scroller.current, rootMargin: '-50% 0px -50% 0px' },
    );
    scroller
      .current!.querySelectorAll('[data-page]')
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pages]);

  useImperativeHandle(ref, () => ({
    scroll: (direction) => {
      const el = scroller.current!;
      el.scrollTop += direction * el.clientHeight * 0.2;
      return true;
    },
    zoom: (direction) =>
      setWidth((w) => Math.min(1800, Math.max(480, w + direction * 100))),
  }));

  return (
    <div ref={scroller} className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto max-w-full" style={{ width }}>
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
        <div data-page={pages.length + 1}>{end}</div>
      </div>
    </div>
  );
});

export default StripView;
