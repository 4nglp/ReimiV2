import Hls from 'hls.js';
import { VideoHTMLAttributes, forwardRef, useEffect, useRef } from 'react';
import piecesAhead from '../../lib/piecesAhead';
import { Track } from '../../lib/subtitles';
import { IN_PARALLEL } from '../../lib/videoHosts';

const isStream = (src: string) => /\.m3u8([?#]|$)/.test(src);
/** Files marked so come through `main/videoFile.ts`; the preview needs little */
const fileAt = (src: string, preview: boolean) => {
  const address = src.replace(IN_PARALLEL, '');
  return address === src || preview
    ? address
    : `reimi-video://file/?of=${encodeURIComponent(address)}`;
};
/** Enough for the preview, and here in no time */
const PREVIEW_HEIGHT = 240;

type VideoProps = VideoHTMLAttributes<HTMLVideoElement> & {
  src: string;
  /** Only jumps around, so it downloads no more than the picture it is at */
  preview?: boolean;
  /** Which of those `onAudios` told of; the stream's own choice before that */
  audio?: Track;
  onAudios?: (tracks: Track[]) => void;
};

/**
 * A `<video>` that also plays streams, which come in pieces of a few seconds.
 * Mount with the address as `key`. If a stream stops for good, `onError` is
 * called, as it is for a file.
 */
const Video = forwardRef<HTMLVideoElement, VideoProps>(
  ({ src, preview = false, audio, onAudios, ...props }, ref) => {
    const own = useRef<HTMLVideoElement | null>(null);
    const stream = isStream(src);
    const playing = useRef<Hls | null>(null);
    const tell = useRef(onAudios);
    tell.current = onAudios;

    useEffect(() => {
      const el = own.current;
      if (!el) return undefined;
      if (!stream) {
        // Otherwise a file goes on downloading after the player is closed.
        return () => {
          el.removeAttribute('src');
          el.load();
        };
      }
      const slow = src.endsWith(IN_PARALLEL);
      let hls: Hls;
      const ahead =
        slow && !preview
          ? piecesAhead(({ level, sn }) =>
              (hls.levels[level]?.details?.fragments ?? []).filter(
                (piece) => Number(piece.sn) > Number(sn),
              ),
            )
          : undefined;
      hls = new Hls({
        ...(preview
          ? { maxBufferLength: 1, maxMaxBufferLength: 1, backBufferLength: 0 }
          : { backBufferLength: 60 }),
        ...(ahead && { fLoader: ahead.Loader }),
      });
      playing.current = hls;
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, { audioTracks }) =>
        tell.current?.(
          audioTracks.map(({ name, lang = '' }) => ({ name, language: lang })),
        ),
      );
      if (slow || preview) {
        // One connection says nothing about the speed, so it isn't left to
        // hls.js to pick the quality. The preview needs no more than a little.
        hls.on(Hls.Events.MANIFEST_PARSED, (_, { levels }) => {
          const heights = levels.map(({ height }) => height);
          const best = Math.max(...heights);
          const small = Math.min(...heights.filter((h) => h >= PREVIEW_HEIGHT));
          hls.currentLevel = heights.indexOf(
            preview && Number.isFinite(small) ? small : best,
          );
        });
      }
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
      hls.loadSource(src.replace(IN_PARALLEL, ''));
      hls.attachMedia(el);
      return () => {
        playing.current = null;
        hls.destroy();
        ahead?.stop();
      };
    }, [src, stream, preview]);

    const wanted = audio && `${audio.language}/${audio.name}`;
    useEffect(() => {
      const hls = playing.current;
      if (!hls || !wanted) return;
      const at = hls.audioTracks.findIndex(
        ({ name, lang }) => `${lang}/${name}` === wanted,
      );
      if (at >= 0 && at !== hls.audioTrack) hls.audioTrack = at;
    }, [wanted]);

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
        src={stream ? undefined : fileAt(src, preview)}
      />
    );
  },
);
export default Video;
