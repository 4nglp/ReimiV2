import { RefObject, useLayoutEffect, useRef } from 'react';

const IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
/** Rows that arrive one after another; the rest are below the fold */
const STAGGERED = 16;

/**
 * Animates a list whose rows were just rearranged. Call the returned function
 * right before changing the order. Rows still nearby travel to their new
 * place; the others arrive from the side the list is moving towards.
 */
export default function useReorder(
  list: RefObject<HTMLElement>,
  version: string,
) {
  const pending = useRef<{ from: 1 | -1; tops: Map<string, number> } | null>(
    null,
  );

  useLayoutEffect(() => {
    const change = pending.current;
    pending.current = null;
    if (!change || !list.current) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rows = Array.from(list.current.children) as HTMLElement[];
    const tops = rows.map((row) => row.getBoundingClientRect().top);
    let arrived = 0;
    rows.forEach((row, i) => {
      if (tops[i] > window.innerHeight) return;
      const before = change.tops.get(row.dataset.key ?? '');
      const distance = before === undefined ? Infinity : before - tops[i];
      if (still) {
        row.animate([{ opacity: 0 }, {}], 200);
      } else if (Math.abs(distance) < window.innerHeight) {
        row.animate([{ transform: `translateY(${distance}px)` }, {}], {
          duration: 450,
          easing: IN_OUT,
        });
      } else if (tops[i] > 0 && arrived < STAGGERED) {
        row.animate(
          [{ opacity: 0, transform: `translateY(${change.from * 28}px)` }, {}],
          {
            duration: 380,
            delay: arrived * 22,
            easing: OUT,
            fill: 'backwards',
          },
        );
        arrived += 1;
      }
    });
  }, [list, version]);

  return (from: 1 | -1) => {
    const rows = Array.from(list.current?.children ?? []) as HTMLElement[];
    pending.current = {
      from,
      tops: new Map(
        rows.map((row) => [
          row.dataset.key ?? '',
          row.getBoundingClientRect().top,
        ]),
      ),
    };
  };
}
