import { PointerEvent, useState } from 'react';
import { LoadedPage } from '../../lib/chapterImages';
import {
  BarAt,
  DIRECTION,
  Flow,
  isUpright,
  pageAlong,
} from '../../lib/readerBar';

export const segmentGap = (total: number) =>
  total > 60 ? 'gap-px' : 'gap-[3px]';

const PREVIEW_HEIGHT = 208;

/** Beside the bar, and past the title or the buttons that show there */
const BESIDE = {
  bottom: 'bottom-full mb-[68px] -translate-x-1/2',
  top: 'top-full mt-[72px] -translate-x-1/2',
  left: 'left-full ml-3 -translate-y-1/2',
  right: 'right-full mr-3 -translate-y-1/2',
  hidden: '',
};
/** Of the number under it */
const NUMBER_HEIGHT = 32;

/** The page under the pointer; they are all here, so it shows at once. */
function Preview({
  page,
  number,
  place,
  at,
}: {
  page: LoadedPage;
  number: number;
  place: BarAt;
  /** Middle of its segment, 0 to 1 from the left or the top */
  at: number;
}) {
  const ratio = page.size ? page.size.w / page.size.h : 0.7;
  const width = Math.min(320, PREVIEW_HEIGHT * ratio);
  const upright = isUpright(place);
  const half = (upright ? width / ratio + NUMBER_HEIGHT : width) / 2;
  const along = `clamp(${half}px, ${at * 100}%, calc(100% - ${half}px))`;
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute text-center ${BESIDE[place]}`}
      style={upright ? { top: along } : { left: along }}
    >
      <div
        className="flex items-center justify-center overflow-hidden rounded-md bg-surface shadow-[0_12px_32px_rgb(0_0_0/0.7)] ring-1 ring-ink/25"
        style={{ width, height: width / ratio }}
      >
        {page.failed ? (
          <span className="px-3 text-sm text-muted">Didn&apos;t load</span>
        ) : (
          <img
            src={page.src}
            alt=""
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}
      </div>
      <span className="mt-2 inline-block rounded bg-paper px-2 py-0.5 text-sm font-medium tabular-nums">
        {number}
      </span>
    </div>
  );
}

/**
 * One segment per page; pages that failed to load are hollow. It never leaves
 * its edge: thin and faint while reading, full once `active`.
 */
export default function Scrubber({
  pages,
  page,
  place,
  flow,
  active,
  onChange,
}: {
  pages: LoadedPage[];
  page: number;
  place: BarAt;
  flow: Flow;
  active: boolean;
  onChange: (page: number) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = pages.length;
  const upright = isUpright(place);
  const backwards = flow === 'left' || flow === 'up';

  const color = (n: number) => {
    if (pages[n - 1].failed) return 'border border-ink/70';
    if (n <= page) return 'bg-ink';
    return n === hovered ? 'bg-ink/60' : 'bg-ink/25';
  };

  const pageAt = (e: PointerEvent<HTMLElement>) =>
    pageAlong(
      flow,
      { x: e.clientX, y: e.clientY },
      e.currentTarget.getBoundingClientRect(),
      total,
    );
  const middle = hovered ? (hovered - 0.5) / total : 0;

  return (
    <div
      data-tour="bar-place"
      className={`relative flex min-h-0 min-w-0 flex-1 cursor-pointer touch-none items-center rounded ${upright ? 'w-full flex-col' : 'h-full'} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        onChange(pageAt(e));
      }}
      onPointerMove={(e) => {
        const next = pageAt(e);
        setHovered(next);
        if (e.buttons === 1 && next !== page) onChange(next);
      }}
      onPointerLeave={() => setHovered(null)}
    >
      <div
        aria-hidden
        className={`motion-move flex transition-[transform,opacity] duration-150 ease-out ${upright ? 'h-full w-1.5' : 'h-1.5 w-full'} ${DIRECTION[flow]} ${segmentGap(total)} ${active ? '' : `opacity-70 ${upright ? 'scale-x-50' : 'scale-y-50'}`}`}
      >
        {pages.map((item, i) => (
          <span
            key={item.src}
            className={`min-h-0 min-w-0 flex-1 rounded-[2px] ${color(i + 1)}`}
          />
        ))}
      </div>
      {active && hovered && (
        <Preview
          page={pages[hovered - 1]}
          number={hovered}
          place={place}
          at={backwards ? 1 - middle : middle}
        />
      )}
      <input
        type="range"
        aria-label="Page"
        aria-orientation={upright ? 'vertical' : 'horizontal'}
        aria-valuetext={`${page} of ${total}`}
        min={1}
        max={total}
        value={page}
        onChange={(e) => onChange(Number(e.target.value))}
        // The reader's own shortcuts handle keys; arrows here would double up.
        onKeyDown={(e) => e.preventDefault()}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
    </div>
  );
}
