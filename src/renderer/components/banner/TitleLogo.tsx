import { useState } from 'react';
import { sourcesOf } from '../../lib/pictures';

const HEIGHT = 132;
/** Logos are measured on a copy this wide and high */
const SAMPLE = 64;
/** Out of 255; darker ones can't be read on a dark picture */
const DARK = 70;

const NOTHING = { dark: false, left: 0, top: 0, bottom: 0 };

/** Whether it is mostly black, and how much of its sides is empty */
function measure(img: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const context = canvas.getContext('2d');
  if (!context) return NOTHING;
  context.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  const { data } = context.getImageData(0, 0, SAMPLE, SAMPLE);
  let light = 0;
  let seen = 0;
  let left = SAMPLE;
  let top = SAMPLE;
  let last = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    light += Math.max(data[i], data[i + 1], data[i + 2]) * alpha;
    seen += alpha;
    if (alpha > 60) {
      const row = Math.floor(i / 4 / SAMPLE);
      left = Math.min(left, (i / 4) % SAMPLE);
      top = Math.min(top, row);
      last = row;
    }
  }
  if (!last) return NOTHING;
  return {
    dark: light / seen < DARK,
    left: left / SAMPLE,
    top: top / SAMPLE,
    bottom: 1 - (last + 1) / SAMPLE,
  };
}

/** The title as it is drawn on the show, or written where there is no logo */
export default function TitleLogo({
  title,
  src: wanted,
}: {
  title: string;
  src?: string;
}) {
  const [loaded, setLoaded] = useState<{
    src?: string;
    dark: boolean;
    left: number;
    top: number;
    bottom: number;
  }>();
  const [failed, setFailed] = useState<string[]>([]);
  const src = sourcesOf(wanted).find((url) => !failed.includes(url));

  if (!src) {
    return (
      <h2
        className={`line-clamp-3 max-w-[640px] pb-1.5 font-bold leading-[1.1] tracking-[-0.02em] [overflow-wrap:anywhere] ${title.length > 36 ? 'text-4xl' : 'text-5xl'}`}
      >
        <bdi>{title}</bdi>
      </h2>
    );
  }
  return (
    <h2>
      <img
        src={src}
        alt={title}
        crossOrigin="anonymous"
        draggable={false}
        onLoad={(e) => setLoaded({ src, ...measure(e.currentTarget) })}
        onError={() => setFailed((all) => [...all, src])}
        // In line with what is around it
        style={{
          transform: `translateX(${(loaded?.left ?? 0) * -100}%)`,
          marginTop: (loaded?.top ?? 0) * -HEIGHT,
          marginBottom: (loaded?.bottom ?? 0) * -HEIGHT,
          height: HEIGHT,
        }}
        className={`max-w-[min(100%,400px)] object-contain object-left-bottom drop-shadow-[0_2px_12px_rgb(0_0_0/0.6)] transition-opacity duration-300 ease-out ${loaded?.src === src ? '' : 'opacity-0'} ${loaded?.dark ? 'brightness-0 invert' : ''}`}
      />
    </h2>
  );
}
