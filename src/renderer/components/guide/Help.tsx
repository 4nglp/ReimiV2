import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import showPage from './showPage';
import { offered, pageTours } from './tours';
import { BAR_BUTTON } from '../ui/Bar';
import { helping, pageKind, startTour, touring } from '../../lib/guide';
import { welcome } from '../../lib/welcome';

/** Mounted once: `?` opens what the button does, or shows a player's controls */
export function useHelpKey() {
  const { pathname } = useLocation();
  const kind = pageKind(pathname);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!['?', '؟'].includes(e.key) || e.ctrlKey || e.altKey) return;
      const isTaken =
        (e.target as Element).closest?.(
          'input, textarea, select, [contenteditable]',
        ) || document.querySelector('dialog[open]');
      if (isTaken || touring.get() || welcome.get() || kind === 'none') return;
      e.preventDefault();
      // They take the whole window, so there is no button to open it from.
      if (kind === 'reader' || kind === 'player') {
        showPage(pathname);
      } else helping.set(!helping.get());
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname, kind]);
}

/** The ? in the top bar: what is on this page, and what one can do here */
export default function Help() {
  const open = helping.use();
  const { pathname } = useLocation();
  const kind = pageKind(pathname);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => helping.set(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    box.current?.querySelector<HTMLElement>('[role="dialog"] button')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) helping.set(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // It would go back a page.
      e.preventDefault();
      helping.set(false);
      box.current?.querySelector('button')?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const related = offered().filter(({ pages }) => pages.includes(kind));
  const row =
    'flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-start text-[15px] leading-5 transition-colors duration-150 hover:bg-ink/10 -outline-offset-2';
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        data-menu
        data-tour="help"
        aria-label="Help"
        title="Help (?)"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => helping.set(!open)}
        className={`${BAR_BUTTON} text-xl font-semibold`}
      >
        ?
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Help"
          className="pop float absolute end-0 top-full z-40 mt-2 max-h-[calc(100vh-88px)] w-[320px] origin-top-right overflow-y-auto overscroll-contain rounded-[14px] p-1.5"
        >
          {pageTours[kind] && (
            <button
              type="button"
              className="btn btn-primary mb-1.5 w-full"
              onClick={() => showPage(pathname)}
            >
              Show me this page
            </button>
          )}
          {related.length > 0 && (
            <>
              <h2 className="px-3 pb-1 pt-2 text-[13px] text-muted">
                Show me how to
              </h2>
              <ul>
                {related.map(({ id, title, steps }) => (
                  <li key={id}>
                    <button
                      type="button"
                      className={row}
                      onClick={() => startTour(id, steps)}
                    >
                      {title}
                    </button>
                  </li>
                ))}
              </ul>
              <hr className="mx-3 my-1.5 border-t border-ink/10" />
            </>
          )}
          <Link
            to="/settings?to=guide"
            className={row}
            onClick={() => helping.set(false)}
          >
            Open the guide
          </Link>
        </div>
      )}
    </div>
  );
}
