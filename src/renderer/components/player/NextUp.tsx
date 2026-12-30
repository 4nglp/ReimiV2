import useCountdown from './useCountdown';
import Still from '../anime/Still';
import { BLURRED, HiddenName, ShowPicture } from '../ui/Spoiler';
import { useKeyNames } from '../../lib/keys';
import { spoilerId, useHidden } from '../../lib/spoilers';

/** Offered over the credits; once the episode ends it starts by itself */
export default function NextUp({
  path,
  label,
  name = '',
  posterURL,
  seen,
  ended,
  onPlay,
  onDismiss,
}: {
  path: string;
  label: string;
  name?: string;
  posterURL: string;
  /** It was watched before, so it gives nothing away */
  seen: boolean;
  ended: boolean;
  onPlay: () => void;
  onDismiss: () => void;
}) {
  const keyFor = useKeyNames('player');
  const id = spoilerId('', path);
  const hidden = useHidden()(id, !seen);
  const left = useCountdown(ended, onPlay);

  return (
    <section
      aria-label="Next episode"
      className="rise-in flex w-[440px] items-center gap-4 rounded-xl border border-line bg-paper p-3 shadow-[0_16px_40px_rgb(0_0_0/0.6)]"
    >
      <span className="group relative block w-44 shrink-0">
        <Still
          path={path}
          src={posterURL}
          title={label}
          className={`aspect-video w-full ${hidden ? BLURRED : ''}`}
        />
        {hidden && <ShowPicture id={id} label={label} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm tabular-nums text-muted">
          {ended ? `Starts in ${left}` : 'Up next'}
        </p>
        <p className="font-semibold leading-6">
          <bdi>{label}</bdi>
        </p>
        {hidden && name ? (
          <HiddenName
            id={id}
            label={label}
            name={name}
            className="block truncate text-sm text-muted"
          />
        ) : (
          <bdi className="block truncate text-sm text-muted">{name}</bdi>
        )}
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            title={`Play (${keyFor('skip')})`}
            onClick={onPlay}
            className="btn btn-primary h-9 gap-1.5 px-3.5 text-sm"
          >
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
