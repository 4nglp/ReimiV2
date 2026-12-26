import { RefObject, useEffect } from 'react';

/** Less is a click with an unsteady hand. */
const MIN_MOVE = 5;
/** What is left of the speed after a millisecond */
const FRICTION = 0.9965;
/** In pixels per millisecond: slower than this it stops */
const MIN_SPEED = 0.03;
const MAX_SPEED = 6;
/** Held still for this long before letting go: it stays there. */
const PAUSE = 60;

/** Holding the mouse button moves the page, which glides on when let go */
export default function useDragScroll(scroller: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = scroller.current!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let held: { id: number; y: number; at: number; moved: boolean } | undefined;
    let speed = 0;
    let frame = 0;
    /** `scrollTop` is rounded, which would swallow the end of a glide. */
    let top = 0;

    const stop = () => cancelAnimationFrame(frame);
    const glide = (before: number) => {
      frame = requestAnimationFrame((now) => {
        const passed = Math.max(0, now - before);
        top += speed * passed;
        speed *= FRICTION ** passed;
        el.scrollTop = top;
        // Otherwise it is at the first page or the last, or slow enough.
        const isThere = Math.abs(el.scrollTop - top) > 1;
        if (!isThere && Math.abs(speed) > MIN_SPEED) glide(now);
      });
    };

    const onDown = (e: PointerEvent) => {
      stop();
      // Fingers scroll it already, and the scrollbar is dragged itself.
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      if (e.clientX - el.getBoundingClientRect().left >= el.clientWidth) return;
      if ((e.target as Element).closest('button, a')) return;
      held = { id: e.pointerId, y: e.clientY, at: e.timeStamp, moved: false };
      speed = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id) return;
      const by = held.y - e.clientY;
      if (!held.moved) {
        if (Math.abs(by) < MIN_MOVE) return;
        held.moved = true;
        el.setPointerCapture(e.pointerId);
        el.classList.add('cursor-grabbing', 'select-none');
      }
      el.scrollTop += by;
      const passed = Math.max(1, e.timeStamp - held.at);
      // Evens out moves that come right after another
      speed = 0.6 * speed + 0.4 * (by / passed);
      held.y = e.clientY;
      held.at = e.timeStamp;
    };
    const onUp = (e: PointerEvent) => {
      const last = held;
      held = undefined;
      if (!last?.moved) return;
      el.classList.remove('cursor-grabbing', 'select-none');
      if (e.type !== 'pointerup' || calm.matches) return;
      if (e.timeStamp - last.at > PAUSE) return;
      speed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed));
      top = el.scrollTop;
      glide(performance.now());
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    // Whatever else moves the page takes over.
    el.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('keydown', stop, true);
    return () => {
      stop();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', stop);
      window.removeEventListener('keydown', stop, true);
    };
  }, [scroller]);
}
