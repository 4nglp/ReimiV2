import useCountdown from './useCountdown';
import {
  CloseIcon,
  FullscreenIcon,
  Icon,
  PauseIcon,
  PlayIcon,
} from '../ui/icons';

const SHOWN =
  'opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100';

function RoundButton({
  icon: ButtonIcon,
  label,
  onClick,
  className = 'h-9 w-9',
}: {
  icon: Icon;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`pointer-events-auto flex shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-ink/20 ${className}`}
    >
      <ButtonIcon aria-hidden className="h-5 w-5" />
    </button>
  );
}

/** Once an episode has ended, the next one starts by itself here too. */
function Next({ ended, onPlay }: { ended: boolean; onPlay: () => void }) {
  const left = useCountdown(ended, onPlay);
  return (
    <button
      type="button"
      onClick={onPlay}
      className="btn btn-primary pointer-events-auto h-9 px-3.5 text-sm tabular-nums"
    >
      {ended ? `Next in ${left}` : 'Next episode'}
    </button>
  );
}

/** What lies over the picture while it is small. All but the line waits for the pointer. */
export default function MiniControls({
  title,
  label,
  share,
  playing,
  skip,
  ended,
  onToggle,
  onNext,
  onOpen,
  onClose,
}: {
  title: string;
  label: string;
  /** How far it is, from 0 to 1 */
  share: number;
  playing: boolean;
  /** While there is something to skip */
  skip?: { kind: string; onSkip: () => void };
  ended: boolean;
  /** Missing where it can't be controlled from here */
  onToggle?: () => void;
  /** While the next episode is offered */
  onNext?: () => void;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <>
      {onToggle && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Open the player"
          onClick={onOpen}
          className="absolute inset-0 z-20 cursor-pointer"
        />
      )}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start gap-1 bg-gradient-to-b from-black/85 to-transparent p-2 pb-8 ps-3 ${SHOWN}`}
      >
        <div className="min-w-0 flex-1 pt-1">
          <bdi className="block truncate text-sm font-semibold leading-5">
            {title}
          </bdi>
          <bdi className="block truncate text-xs leading-4 text-ink/75">
            {label}
          </bdi>
        </div>
        <RoundButton
          icon={FullscreenIcon}
          label="Open the player"
          onClick={onOpen}
        />
        <RoundButton icon={CloseIcon} label="Close" onClick={onClose} />
      </div>
      {onToggle && (
        <div
          className={`pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 ${SHOWN}`}
        >
          <RoundButton
            icon={playing ? PauseIcon : PlayIcon}
            label={playing ? 'Pause' : 'Play'}
            onClick={onToggle}
            className="h-12 w-12 !rounded-full"
          />
        </div>
      )}
      <div className="pointer-events-none absolute bottom-3 right-3 z-30">
        {onNext && <Next ended={ended} onPlay={onNext} />}
        {!onNext && skip && (
          <button
            type="button"
            onClick={skip.onSkip}
            className="btn btn-primary pointer-events-auto h-9 px-3.5 text-sm"
          >
            Skip {skip.kind}
          </button>
        )}
      </div>
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 z-30 h-[3px] bg-ink/25"
      >
        <span
          className="block h-full origin-left bg-ink"
          style={{ transform: `scaleX(${share})` }}
        />
      </span>
    </>
  );
}
