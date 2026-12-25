import { CSSProperties, RefObject, useEffect, useState } from 'react';
import { Cue, Look, Script, getScript } from '../../lib/subtitles';

/** A size there is that of a whole line; here it is that of the letters. */
const LETTERS = 0.88;

type Frame = { left: number; top: number; width: number; height: number };

/** Where the picture is in the player, which may leave bars beside it */
function frameOf(el: HTMLVideoElement): Frame {
  const { clientWidth: width, clientHeight: height } = el;
  const shape = el.videoWidth / el.videoHeight || 16 / 9;
  const across = Math.min(width, height * shape);
  const down = Math.min(height, width / shape);
  return {
    left: (width - across) / 2,
    top: (height - down) / 2,
    width: across,
    height: down,
  };
}

const lookOf = (look: Look, scale: number): CSSProperties => ({
  fontFamily: `"${look.font.replace(/["\\]/g, '')}", Arial, Cairo, sans-serif`,
  fontSize: look.size * LETTERS * scale,
  fontWeight: look.bold ? 700 : 400,
  fontStyle: look.italic ? 'italic' : undefined,
  textDecoration: look.underline ? 'underline' : undefined,
  letterSpacing: look.spacing * scale,
  color: look.color,
  ...(look.box
    ? { backgroundColor: look.outlineColor }
    : {
        // Half of it is under the letters.
        WebkitTextStroke: `${look.outline * 2 * scale}px ${look.outlineColor}`,
        paintOrder: 'stroke fill',
      }),
});

const sideOf = (align: number) =>
  (['left', 'center', 'right'] as const)[(align - 1) % 3];
/** 0 at the bottom, 1 in the middle, 2 at the top */
const rowOf = (align: number) => Math.floor((align - 1) / 3);

function Words({ cue, scale }: { cue: Cue; scale: number }) {
  return (
    <>
      {cue.parts.map(({ text, look }, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <span key={i} style={lookOf(look, scale)}>
          {text}
        </span>
      ))}
    </>
  );
}

/** A sign, where it is in the picture */
function Sign({
  cue,
  at,
  script,
  frame,
}: {
  cue: Cue;
  at: { x: number; y: number };
  script: Script;
  frame: Frame;
}) {
  const across = { left: '0', center: '-50%', right: '-100%' };
  const down = ['-100%', '-50%', '0'];
  return (
    <p
      dir={cue.dir}
      className="absolute w-max whitespace-pre-wrap leading-[1.14]"
      style={{
        left: (at.x / script.width) * frame.width,
        top: (at.y / script.height) * frame.height,
        maxWidth: frame.width,
        textAlign: sideOf(cue.align),
        transform: `translate(${across[sideOf(cue.align)]}, ${down[rowOf(cue.align)]}) rotate(${-cue.turn}deg)`,
        zIndex: cue.layer,
      }}
    >
      <Words cue={cue} scale={frame.height / script.height} />
    </p>
  );
}

/** What is said, line by line at one edge */
function Lines({
  cues,
  script,
  frame,
  raised,
}: {
  cues: Cue[];
  script: Script;
  frame: Frame;
  raised: boolean;
}) {
  const [{ align, layer, margins }] = cues;
  const scale = frame.height / script.height;
  const row = rowOf(align);
  const edge = margins[2] * scale;
  return (
    <div
      className={`motion-move absolute inset-0 flex transition-transform duration-200 ease-out ${row === 0 ? 'flex-col-reverse' : 'flex-col'} ${row === 1 ? 'justify-center' : ''} ${raised && row === 0 ? '-translate-y-20' : ''}`}
      style={{
        paddingLeft: (margins[0] / script.width) * frame.width,
        paddingRight: (margins[1] / script.width) * frame.width,
        [row === 0 ? 'paddingBottom' : 'paddingTop']: row === 1 ? 0 : edge,
        textAlign: sideOf(align),
        zIndex: layer,
      }}
    >
      {cues.map((cue) => (
        <p
          key={`${cue.start} ${cue.parts[0].text}`}
          dir={cue.dir}
          className="whitespace-pre-wrap leading-[1.14] [text-wrap:balance]"
          style={{ textAlign: 'inherit' }}
        >
          <Words cue={cue} scale={scale} />
        </p>
      ))}
    </div>
  );
}

/** Drawn over the video, in step with its pictures. Mount with a `key` per url */
export default function Subtitles({
  video,
  url,
  raised,
  onFail,
}: {
  video: RefObject<HTMLVideoElement>;
  url: string;
  /** Out of the way of the controls */
  raised: boolean;
  onFail: () => void;
}) {
  const [script, setScript] = useState<Script | null>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  const [frame, setFrame] = useState<Frame | null>(null);

  useEffect(() => {
    let active = true;
    getScript(url)
      .then((found) => active && setScript(found))
      .catch((error) => {
        console.error(error);
        if (active) onFail();
      });
    return () => {
      active = false;
    };
    // Said once, whoever is told
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    const el = video.current;
    if (!el || !script) return undefined;
    const measure = () => setFrame(frameOf(el));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener('loadedmetadata', measure);

    // `timeupdate` comes four times a second, which is late for words.
    let request = 0;
    let shown: Cue[] = [];
    const look = () => {
      const { currentTime: now } = el;
      const current = script.cues.filter(
        ({ start, end }) => start <= now && now < end,
      );
      if (
        current.length !== shown.length ||
        current.some((cue, i) => cue !== shown[i])
      ) {
        shown = current;
        setCues(current);
      }
      request = requestAnimationFrame(look);
    };
    look();
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      el.removeEventListener('loadedmetadata', measure);
    };
  }, [video, script]);

  if (!script || !frame) return null;

  // Only those of one layer make room for each other.
  const lines = new Map<string, Cue[]>();
  cues
    .filter(({ at }) => !at)
    .forEach((cue) => {
      const place = `${cue.layer}/${cue.align}`;
      lines.set(place, [...(lines.get(place) ?? []), cue]);
    });

  return (
    <div
      aria-hidden
      data-subtitles
      className="pointer-events-none absolute isolate z-[21]"
      style={frame}
    >
      {cues.map(
        (cue, i) =>
          cue.at && (
            <Sign
              // eslint-disable-next-line react/no-array-index-key
              key={`${cue.start} ${i}`}
              cue={cue}
              at={cue.at}
              script={script}
              frame={frame}
            />
          ),
      )}
      {[...lines].map(([place, some]) => (
        <Lines
          key={place}
          cues={some}
          script={script}
          frame={frame}
          raised={raised}
        />
      ))}
    </div>
  );
}
