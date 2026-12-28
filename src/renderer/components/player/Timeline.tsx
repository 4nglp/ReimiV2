import { PointerEvent, useEffect, useRef, useState } from 'react';
import Video from './Video';
import { Skip } from '../../lib/skipTimes';
import { playTime } from '../../lib/watching';

const PREVIEW_WIDTH = 224;

const names = { intro: 'Intro', credits: 'Credits', recap: 'Recap' };

/**
 * The picture at a moment of the video, from a second copy that only jumps
 * around. Until it gets there the last picture stays.
 */
function Frame({ src, at }: { src: string; at: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const wanted = useRef(at);
  wanted.current = at;
  const [shown, setShown] = useState(false);

  // One jump at a time: the pointer passes many moments on its way.
  const jump = () => {
    const el = video.current;
    if (!el || el.seeking || el.readyState < 1) return;
    if (Math.abs(el.currentTime - wanted.current) > 1) {
      el.currentTime = wanted.current;
    }
  };
  useEffect(jump, [at]);

  return (
    <Video
      ref={video}
      src={src}
      preview
      muted
      preload="metadata"
      onLoadedMetadata={jump}
      onSeeked={() => {
        setShown(true);
        jump();
      }}
      className={`h-full w-full object-cover transition-opacity duration-150 ${shown ? '' : 'opacity-0'}`}
    />
  );
}

export default function Timeline({
  src,
  time,
  duration,
  buffered,
  skips,
  onSeek,
}: {
  src: string;
  time: number;
  duration: number;
  /** How far it has been downloaded, in seconds */
  buffered: number;
  skips: Skip[];
  onSeek: (time: number) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  /** The preview's video is only asked for once it is needed */
  const [wanted, setWanted] = useState(false);

  const timeAt = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - box.left) / box.width;
    return Math.min(1, Math.max(0, share)) * duration;
  };
  const percent = (seconds: number) => `${(seconds / duration) * 100}%`;

  // While dragging, the video waits: only the preview follows the pointer.
  const shown = dragging && hovered !== null ? hovered : time;
  const part = skips.find(
    ({ start, end }) => hovered !== null && hovered >= start && hovered < end,
  );

  return (
    <div
      data-tour="bar-time"
      className="group/line relative flex h-6 cursor-pointer touch-none items-center rounded focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink [&:not(:has(:focus-visible))]:outline-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        setHovered(timeAt(e));
      }}
      onPointerMove={(e) => {
        setWanted(true);
        setHovered(timeAt(e));
      }}
      onPointerUp={(e) => {
        if (!dragging) return;
        setDragging(false);
        onSeek(timeAt(e));
      }}
      onPointerCancel={() => setDragging(false)}
      onPointerLeave={() => {
        if (!dragging) setHovered(null);
      }}
    >
      <div
        aria-hidden
        className={`motion-move relative h-1.5 w-full overflow-hidden rounded-full bg-ink/25 transition-transform duration-150 ease-out group-hover/line:scale-y-[1.34] ${dragging ? 'scale-y-[1.34]' : ''}`}
      >
        <span
          className="absolute inset-y-0 left-0 bg-ink/25"
          style={{ width: percent(buffered) }}
        />
        {hovered !== null && (
          <span
            className="absolute inset-y-0 left-0 bg-ink/25"
            style={{ width: percent(hovered) }}
          />
        )}
        <span
          className="absolute inset-y-0 left-0 bg-ink"
          style={{ width: percent(shown) }}
        />
        {/* Cuts the bar where the intro and the credits begin and end */}
        {skips
          .flatMap(({ start, end }) => [start, end])
          .filter((at) => at > 1 && at < duration - 5)
          .map((at) => (
            <span
              key={at}
              className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-black"
              style={{ left: percent(at) }}
            />
          ))}
      </div>
      <span
        aria-hidden
        className={`pointer-events-none absolute h-4 w-4 -translate-x-1/2 rounded-full bg-ink transition-opacity duration-150 group-hover/line:opacity-100 ${dragging ? '' : 'opacity-0'}`}
        style={{ left: percent(shown) }}
      />

      {wanted && (
        <div
          aria-hidden
          className={`pointer-events-none absolute bottom-full mb-3 -translate-x-1/2 text-center ${hovered === null ? 'invisible' : ''}`}
          style={{
            width: PREVIEW_WIDTH,
            left: `clamp(${PREVIEW_WIDTH / 2}px, ${percent(hovered ?? 0)}, calc(100% - ${PREVIEW_WIDTH / 2}px))`,
          }}
        >
          <div className="aspect-video overflow-hidden rounded-md bg-surface shadow-[0_12px_32px_rgb(0_0_0/0.7)] ring-1 ring-ink/25">
            <Frame key={src} src={src} at={hovered ?? time} />
          </div>
          <span className="mt-2 inline-block rounded bg-paper px-2 py-0.5 text-sm font-medium tabular-nums">
            {part && (
              <span className="me-2 text-muted">{names[part.kind]}</span>
            )}
            {playTime(hovered ?? 0)}
          </span>
        </div>
      )}

      <input
        type="range"
        aria-label="Position"
        aria-valuetext={`${playTime(time)} of ${playTime(duration)}`}
        min={0}
        max={Math.floor(duration)}
        value={Math.floor(time)}
        // The player's own shortcuts move it.
        onChange={() => {}}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
      />
    </div>
  );
}
