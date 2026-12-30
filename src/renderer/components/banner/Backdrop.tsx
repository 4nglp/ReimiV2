import { useEffect, useRef, useState } from 'react';
import { crossOriginOf, sourcesOf } from '../../lib/pictures';

type Picture = {
  src: string;
  /** Shown instead of the wide picture when there is none */
  cover?: string;
};

/** Wider than this it can't fill the banner; AniList's are 1900 by 400. */
const STRIP = 3;
/** Unless it is tall enough to be sharp there */
const TALL = 600;
const TALL_STRIP = 3.6;

const HIDDEN = 'opacity-0';
const FADE = 'transition-opacity duration-[900ms] ease-out';
const SETTLE =
  'motion-move transition-transform duration-[1400ms] ease-out object-cover w-full';

function Wide({ src, onError }: { src: string; onError: () => void }) {
  const [shape, setShape] = useState<'full' | 'strip'>();
  return (
    <div className={`absolute inset-0 bg-black ${FADE} ${shape ? '' : HIDDEN}`}>
      <img
        crossOrigin={crossOriginOf(src)}
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={({ currentTarget: img }) =>
          setShape(
            img.naturalWidth / img.naturalHeight >
              (img.naturalHeight >= TALL ? TALL_STRIP : STRIP)
              ? 'strip'
              : 'full',
          )
        }
        onError={onError}
        // Filling the page with a strip, only a corner of it would show.
        className={`${SETTLE} ${shape === 'strip' ? 'h-[62%] [mask-image:linear-gradient(black_45%,transparent)]' : 'h-full object-[50%_25%]'} ${shape ? '' : 'scale-[1.06]'}`}
      />
    </div>
  );
}

/**
 * The cover, large on the right, in a room lit by its own colors. It starts
 * below the top bar, or a name written on it would run behind the buttons.
 */
function FromCover({
  src: wanted,
  cover: large,
  glow,
}: Picture & { glow: boolean }) {
  const [src] = useState(() => sourcesOf(wanted)[0]);
  const [covers, setCovers] = useState(() => [
    ...sourcesOf(large),
    ...(large ? sourcesOf(wanted) : []),
  ]);
  const cover = covers[0];
  const [lit, setLit] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return (
    <div
      className={`absolute inset-0 bg-black ${FADE} ${lit || !glow ? '' : HIDDEN}`}
    >
      {glow && (
        <img
          crossOrigin={crossOriginOf(src)}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => setLit(true)}
          className="h-full w-full scale-125 object-cover opacity-60 blur-3xl"
        />
      )}
      {cover && (
        <div
          className={`absolute bottom-0 right-0 top-14 w-[56%] overflow-hidden [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_55%),linear-gradient(transparent,black_56px)] ${FADE} ${loaded ? '' : HIDDEN}`}
        >
          <img
            crossOrigin={crossOriginOf(cover)}
            src={cover}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setCovers((all) => all.slice(1))}
            className={`${SETTLE} h-full object-[50%_0%] ${loaded ? '' : 'scale-[1.06]'}`}
          />
        </div>
      )}
    </div>
  );
}

/** Each picture fades in over the one before it, once it is here */
export default function Backdrop({
  picture,
  src,
  cover,
  glow = true,
  onError,
}: Picture & {
  /** Wide artwork; without it `src`, the cover, colors the page */
  picture?: string;
  /** Whether the cover also lights the space around it */
  glow?: boolean;
  onError: (src: string) => void;
}) {
  const count = useRef(0);
  const [layers, setLayers] = useState<
    (Picture & { id: number; picture?: string })[]
  >([]);
  useEffect(() => {
    count.current += 1;
    const id = count.current;
    setLayers((all) => [...all.slice(-1), { id, picture, src, cover }]);
  }, [picture, src, cover]);

  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-surface">
      {layers.map((layer) =>
        layer.picture ? (
          <Wide
            key={layer.id}
            src={layer.picture}
            onError={() => onError(layer.picture!)}
          />
        ) : (
          <FromCover
            key={layer.id}
            src={layer.src}
            cover={layer.cover}
            glow={glow}
          />
        ),
      )}
    </div>
  );
}
