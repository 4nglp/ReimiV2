import { useLayoutEffect, useRef, useState } from 'react';

/** A long description, cut short until asked for */
function Synopsis({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  /** Height before a change, to move from; the text below must not jump */
  const from = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      if (!open) setLong(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, text]);

  useLayoutEffect(() => {
    const el = ref.current;
    const start = from.current;
    from.current = null;
    if (!el || start === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.animate([{ height: `${start}px` }, { height: `${el.offsetHeight}px` }], {
      duration: 250,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
    });
  }, [open]);

  return (
    <div>
      <p
        ref={ref}
        dir="auto"
        className={`overflow-hidden whitespace-pre-line text-[15px] leading-7 text-ink/85 ${open ? '' : 'line-clamp-4 xl:line-clamp-[9]'}`}
      >
        {text || 'No description available.'}
      </p>
      {(long || open) && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            from.current = ref.current?.offsetHeight ?? null;
            setOpen(!open);
          }}
          className="mt-2 rounded-sm text-sm font-semibold underline decoration-control underline-offset-4 transition-colors hover:decoration-ink"
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
}

/** What a series is about, beside its chapters or episodes */
export default function About({
  description,
  tags,
}: {
  description: string;
  tags: string[];
}) {
  return (
    <section aria-label="About">
      <Synopsis text={description} />
      {tags.length > 0 && (
        <ul aria-label="Genres" className="mt-6 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag}
              className="rounded-md border border-line px-2.5 py-1 text-[13px] font-medium"
            >
              <bdi>{tag}</bdi>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
