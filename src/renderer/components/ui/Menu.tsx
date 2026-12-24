import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type MenuItem = {
  label: string;
  /** Said quietly under it */
  note?: string;
  onSelect: () => void;
};

type MenuProps = {
  /** Where it was opened from, in viewport coordinates */
  at: { x: number; y: number };
  items: MenuItem[];
  onClose: () => void;
};

export default function Menu({ at, items, onClose }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: at.x, top: at.y, flip: '' });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // offsetWidth, because the entrance transition scales the visual size
    const { offsetWidth: width, offsetHeight: height } = el;
    const above = at.y + height > window.innerHeight - 8;
    setPosition({
      left: Math.max(8, Math.min(at.x, window.innerWidth - width - 8)),
      top: above ? Math.max(8, at.y - height) : at.y,
      flip: above ? 'bottom left' : 'top left',
    });
    el.querySelector('button')?.focus();
  }, [at]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      style={{
        left: position.left,
        top: position.top,
        transformOrigin: position.flip,
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault();
          onClose();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const buttons = Array.from(ref.current!.querySelectorAll('button'));
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const step = e.key === 'ArrowDown' ? 1 : -1;
          buttons[(index + step + buttons.length) % buttons.length].focus();
        }
      }}
      className="pop fixed z-50 min-w-48 rounded border border-line bg-surface p-1.5 shadow-[0_16px_40px_rgb(0_0_0/0.6)]"
    >
      {items.map(({ label, note, onSelect }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onSelect();
          }}
          className="flex min-h-10 w-full flex-col justify-center rounded px-3 py-2 text-start text-sm outline-none hover:bg-line focus-visible:bg-line"
        >
          {label}
          {note && <span className="mt-0.5 text-muted">{note}</span>}
        </button>
      ))}
    </div>
  );
}
