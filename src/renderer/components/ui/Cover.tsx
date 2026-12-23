import { useCallback, useState } from 'react';
import { fallbackOf } from '../../lib/pictures';

type CoverProps = {
  src: string;
  title: string;
  className?: string;
  eager?: boolean;
};

/** A cover image that falls back to its title when the image is missing. */
export default function Cover({
  src: wanted,
  title,
  className = '',
  eager = false,
}: CoverProps) {
  const [missingSrc, setMissingSrc] = useState<string | null>(null);
  const src = (missingSrc === wanted && fallbackOf(wanted)) || wanted;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  // An image that is already here must not fade in again.
  const checkLoaded = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) setLoadedSrc(src);
    },
    [src],
  );
  const missing = !src || failedSrc === src;

  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded bg-line/60 after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:outline after:outline-1 after:-outline-offset-1 after:outline-white/10 ${className}`}
    >
      {missing ? (
        <span
          aria-hidden
          className="flex h-full items-center justify-center p-2 text-center text-xs text-muted"
        >
          <bdi className="line-clamp-4 text-center">{title}</bdi>
        </span>
      ) : (
        <img
          ref={checkLoaded}
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => setLoadedSrc(src)}
          onError={() => {
            if (src === wanted && fallbackOf(wanted)) setMissingSrc(wanted);
            else setFailedSrc(src);
          }}
          className={`motion-move h-full w-full object-cover transition-[opacity,transform] duration-300 ease-out ${loadedSrc === src ? '' : 'opacity-0'}`}
        />
      )}
    </span>
  );
}
