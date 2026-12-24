import { InputHTMLAttributes, RefObject, forwardRef, useEffect } from 'react';
import { CloseIcon, SearchIcon } from './icons';

/** `/` goes to the search field from anywhere on the page */
export function useSlash(input: RefObject<HTMLInputElement>) {
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.code === 'Slash' &&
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
  }
>(function SearchField({ onClear, ...props }, ref) {
  const filled = !!onClear && !!props.value;
  return (
    <div className="relative">
      <input
        ref={ref}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
        className="field peer h-10 w-full bg-surface/90 pe-12 ps-11"
      />
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted transition-colors duration-150 peer-focus:text-ink"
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
