import { useLayoutEffect, useRef, useState } from 'react';

type SegmentedProps<T extends string | number> = {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
};

/**
 * The selected side is a second, inverted copy of the labels clipped to one
 * option, so the thumb and the text color change along the same moving edge.
 */
export default function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<T>) {
  const group = useRef<HTMLDivElement>(null);
  const [clip, setClip] = useState('');

  useLayoutEffect(() => {
    const el = group.current;
    if (!el) return undefined;
    const measure = () => {
      const active = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!active) return;
      const right = el.clientWidth - active.offsetLeft - active.offsetWidth;
      setClip(`inset(4px ${right}px 4px ${active.offsetLeft}px round 5px)`);
    };
    measure();
    // The widths change when the font arrives.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div
      ref={group}
      role="group"
      aria-label={label}
      className="relative inline-flex h-11 shrink-0 rounded-lg bg-surface p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="h-9 rounded px-4 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          {option.label}
        </button>
      ))}
      {clip && (
        <div
          aria-hidden
          className="motion-move pointer-events-none absolute inset-0 flex bg-ink p-1 text-paper transition-[clip-path] duration-[250ms] ease-in-out"
          style={{ clipPath: clip }}
        >
          {options.map((option) => (
            <span
              key={option.value}
              className="flex h-9 items-center px-4 text-sm font-medium"
            >
              {option.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
