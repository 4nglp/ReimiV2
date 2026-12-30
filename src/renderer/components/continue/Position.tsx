import { segmentGap } from '../reader/Scrubber';
import { Going, stateOf } from '../../lib/continue';
import { useReaderView } from '../../lib/readerView';

/** More than this and the pages are too thin to tell apart */
const MAX_SEGMENTS = 80;
/** How long the pages take to light up, however many there are */
const LIGHT_UP = 700;
/** Between one page and the next as the shimmer passes over them */
const WAVE = 45;

/** The reader's page bar: the pages read light up one after another */
function Pages({
  item,
  read,
  total,
}: {
  item: Going;
  read: number;
  total: number;
}) {
  const { forward } = useReaderView(item.key, item.type);
  const step = Math.min(50, LIGHT_UP / Math.max(1, read));
  return (
    <span
      aria-hidden
      dir={forward === 'right' ? 'ltr' : 'rtl'}
      className={`flex h-1.5 min-w-0 flex-1 ${segmentGap(total)}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-full min-w-0 flex-1 rounded-[2px] bg-ink/25">
          {i < read && (
            <span
              className="page-in block h-full"
              style={{ animationDelay: `${250 + i * step}ms` }}
            >
              <span
                className="shimmer block h-full rounded-[2px] bg-ink"
                style={{ animationDelay: `${1600 + i * WAVE}ms` }}
              />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

/** The player's line, which runs up to where it was left */
function Line({ share }: { share: number }) {
  return (
    <span
      aria-hidden
      className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/25"
    >
      <span
        className="block h-full overflow-hidden rounded-full"
        style={{ width: `${share * 100}%` }}
      >
        <span className="line-in shimmer-line block h-full rounded-full bg-ink" />
      </span>
    </span>
  );
}

/** Mount it with a `key` per series, so it plays for each */
export default function Position({ item }: { item: Going }) {
  if (!item.position) {
    return <p className="text-sm text-ink/75">{stateOf(item)}</p>;
  }
  return (
    <div className="flex items-center gap-4">
      {item.pages > 0 && item.pages <= MAX_SEGMENTS ? (
        <Pages
          item={item}
          read={Math.round(item.share * item.pages)}
          total={item.pages}
        />
      ) : (
        <Line share={item.share} />
      )}
      <span className="shrink-0 text-sm tabular-nums">{item.position}</span>
    </div>
  );
}
