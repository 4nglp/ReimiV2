import Hls from 'hls.js';
import { VideoHTMLAttributes, forwardRef, useEffect, useRef } from 'react';

const isStream = (src: string) => /\.m3u8(\?|$)/.test(src);

type VideoProps = VideoHTMLAttributes<HTMLVideoElement> & {
  src: string;
  /** Only jumps around, so it downloads no more than the picture it is at */
  preview?: boolean;
};

/**
 * A `<video>` that also plays streams, which come in pieces of a few seconds.
 * Mount with the address as `key`. If a stream stops for good, `onError` is
 * called, as it is for a file.
 */
const Video = forwardRef<HTMLVideoElement, VideoProps>(
  ({ src, preview = false, ...props }, ref) => {
    const own = useRef<HTMLVideoElement | null>(null);
    const stream = isStream(src);

    useEffect(() => {
      const el = own.current;
      if (!stream || !el) return undefined;
      const hls = new Hls(
        preview
          ? { maxBufferLength: 1, maxMaxBufferLength: 1, backBufferLength: 0 }
          : { backBufferLength: 60 },
      );
      let recovered = false;
      hls.on(Hls.Events.ERROR, (_, { fatal, type }) => {
        if (!fatal) return;
        if (type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls.recoverMediaError();
          return;
        }
        el.dispatchEvent(new Event('error'));
      });
      hls.loadSource(src);
      hls.attachMedia(el);
      return () => hls.destroy();
    }, [src, stream, preview]);

    return (
      // eslint-disable-next-line jsx-a11y/media-has-caption
      <video
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
        ref={(el) => {
          own.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        src={stream ? undefined : src}
      />
    );
  },
);
export default Video;
