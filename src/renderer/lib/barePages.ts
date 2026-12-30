import { useEffect, useState } from 'react';
import { LoadedPage } from './chapterImages';

/** It is looked at this small, which is enough to tell */
const SIDE = 32;
/** With more than this of one tone, there is nothing to see on it */
const BARE = 0.88;
const TONES = 16;

/** Whether nearly all of a picture is one tone. `pixels` are RGBA. */
export function isBare(pixels: ArrayLike<number>) {
  const counts = new Array<number>(TONES).fill(0);
  const total = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const light = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
    counts[Math.min(TONES - 1, Math.floor((light / 256) * TONES))] += 1;
  }
  return Math.max(...counts) / total > BARE;
}

async function look(src: string) {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = SIDE;
    canvas.height = SIDE;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(img, 0, 0, SIDE, SIDE);
    return isBare(context.getImageData(0, 0, SIDE, SIDE).data);
  } catch {
    // Shown as it is, then
    return false;
  }
}

/** Without the empty pages and the credits; nothing until that is known */
export function useDrawnPages(pages?: LoadedPage[]) {
  const [seen, setSeen] = useState<{ of?: string; drawn?: LoadedPage[] }>({});
  const key = pages?.map(({ src }) => src).join(' ');
  useEffect(() => {
    if (!pages) return undefined;
    let active = true;
    const run = async () => {
      const bare = await Promise.all(pages.map(({ src }) => look(src)));
      if (!active) return;
      setSeen({ of: key, drawn: pages.filter((_, n) => !bare[n]) });
    };
    run();
    return () => {
      active = false;
    };
    // The pages are the same while their addresses are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return pages && seen.of === key ? seen.drawn : undefined;
}
