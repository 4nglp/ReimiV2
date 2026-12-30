import {
  MouseEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import Menu, { MenuItem } from './Menu';
import { hush, sayUndo } from './Toast';
import { Marked } from '../../lib/marks';
import { prefs } from '../../lib/store';

export type OnMark = (paths: string[], on: boolean) => Marked;

type Row = { key: string; number: string };
type Words = {
  /** "chapter", "chapters" */
  one: string;
  many: string;
  /** "read" */
  state: string;
};
type Range = { from: string; to?: string };

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  /** Says whether there is one with that number */
  onChange: (number: string) => boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  return (
    <label className="flex items-center gap-2">
      {label}
      <input
        type="text"
        inputMode="decimal"
        value={draft ?? value}
        aria-invalid={wrong}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const text = e.target.value.replace(/[^\d.]/g, '');
          setDraft(text);
          setWrong(!onChange(text));
        }}
        onBlur={() => {
          setDraft(null);
          setWrong(false);
        }}
        className={`h-9 w-[72px] rounded-md border bg-paper px-2 text-center tabular-nums outline-none focus:border-spot ${wrong ? 'border-dashed border-ink/60 text-muted' : 'border-control/70'}`}
      />
    </label>
  );
}

/**
 * Marking chapters or episodes: a menu on right click, one for all of them,
 * and a range picked by clicking or typing its ends. `rows` come oldest first.
 */
export default function useMarks({
  rows,
  done,
  words: { one, many, state },
  onMark,
  other,
}: {
  rows: Row[];
  /** Keys of the finished ones */
  done: Set<string>;
  words: Words;
  onMark: OnMark;
  /** Something else that can be done with those picked, if it can */
  other?: (picked: string[]) => { label: string; run: () => void } | null;
}) {
  const [open, setOpen] = useState<{
    /** Left out for the menu of all of them */
    key?: string;
    at: { x: number; y: number };
  } | null>(null);
  const [range, setRange] = useState<Range | null>(null);
  const [hovered, setHovered] = useState('');
  const closeMenu = useCallback(() => setOpen(null), []);
  const index = useMemo(
    () => new Map(rows.map(({ key }, i) => [key, i])),
    [rows],
  );

  const count = (n: number) =>
    `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
  const named = (on: boolean) => `${on ? '' : 'un'}${state}`;
  const mark = (picked: Row[], on: boolean) => {
    const changes = picked.filter(({ key }) => done.has(key) !== on);
    if (changes.length === 0) return;
    const { count: n, undo } = onMark(
      changes.map(({ key }) => key),
      on,
    );
    sayUndo(`${count(n)} marked as ${named(on)}`, undo);
  };

  /* The range */

  // Until its end is clicked it runs to the pointer.
  const ends = range && [
    index.get(range.from) ?? 0,
    index.get(range.to ?? (hovered || range.from)) ?? 0,
  ];
  const first = ends ? Math.min(...ends) : 0;
  const final = ends ? Math.max(...ends) : -1;
  const picked = rows.slice(first, final + 1);
  const pick = (key: string) =>
    setRange((current) => (current ? { ...current, to: key } : { from: key }));
  // The bar takes the place of the last message.
  const picking = !!range;
  useEffect(() => {
    if (picking) hush();
  }, [picking]);

  const stop = () => {
    setRange(null);
    setHovered('');
  };

  useEffect(() => {
    if (!range) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Otherwise Escape also leaves the page.
      e.preventDefault();
      setRange(null);
      setHovered('');
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [range]);

  const setEnd = (end: 'from' | 'to') => (number: string) => {
    const row = rows.find((item) => item.number === number);
    if (!row) return false;
    setRange((current) =>
      current
        ? {
            // They may have been picked last to first.
            from: end === 'from' ? row.key : rows[first].key,
            to: end === 'to' ? row.key : rows[final].key,
          }
        : null,
    );
    return true;
  };

  const chooseRange = () => setRange({ from: rows[0].key, to: rows[0].key });

  /* The menus */

  const itemsOf = (): MenuItem[] => {
    const left = rows.filter(({ key }) => !done.has(key));
    const finished = rows.length - left.length;
    const all: MenuItem[] = [
      ...(left.length
        ? [
            {
              label: `Mark all as ${named(true)}`,
              note: count(left.length),
              onSelect: () => mark(rows, true),
            },
          ]
        : []),
      ...(finished
        ? [
            {
              label: `Mark all as ${named(false)}`,
              note: count(finished),
              onSelect: () => mark(rows, false),
            },
          ]
        : []),
    ];
    const at = open?.key === undefined ? -1 : (index.get(open.key) ?? -1);
    if (at < 0) {
      return [
        ...all,
        {
          label: 'Choose a range',
          separated: true,
          onSelect: chooseRange,
        },
        {
          label: `${prefs.get().hideSpoilers ? 'Show' : 'Hide'} spoilers`,
          note: 'Everywhere',
          separated: true,
          onSelect: () =>
            prefs.update((now) => ({
              ...now,
              hideSpoilers: !now.hideSpoilers,
            })),
        },
      ];
    }

    const row = rows[at];
    const on = !done.has(row.key);
    // Marking goes back from here, unmarking goes on from here.
    const along = on ? rows.slice(0, at + 1) : rows.slice(at);
    const others = on ? rows.slice(at) : rows.slice(0, at + 1);
    const changing = (part: Row[]) =>
      part.filter(({ key }) => done.has(key) !== on).length;
    const from = row.number || 'here';
    const also = other?.([row.key]);
    const upTo = `Up to ${from}`;
    const onFrom = `From ${from} on`;
    return [
      {
        heading: `Mark as ${named(on)}`,
        label: `Only this ${one}`,
        onSelect: () => mark([row], on),
      },
      ...(changing(along) > 1
        ? [
            {
              label: on ? upTo : onFrom,
              note: count(changing(along)),
              onSelect: () => mark(along, on),
            },
          ]
        : []),
      ...(changing(others) > 1
        ? [
            {
              label: on ? onFrom : upTo,
              note: count(changing(others)),
              onSelect: () => mark(others, on),
            },
          ]
        : []),
      {
        label: `From ${from} to…`,
        onSelect: () => setRange({ from: row.key }),
      },
      ...all.map((item, i) => ({ ...item, separated: i === 0 })),
      ...(also
        ? [{ label: also.label, separated: true, onSelect: also.run }]
        : []),
    ];
  };

  const capital = (word: string) => word[0].toUpperCase() + word.slice(1);
  const titleOf = (key?: string) => {
    if (key === undefined) return `All ${many}`;
    const { number = '' } = rows[index.get(key) ?? -1] ?? {};
    return `${capital(one)} ${number}`.trim();
  };
  const detailOf = (key?: string) => {
    if (key === undefined) return `${done.size} of ${rows.length} ${state}`;
    return capital(done.has(key) ? state : named(false));
  };

  const menuAt = (e: MouseEvent) => {
    e.preventDefault();
    const target = e.target as Element;
    const button = target.closest('[data-menu]')?.getBoundingClientRect();
    if (button) return { x: button.left, y: button.bottom + 8 };
    if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
    // The menu key has no pointer to open at.
    const box = target.getBoundingClientRect();
    return { x: box.left + 24, y: box.top + 24 };
  };

  const inRange = (key: string) => {
    const at = index.get(key) ?? -1;
    return !!range && at >= first && at <= final;
  };

  /** For the element of each row */
  const rowProps = (key: string) => ({
    onContextMenu: (e: MouseEvent) => setOpen({ key, at: menuAt(e) }),
    onClickCapture: (e: MouseEvent) => {
      if (!range && !e.shiftKey) return;
      // Picking, not opening
      e.preventDefault();
      e.stopPropagation();
      pick(key);
    },
    onMouseEnter: range && !range.to ? () => setHovered(key) : undefined,
  });

  const alsoPicked = range && other?.(picked.map(({ key }) => key));
  const bar =
    range &&
    createPortal(
      <div
        role="dialog"
        aria-label={`Choose ${many}`}
        className="rise-in float fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit items-center gap-4 rounded-2xl py-2.5 pe-2.5 ps-5 text-[15px]"
      >
        <NumberField
          label="From"
          value={rows[first].number}
          onChange={setEnd('from')}
        />
        <NumberField
          label="to"
          value={rows[final].number}
          onChange={setEnd('to')}
        />
        <span
          role="status"
          className="min-w-28 text-sm tabular-nums text-muted"
        >
          {count(picked.length)}
        </span>
        <span className="flex gap-2">
          {[true, false].map((on) => (
            <button
              key={named(on)}
              type="button"
              disabled={!picked.some(({ key }) => done.has(key) !== on)}
              onClick={() => {
                mark(picked, on);
                stop();
              }}
              className={`btn ${on ? 'btn-primary' : 'bg-ink/10 hover:bg-ink/20'}`}
            >
              Mark as {named(on)}
            </button>
          ))}
          {alsoPicked && (
            <button
              type="button"
              onClick={() => {
                alsoPicked.run();
                stop();
              }}
              className="btn bg-ink/10 hover:bg-ink/20"
            >
              {alsoPicked.label}
            </button>
          )}
          <button
            type="button"
            title="Cancel (Esc)"
            onClick={stop}
            className="btn px-4 text-muted hover:text-ink"
          >
            Cancel
          </button>
        </span>
      </div>,
      document.body,
    );

  const overlays: ReactNode = (
    <>
      {open && (
        <Menu
          at={open.at}
          title={titleOf(open.key)}
          detail={detailOf(open.key)}
          onClose={closeMenu}
          items={itemsOf()}
        />
      )}
      {bar}
    </>
  );

  return {
    rowProps,
    /** Highlighted: in the range, or its menu is open */
    isPicked: (key: string) => inRange(key) || open?.key === key,
    picking,
    allOpen: !!open && open.key === undefined,
    chooseRange,
    openAll: (e: MouseEvent) => setOpen({ at: menuAt(e) }),
    overlays,
  };
}
