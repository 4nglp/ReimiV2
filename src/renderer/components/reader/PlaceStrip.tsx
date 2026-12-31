import { FocusEventHandler, ReactNode } from 'react';
import { BarAt, isUpright } from '../../lib/readerBar';

const EDGE = {
  bottom: 'inset-x-0 bottom-0',
  top: 'inset-x-0 top-0',
  left: 'inset-y-0 left-0',
  right: 'inset-y-0 right-0',
};

/**
 * The strip beside the page that the progress bar lives in, here and while
 * loading, with how far one is at its end. There is none when it is hidden.
 */
export default function PlaceStrip({
  at,
  active,
  now,
  of = '',
  onFocus = undefined,
  onBlur = undefined,
  children,
}: {
  at: BarAt;
  active: boolean;
  now: string;
  /** How many there are, if it isn't said in `now` */
  of?: string;
  onFocus?: FocusEventHandler;
  onBlur?: FocusEventHandler;
  children: ReactNode;
}) {
  if (at === 'hidden') return null;
  const upright = isUpright(at);
  return (
    <div
      data-bar-at={at}
      className={`absolute z-20 flex items-center bg-black ${EDGE[at]} ${upright ? 'w-10 flex-col gap-3 py-4' : 'h-6 gap-4 px-4'}`}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {children}
      <span
        dir="ltr"
        className={`text-xs tabular-nums transition-colors duration-150 ${upright ? 'min-h-9 text-center' : 'min-w-12 text-end'} ${active ? 'text-ink' : 'text-muted'}`}
      >
        {upright && of ? (
          <>
            <span className="block">{now}</span>
            <span className="mt-0.5 block border-t border-current pt-0.5">
              {of}
            </span>
          </>
        ) : (
          [now, of].filter(Boolean).join(' / ')
        )}
      </span>
    </div>
  );
}
