import { ReactNode, useCallback } from 'react';
import { directionIn, directionOfAll } from '../../lib/novelText';
import { PAGES, Recap } from '../../lib/recap';

const toTheEnd = (box: HTMLDivElement | null) => {
  if (box) box.scrollTop = box.scrollHeight;
};

/** What was read last, after a long time away; the chapter opens from here */
export default function LastTime({
  recap: { label, pages, strip, text },
  forward,
  title,
  heading,
  name,
  action,
}: {
  recap: Recap;
  forward: 'left' | 'right';
  title?: string;
  /** "Chapter 12", the one that opens */
  heading: string;
  name?: string;
  action: ReactNode;
}) {
  // Pictures only have their height once they are drawn.
  const onLoad = useCallback((e: { currentTarget: HTMLImageElement }) => {
    toTheEnd(e.currentTarget.parentElement as HTMLDivElement);
  }, []);

  const column =
    'mx-auto min-h-0 w-full flex-1 overflow-y-auto overscroll-contain rounded-lg';
  let shown = (
    <div
      dir={forward === 'left' ? 'rtl' : 'ltr'}
      className="flex min-h-0 flex-1 items-center justify-center gap-4"
    >
      {pages
        ? pages.map(({ src }) => (
            <img
              key={src}
              src={src}
              alt=""
              draggable={false}
              className="fade-in h-full min-w-0 rounded-md object-contain"
            />
          ))
        : Array.from({ length: PAGES }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className="skeleton aspect-[2/3] h-full min-w-0 rounded-md"
            />
          ))}
    </div>
  );
  if (text) {
    const direction = directionOfAll(text);
    const side = direction === 'ltr' ? 'text-left' : 'text-right';
    shown = (
      <div ref={toTheEnd} className={`${column} max-w-[760px] pe-3`}>
        {text.map((paragraph, i) => (
          <p
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            dir={directionIn(direction, paragraph)}
            className={`mb-4 text-lg leading-[2] text-ink/85 [overflow-wrap:anywhere] last:mb-0 ${side}`}
          >
            {paragraph}
          </p>
        ))}
      </div>
    );
  } else if (strip && pages) {
    shown = (
      <div ref={toTheEnd} className={`${column} max-w-[480px]`}>
        {pages.map(({ src }) => (
          <img
            key={src}
            src={src}
            alt=""
            draggable={false}
            onLoad={onLoad}
            className="block w-full"
          />
        ))}
      </div>
    );
  }

  return (
    <section
      aria-label="Where you left off"
      className="mx-auto flex h-full w-full max-w-6xl flex-col px-12 pb-8 pt-20"
    >
      <p className="mb-5 shrink-0 text-center text-muted">
        Last time
        {label && (
          <>
            , in <bdi>{label}</bdi>
          </>
        )}
      </p>
      {shown}
      <div className="mt-7 flex shrink-0 items-end justify-between gap-8">
        <div className="min-w-0">
          <p className="truncate font-medium text-muted">
            <bdi>{title}</bdi>
          </p>
          <h1 className="mt-1 truncate text-3xl font-bold leading-tight tracking-[-0.01em]">
            <bdi>{heading}</bdi>
            {name && (
              <span className="ms-4 text-lg font-normal tracking-normal">
                <bdi>{name}</bdi>
              </span>
            )}
          </h1>
        </div>
        {action}
      </div>
    </section>
  );
}
