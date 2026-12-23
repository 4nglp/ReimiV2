import { useEffect, useState } from 'react';
import Cover from '../ui/Cover';
import { PlayIcon } from '../ui/icons';

/** Seconds between the end of an episode and the next one */
const COUNTDOWN = 8;

/** Offered over the credits; once the episode ends it starts by itself */
export default function NextUp({
  label,
  name = '',
  posterURL,
  ended,
  onPlay,
  onDismiss,
}: {
  label: string;
  name?: string;
  posterURL: string;
  ended: boolean;
  onPlay: () => void;
  onDismiss: () => void;
}) {
  const [left, setLeft] = useState(COUNTDOWN);

  useEffect(() => {
    if (!ended) {
      setLeft(COUNTDOWN);
      return undefined;
    }
    if (left === 0) {
      onPlay();
      return undefined;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [ended, left]);

  return (
    <section
      aria-label="Next episode"
      className="rise-in flex w-[440px] items-center gap-4 rounded-xl border border-line bg-paper p-3 shadow-[0_16px_40px_rgb(0_0_0/0.6)]"
    >
      <Cover
        src={posterURL}
        title={label}
        className="aspect-video w-44 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm tabular-nums text-muted">
          {ended ? `Starts in ${left}` : 'Up next'}
        </p>
        <p className="font-semibold leading-6">
          <bdi>{label}</bdi>
        </p>
        <bdi className="block truncate text-sm text-muted">{name}</bdi>
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            title="Play (Enter)"
            onClick={onPlay}
            className="btn btn-primary h-9 gap-1.5 px-3.5 text-sm"
          >
            <PlayIcon aria-hidden className="h-4 w-4" />
            Play
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="btn btn-quiet h-9 px-3.5 text-sm"
          >
            {ended ? 'Cancel' : 'Not now'}
          </button>
        </div>
      </div>
    </section>
  );
}
