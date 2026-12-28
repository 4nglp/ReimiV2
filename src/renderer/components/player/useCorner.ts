import {
  MouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import { nearest, place } from '../../lib/mini';

/** Less than this is a click that shook. */
const MOVED = 6;

type Spot = { x: number; y: number; width: number };

/** Lets it glide from where it was to where it is now */
function glide(el: HTMLElement, from: Spot) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const to = el.getBoundingClientRect();
  el.animate(
    [
      {
        transformOrigin: '0 0',
        transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width})`,
      },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
  );
}

/** Keeps the small player in a corner, and lets it be dragged to another */
export default function useCorner(
  ref: RefObject<HTMLDivElement>,
  active: boolean,
) {
  const at = place.use();
  const dragged = useRef(false);
  /** Ends a drag that goes on when the player is closed or opened */
  const stop = useRef(() => {});
  const before = useRef<Spot | null>(null);

  // It shrinks out of the whole window.
  useLayoutEffect(() => {
    if (active && before.current && ref.current) {
      glide(ref.current, before.current);
    }
    before.current = active ? null : { x: 0, y: 0, width: window.innerWidth };
  }, [active, ref]);

  useEffect(() => () => stop.current(), [active]);

  const onPointerDown = (down: ReactPointerEvent) => {
    const el = ref.current;
    if (down.button !== 0 || !el) return;
    dragged.current = false;

    // On the window, as a quick one is out of the player at the first move.
    const onMove = (e: PointerEvent) => {
      const x = e.clientX - down.clientX;
      const y = e.clientY - down.clientY;
      if (!dragged.current) {
        if (Math.hypot(x, y) < MOVED) return;
        dragged.current = true;
        el.setPointerCapture(down.pointerId);
      }
      el.style.transform = `translate(${x}px, ${y}px)`;
    };
    const end = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      stop.current = () => {};
      if (!dragged.current) return;
      const from = el.getBoundingClientRect();
      const space = el.parentElement?.getBoundingClientRect();
      el.style.transform = '';
      if (space) {
        const to = nearest(
          from.x + from.width / 2 - space.x,
          from.y + from.height / 2 - space.y,
          space.width,
          space.height,
        );
        place.set(to);
        // Once it is in its corner
        requestAnimationFrame(() => el.isConnected && glide(el, from));
      }
      // The click that ends it comes before this, if there is one.
      setTimeout(() => {
        dragged.current = false;
      });
    };
    stop.current = end;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  return {
    at,
    /** For a key, as nothing else those do moves either */
    stayStill: () => {
      before.current = null;
    },
    handlers: active
      ? {
          onPointerDown,
          onClickCapture: (e: MouseEvent) => {
            if (!dragged.current) return;
            e.stopPropagation();
            e.preventDefault();
          },
        }
      : {},
  };
}
