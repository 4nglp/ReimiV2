import {
  DragEvent,
  KeyboardEvent,
  RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import { moveCategory, orderCategories } from '../../lib/categories';
import createSignal from '../../lib/signal';
import { categories } from '../../lib/store';

/** How long the others take to make room; nothing moves again until then */
const SLIDE = 200;

/** The category being dragged, and the order it would leave them in */
const sorting = createSignal<{ name: string; order: string[] } | null>(null);
let settledAt = 0;
/** Let go, and not cancelled with Escape */
let dropped = false;

/** In the order they are being dragged into, everywhere at once */
export function useCategoryNames() {
  const saved = categories.use();
  return sorting.use()?.order ?? saved;
}

/** Slides them to their new places. Each has a `data-category`. */
export function useSlide(list: RefObject<HTMLElement>, names: string[]) {
  const places = useRef(new Map<string, { x: number; y: number }>());
  const key = names.join('\n');
  useLayoutEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, { x: number; y: number }>();
    list.current
      ?.querySelectorAll<HTMLElement>('[data-category]')
      .forEach((el) => {
        const name = el.dataset.category!;
        const at = { x: el.offsetLeft, y: el.offsetTop };
        const before = places.current.get(name);
        next.set(name, at);
        if (!before || still || (before.x === at.x && before.y === at.y)) {
          return;
        }
        el.animate(
          [
            {
              transform: `translate(${before.x - at.x}px, ${before.y - at.y}px)`,
            },
            { transform: 'none' },
          ],
          { duration: SLIDE, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        );
      });
    places.current = next;
  }, [key, list]);
}

/** Lets it go anywhere on the page, which keeps the order as it is shown */
function useDropAnywhere(active: boolean) {
  useEffect(() => {
    if (!active) return undefined;
    const accept = (e: globalThis.DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    };
    const drop = (e: globalThis.DragEvent) => {
      e.preventDefault();
      dropped = true;
    };
    document.addEventListener('dragover', accept);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragover', accept);
      document.removeEventListener('drop', drop);
    };
  }, [active]);
}

/** For the element around a category, in a list along this axis */
export default function useSort(name: string, axis: 'x' | 'y') {
  const current = sorting.use();
  const moving = current?.name === name;
  useDropAnywhere(moving);

  return {
    moving,
    sortProps: {
      'data-category': name,
      draggable: true,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', name);
        const box = e.currentTarget.getBoundingClientRect();
        e.dataTransfer.setDragImage(
          e.currentTarget,
          e.clientX - box.left,
          e.clientY - box.top,
        );
        dropped = false;
        // Changing the page while it starts would end it again.
        setTimeout(() => sorting.set({ name, order: categories.get() }));
      },
      onDragOver: (e: DragEvent<HTMLElement>) => {
        if (!current || moving || Date.now() < settledAt) return;
        const { order } = current;
        const from = order.indexOf(current.name);
        const to = order.indexOf(name);
        const box = e.currentTarget.getBoundingClientRect();
        const past =
          axis === 'x'
            ? e.clientX > box.left + box.width / 2
            : e.clientY > box.top + box.height / 2;
        // Halfway over it, or they would keep changing places.
        if (from < 0 || to < 0 || past !== from < to) return;
        const next = order.filter((other) => other !== current.name);
        next.splice(to, 0, current.name);
        settledAt = Date.now() + SLIDE;
        sorting.set({ ...current, order: next });
      },
      onDragEnd: () => {
        const last = sorting.get();
        if (last && dropped) orderCategories(last.order);
        sorting.set(null);
      },
      onKeyDown: (e: KeyboardEvent) => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[e.key] as 1 | -1 | undefined;
        if (!e.altKey || !step) return;
        e.preventDefault();
        moveCategory(name, step);
      },
    },
  };
}
