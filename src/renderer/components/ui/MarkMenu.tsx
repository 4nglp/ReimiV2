import { MouseEvent, useCallback, useState } from 'react';
import Menu from './Menu';
import useUndo from './Toast';
import { Marked } from '../../lib/marks';

export type OnMark = (path: string, on: boolean) => Marked;

type Row = { key: string };

const others = (n: number, where: string) => {
  if (n === 0) return '';
  return n === 1 ? `and the one ${where}` : `and the ${n} ${where}`;
};

/**
 * Right click on a chapter or an episode to mark it. `rows` come oldest first,
 * `done` holds the keys of the finished ones.
 */
export default function useMarkMenu({
  rows,
  done,
  words: { one, many, state },
  onMark,
}: {
  rows: Row[];
  done: Set<string>;
  /** "chapter", "chapters", "read" */
  words: { one: string; many: string; state: string };
  onMark: OnMark;
}) {
  const [open, setOpen] = useState<{
    key: string;
    at: { x: number; y: number };
  } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const { say, toast } = useUndo();

  const openMenu = (e: MouseEvent, key: string) => {
    e.preventDefault();
    // The menu key has no pointer to open at.
    const box = (e.target as Element).getBoundingClientRect();
    const at =
      e.clientX || e.clientY
        ? { x: e.clientX, y: e.clientY }
        : { x: box.left + 24, y: box.top + 24 };
    setOpen({ key, at });
  };

  const index = open ? rows.findIndex(({ key }) => key === open.key) : -1;
  const on = !!open && !done.has(open.key);
  const along = on
    ? rows.slice(0, index).filter(({ key }) => !done.has(key)).length
    : rows.slice(index + 1).filter(({ key }) => done.has(key)).length;
  const verb = `Mark as ${on ? '' : 'un'}${state}`;

  const menu = (
    <>
      {open && (
        <Menu
          at={open.at}
          onClose={close}
          items={[
            {
              label: verb,
              note: others(along, on ? 'before it' : 'after it'),
              onSelect: () => {
                const { count, undo } = onMark(open.key, on);
                say(
                  `${count} ${count === 1 ? one : many} marked as ${on ? '' : 'un'}${state}`,
                  undo,
                );
              },
            },
          ]}
        />
      )}
      {toast}
    </>
  );
  return { openMenu, openKey: open?.key, menu };
}
