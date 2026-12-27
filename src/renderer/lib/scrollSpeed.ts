import { RefObject, useEffect } from 'react';
import { Prefs, prefs } from './store';

/** What a turn of the wheel or a press of a key is multiplied by */
const FACTORS: Record<Prefs['scrollSpeed'], number> = {
  slow: 0.5,
  medium: 1,
  fast: 2,
};
export const scrollFactor = () => FACTORS[prefs.get().scrollSpeed] ?? 1;

export const SCROLL_SPEEDS: { value: Prefs['scrollSpeed']; label: string }[] = [
  { value: 'slow', label: 'Slow' },
  { value: 'medium', label: 'Medium' },
  { value: 'fast', label: 'Fast' },
];

/** A mouse sends this much at once, a touchpad many times less. */
const NOTCH = 50;
/** In milliseconds: how soon most of the way is done */
const EASE = 60;

/**
 * Scrolls slower or faster than the browser does. At medium speed it leaves
 * everything to the browser.
 */
export default function useScrollSpeed(scroller: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = scroller.current!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    /** `scrollTop` is rounded, so slow movements are kept here. */
    let top = 0;
    let target = 0;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const glide = (before: number) => {
      frame = requestAnimationFrame((now) => {
        // Something else has moved it, like a jump to a page.
        if (Math.abs(el.scrollTop - top) > 2) {
          stop();
          return;
        }
        // A frame can have begun before the wheel was turned.
        const passed = Math.max(0, now - before);
        top += (target - top) * (1 - Math.exp(-passed / EASE));
        const isThere = Math.abs(target - top) < 0.5;
        if (isThere) top = target;
        el.scrollTop = top;
        if (isThere) stop();
        else glide(now);
      });
    };

    const onWheel = (e: WheelEvent) => {
      const factor = scrollFactor();
      const end = el.scrollHeight - el.clientHeight;
      const sideways = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (factor === 1 || e.ctrlKey || sideways || end <= 0) {
        stop();
        return;
      }
      e.preventDefault();
      if (Math.abs(el.scrollTop - top) > 2) stop();
      if (!frame) {
        if (Math.abs(el.scrollTop - top) > 1) top = el.scrollTop;
        target = top;
      }
      target = Math.max(0, Math.min(end, target + e.deltaY * factor));
      if (Math.abs(e.deltaY) < NOTCH || calm.matches) {
        stop();
        top = target;
        el.scrollTop = top;
      } else if (!frame) glide(performance.now());
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', stop);
    window.addEventListener('keydown', stop, true);
    return () => {
      stop();
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', stop, true);
    };
  }, [scroller]);
}
