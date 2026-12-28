import { PointerEvent, useState } from 'react';
import { LoadedPage } from '../../lib/chapterImages';
import { Prefs } from '../../lib/store';

/** The strip under the page that the bar lives in, here and while loading */
export const STRIP = 'flex h-6 shrink-0 items-center gap-4 bg-black px-4';
export const segmentGap = (total: number) =>
  total > 60 ? 'gap-px' : 'gap-[3px]';

const PREVIEW_HEIGHT = 208;

/** The page under the pointer; they are all here, so it shows at once. */
function Preview({
  page,
  number,
  at,
}: {
  page: LoadedPage;
  number: number;
  /** Middle of its segment, 0 to 1 from the left */
  at: number;
}) {
  const ratio = page.size ? page.size.w / page.size.h : 0.7;
  const width = Math.min(320, PREVIEW_HEIGHT * ratio);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute bottom-full mb-[68px] -translate-x-1/2 text-center"
      style={{
        left: `clamp(${width / 2}px, ${at * 100}%, calc(100% - ${width / 2}px))`,
      }}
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
 * the bottom edge: thin and faint while reading, full once `active`.
 */
export default function Scrubber({
  pages,
  page,
  forward,
  active,
  onChange,
}: {
  pages: LoadedPage[];
  page: number;
  forward: Prefs['forward'];
  active: boolean;
  onChange: (page: number) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = pages.length;
  const rtl = forward === 'left';

  const color = (n: number) => {
    if (pages[n - 1].failed) return 'border border-ink/70';
    if (n <= page) return 'bg-ink';
    return n === hovered ? 'bg-ink/60' : 'bg-ink/25';
  };

  const pageAt = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const fromLeft = (e.clientX - box.left) / box.width;
    const along = rtl ? 1 - fromLeft : fromLeft;
    return Math.min(total, Math.max(1, Math.ceil(along * total)));
  };
  const middle = hovered ? (hovered - 0.5) / total : 0;

  return (
    <div
      data-tour="bar-place"
      className="relative flex h-full min-w-0 flex-1 cursor-pointer touch-none items-center rounded focus-within:outline focus-within:outline-2 focus-within:outline-ink"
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
        dir={rtl ? 'rtl' : 'ltr'}
        className={`motion-move flex h-1.5 w-full transition-[transform,opacity] duration-150 ease-out ${segmentGap(total)} ${active ? '' : 'scale-y-50 opacity-70'}`}
      >
        {pages.map((item, i) => (
          <span
            key={item.src}
            className={`h-full min-w-0 flex-1 rounded-[2px] ${color(i + 1)}`}
          />
        ))}
      </div>
      {active && hovered && (
        <Preview
          page={pages[hovered - 1]}
          number={hovered}
          at={rtl ? 1 - middle : middle}
        />
      )}
      <input
        type="range"
        aria-label="Page"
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
