import { DragEvent, useState } from 'react';
import { sayUndo } from '../ui/Toast';
import { isIn, put } from '../../lib/categories';
import createSignal from '../../lib/signal';
import { SeriesItem, library } from '../../lib/store';

/** The title being dragged, so categories can show that they take it */
export const dragged = createSignal<SeriesItem | null>(null);

export const added = (title: string, name: string, undo: () => void) =>
  sayUndo(`${title} is in ${name}`, undo);

/** For the element around a title's card */
export function dragProps(item: SeriesItem) {
  return {
    draggable: true,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', item.title);
      // Only its cover, small, instead of the link that was grabbed
      const cover = e.currentTarget.querySelector('img');
      if (cover) {
        const ghost = cover.cloneNode() as HTMLImageElement;
        ghost.className = '';
        ghost.style.cssText =
          'position:fixed;top:-500px;left:0;width:80px;height:120px;object-fit:cover;border-radius:8px';
        document.body.append(ghost);
        e.dataTransfer.setDragImage(ghost, 40, 60);
        setTimeout(() => ghost.remove());
      }
      // Changing the page while it starts would end it again.
      setTimeout(() => dragged.set(item));
    },
    onDragEnd: () => dragged.set(null),
  };
}

/** For a category that takes titles dropped on it */
export default function useDrop(name: string) {
  const item = dragged.use();
  const [over, setOver] = useState(false);
  const takes = !!item && !isIn(item, name);
  return {
    /** A title it doesn't have yet is being dragged */
    takes,
    over: over && takes,
    dropProps: {
      onDragOver: (e: DragEvent) => {
        if (!takes) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setOver(true);
      },
      onDragLeave: (e: DragEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        dragged.set(null);
        const known = library.get().some(({ path }) => path === item?.path);
        if (item && takes && known) {
          added(item.title, name, put([item.path], name, true));
        }
      },
    },
  };
}
