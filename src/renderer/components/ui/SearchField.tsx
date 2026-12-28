import {
  InputHTMLAttributes,
  ReactNode,
  RefObject,
  forwardRef,
  useEffect,
} from 'react';
import { CloseIcon } from './icons';

/** `/` goes to the search field from anywhere on the page */
export function useSlash(input: RefObject<HTMLInputElement>) {
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.code === 'Slash' &&
        // That one is `?`, which opens the help.
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !target.closest('input, textarea, dialog')
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, [input]);
}

/** The field in the top bar */
export const SearchField = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    /** Adds a button that empties it */
    onClear?: () => void;
    /** Before it, as one piece with it */
    start?: ReactNode;
  }
>(function SearchField({ onClear, start, ...props }, ref) {
  const filled = !!onClear && !!props.value;
  return (
    <div className="relative flex">
      {start}
      <input
        ref={ref}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
        className={`field peer h-10 w-full min-w-0 bg-surface/90 pe-12 ps-4 ${start ? '!rounded-s-none' : ''}`}
      />
      {filled ? (
        <button
          type="button"
          aria-label="Clear"
          title="Clear (Esc)"
          onClick={onClear}
          className="absolute end-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:bg-line hover:text-ink"
        >
          <CloseIcon aria-hidden className="h-4 w-4" />
        </button>
      ) : (
        <kbd
          aria-hidden
          className="pointer-events-none absolute end-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded border border-line font-sans text-xs text-muted peer-focus:hidden"
        >
          /
        </kbd>
      )}
    </div>
  );
});
