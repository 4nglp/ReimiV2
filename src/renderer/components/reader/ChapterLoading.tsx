import ChapterCard from './ChapterCard';
import { STRIP, segmentGap } from './Scrubber';
import Cover from '../ui/Cover';
import { BackIcon } from '../ui/icons';
import { prefs } from '../../lib/store';
import { chapterLabel, splitChapterTitle } from '../../lib/text';

const COVER = 'h-full w-full !rounded-lg';

/**
 * The reader before its pages are here: Back and the page bar are where the
 * reader has them, and the cover takes on its color as the pages come in.
 */
export default function ChapterLoading({
  title,
  posterURL,
  chapter,
  settled,
  total,
  fraction,
  parts,
  onLeave,
}: {
  title?: string;
  posterURL?: string;
  chapter: string;
  settled: number;
  /** Unknown until the chapter's page list arrives */
  total?: number;
  fraction: number;
  /** How much of each page is here, 0 to 1 */
  parts: number[];
  onLeave: () => void;
}) {
  const { forward } = prefs.use();
  const { name } = splitChapterTitle(chapter);
  const segments = total
    ? Array.from({ length: total }, (_, i) => parts[i] ?? 0)
    : [0];

  return (
    // Prefetched chapters open at once, so this waits before appearing.
    <div className="fade-in absolute inset-0 flex flex-col [animation-delay:150ms]">
      <div className="absolute inset-x-0 top-0 flex h-16 items-center px-5">
        <button
          type="button"
          title="Back (Esc)"
          onClick={onLeave}
          className="btn -ms-2 px-3 text-muted hover:text-ink"
        >
          <BackIcon aria-hidden className="h-[18px] w-[18px]" />
          Back
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center">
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
                  style={{ clipPath: `inset(${(1 - fraction) * 100}% 0 0 0)` }}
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
      </div>

      <div className={STRIP}>
        <div
          role="progressbar"
          aria-label="Loading chapter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(fraction * 100)}
          dir={forward === 'right' ? 'ltr' : 'rtl'}
          className={`flex h-1.5 min-w-0 flex-1 ${segmentGap(segments.length)}`}
        >
          {segments.map((part, i) => (
            <span
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              className="h-full min-w-0 flex-1 overflow-hidden rounded-[2px] bg-ink/20"
            >
              <span
                className="block h-full bg-ink transition-opacity duration-300 ease-out"
                style={{ opacity: part }}
              />
            </span>
          ))}
        </div>
        <p className="min-w-12 text-end text-xs tabular-nums text-muted">
          {total ? `${settled} / ${total}` : ''}
        </p>
      </div>
    </div>
  );
}
