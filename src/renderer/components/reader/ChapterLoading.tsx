import { useEffect, useRef } from 'react';
import ChapterCard from './ChapterCard';
import LastTime from './LastTime';
import PlaceStrip from './PlaceStrip';
import { segmentGap } from './Scrubber';
import { BarButton } from '../ui/Bar';
import Cover from '../ui/Cover';
import { BackIcon } from '../ui/icons';
import { Recap } from '../../lib/recap';
import {
  AREA,
  DIRECTION,
  flowOf,
  isUpright,
  placeOf,
} from '../../lib/readerBar';
import { useReaderView } from '../../lib/readerView';
import { prefs } from '../../lib/store';
import { chapterLabel, splitChapterTitle } from '../../lib/text';

const COVER = 'h-full w-full !rounded-lg';

/**
 * The reader before its pages are here: Back and the page bar are where the
 * reader has them, and the cover takes on its color as the pages come in.
 */
export default function ChapterLoading({
  series,
  type,
  title,
  posterURL,
  chapter,
  settled,
  total,
  fraction,
  parts,
  recap,
  ready,
  onStart,
  onLeave,
}: {
  /** `<source>/<manga>` */
  series: string;
  type?: string;
  title?: string;
  posterURL?: string;
  chapter: string;
  settled: number;
  /** Unknown until the chapter's page list arrives */
  total?: number;
  fraction: number;
  /** How much of each page is here, 0 to 1 */
  parts: number[];
  /** What was read last; it then waits for `onStart` */
  recap: Recap | null;
  ready: boolean;
  onStart: () => void;
  onLeave: () => void;
}) {
  const { forward } = useReaderView(series, type);
  const settings = prefs.use();
  const at = placeOf(settings);
  const upright = isUpright(at);
  const { name } = splitChapterTitle(chapter);
  const segments = total
    ? Array.from({ length: total }, (_, i) => parts[i] ?? 0)
    : [Number(ready)];

  // So that Enter and Space go on
  const start = useRef<HTMLButtonElement>(null);
  const waits = !!recap && ready;
  useEffect(() => {
    if (waits) start.current?.focus({ preventScroll: true });
  }, [waits]);

  return (
    // Prefetched chapters open at once, so this waits before appearing.
    <div className="fade-in absolute inset-0 [animation-delay:150ms]">
      <div className={`absolute flex flex-col justify-center ${AREA[at]}`}>
        <div className="absolute left-5 top-5">
          <BarButton
            icon={BackIcon}
            label="Back"
            keys="Esc"
            onClick={onLeave}
          />
        </div>

        {recap ? (
          <LastTime
            recap={recap}
            forward={forward}
            title={title}
            heading={chapter && chapterLabel(chapter)}
            name={name}
            action={
              <button
                ref={start}
                type="button"
                disabled={!ready}
                onClick={onStart}
                className="btn btn-primary min-w-44 shrink-0"
              >
                {ready ? 'Start reading' : 'Loading'}
              </button>
            }
          />
        ) : (
          <ChapterCard
            cover={
              <>
                <Cover
                  src={posterURL ?? ''}
                  title={title ?? ''}
                  eager
                  className={`${COVER} opacity-35 grayscale`}
                />
                {posterURL && (
                  <div
                    aria-hidden
                    className="motion-move absolute inset-0 transition-[clip-path] duration-500 ease-out"
                    style={{
                      clipPath: `inset(${(1 - fraction) * 100}% 0 0 0)`,
                    }}
                  >
                    <Cover src={posterURL} title="" eager className={COVER} />
                  </div>
                )}
              </>
            }
            above={<bdi>{title}</bdi>}
            heading={<bdi>{chapter && chapterLabel(chapter)}</bdi>}
            name={name}
          >
            {/* The room ChapterEnd's buttons take, so the text doesn't move */}
            <div aria-hidden className="mt-8 h-11" />
          </ChapterCard>
        )}
      </div>

      <PlaceStrip
        at={at}
        active={false}
        now={total && !ready ? `${settled}` : ''}
        of={total && !ready ? `${total}` : ''}
      >
        <div
          role="progressbar"
          aria-label="Loading chapter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(fraction * 100)}
          className={`flex min-h-0 min-w-0 flex-1 ${upright ? 'w-1.5' : 'h-1.5'} ${DIRECTION[flowOf(settings, forward)]} ${segmentGap(segments.length)}`}
        >
          {segments.map((part, i) => (
            <span
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              className="min-h-0 min-w-0 flex-1 overflow-hidden rounded-[2px] bg-ink/20"
            >
              <span
                className="block h-full bg-ink transition-opacity duration-300 ease-out"
                style={{ opacity: part }}
              />
            </span>
          ))}
        </div>
      </PlaceStrip>
    </div>
  );
}
