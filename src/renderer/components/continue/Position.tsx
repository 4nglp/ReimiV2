import { segmentGap } from '../reader/Scrubber';
import { Going } from '../../lib/continue';
import { prefs } from '../../lib/store';

/** More than this and the pages are too thin to tell apart */
const MAX_SEGMENTS = 80;

/** The reader's page bar for a chapter, the player's line for an episode */
export default function Position({ item }: { item: Going }) {
  const { forward } = prefs.use();
  if (!item.position) return <p className="text-sm text-ink/75">Up next</p>;
  const total = item.pages > 0 && item.pages <= MAX_SEGMENTS ? item.pages : 1;
  // A single one is a line, filled part of the way.
  const done = item.share * total;
  return (
    <div className="flex items-center gap-4">
      <span
        aria-hidden
        dir={item.kind === 'anime' || forward === 'right' ? 'ltr' : 'rtl'}
        className={`fill-in flex h-1.5 min-w-0 flex-1 ${segmentGap(total)}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className="h-full min-w-0 flex-1 overflow-hidden rounded-[2px] bg-ink/25"
          >
            <span
              className="block h-full bg-ink"
              style={{
                width: `${Math.min(1, Math.max(0, done - i)) * 100}%`,
              }}
            />
          </span>
        ))}
      </span>
      <span className="shrink-0 text-sm tabular-nums">{item.position}</span>
    </div>
  );
}
