import { useState } from 'react';

/** Logos are measured on a copy this wide and high */
const SAMPLE = 64;
/** Out of 255; darker ones can't be read on a dark picture */
const DARK = 70;

/** Whether it is mostly black, and how much of its left side is empty */
function measure(img: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const context = canvas.getContext('2d');
  if (!context) return { dark: false, empty: 0 };
  context.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  const { data } = context.getImageData(0, 0, SAMPLE, SAMPLE);
  let light = 0;
  let seen = 0;
  let left = SAMPLE;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    light += Math.max(data[i], data[i + 1], data[i + 2]) * alpha;
    seen += alpha;
    if (alpha > 60) left = Math.min(left, (i / 4) % SAMPLE);
  }
  return seen
    ? { dark: light / seen < DARK, empty: left / SAMPLE }
    : { dark: false, empty: 0 };
}

/** The title as it is drawn on the show, or written where there is no logo */
export default function TitleLogo({
  title,
  src,
}: {
  title: string;
  src?: string;
}) {
  const [loaded, setLoaded] = useState<{
    src?: string;
    dark: boolean;
    empty: number;
  }>();
  const [failed, setFailed] = useState<string>();

  if (!src || failed === src) {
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
        onError={() => setFailed(src)}
        // In line with what is under it
        style={{ transform: `translateX(${(loaded?.empty ?? 0) * -100}%)` }}
        className={`h-[132px] max-w-[min(100%,400px)] object-contain object-left-bottom drop-shadow-[0_2px_12px_rgb(0_0_0/0.6)] transition-opacity duration-300 ease-out ${loaded?.src === src ? '' : 'opacity-0'} ${loaded?.dark ? 'brightness-0 invert' : ''}`}
      />
    </h2>
  );
}
