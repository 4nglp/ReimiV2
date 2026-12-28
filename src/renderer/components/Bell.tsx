import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import NoticeText from './NoticeText';
import { BAR_BUTTON } from './ui/Bar';
import { BellIcon } from './ui/icons';
import { markSeen, useNewCount } from '../lib/news';
import { dropNotices, seeNotices } from '../lib/notices';
import { notices } from '../lib/store';
import { ago } from '../lib/text';

/** What happened lately: friends, recommendations, new chapters and episodes */
export default function Bell() {
  const all = notices.use();
  const fresh = all.filter(({ seen }) => !seen);
  const count = useNewCount();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  /** Those that were new when it was opened; they still look it. */
  const [wereNew, setWereNew] = useState<Set<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  // Also what comes while it is open
  const ids = fresh.map(({ id }) => id).join('\n');
  useEffect(() => {
    if (!open || !ids) return;
    setWereNew((before) => new Set([...before, ...ids.split('\n')]));
    seeNotices();
  }, [open, ids]);
  useEffect(() => {
    if (open && count) markSeen();
  }, [open, count]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // It would go back a page.
      e.preventDefault();
      setOpen(false);
      box.current?.querySelector('button')?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        data-menu
        data-tour="bell"
        aria-label={
          fresh.length ? `Notifications, ${fresh.length} new` : 'Notifications'
        }
        title="Notifications"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) setWereNew(new Set());
          setOpen(!open);
        }}
        className={`${BAR_BUTTON} relative`}
      >
        <BellIcon aria-hidden className="h-6 w-6" />
        {fresh.length > 0 && (
          <span
            aria-hidden
            className="absolute end-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[11px] font-semibold tabular-nums leading-none text-paper"
          >
            {fresh.length > 9 ? '9+' : fresh.length}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="pop float absolute end-0 top-full z-40 mt-2 w-[380px] origin-top-right rounded-[14px] p-1.5"
        >
          <div className="flex h-10 items-center justify-between ps-3">
            <h2 className="font-semibold">Notifications</h2>
            {all.length > 0 && (
              <button
                type="button"
                onClick={() => dropNotices()}
                className="h-8 rounded-lg px-3 text-sm font-medium text-muted transition-colors duration-150 hover:bg-ink/10 hover:text-ink"
              >
                Clear
              </button>
            )}
          </div>
          {all.length ? (
            <ul className="max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain">
              {all.map((notice) => (
                <li key={notice.id}>
                  <Link
                    to={notice.path}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-lg p-2 -outline-offset-2 transition-colors duration-150 hover:bg-ink/10"
                  >
                    <NoticeText notice={notice} />
                    <span className="flex shrink-0 flex-col items-end gap-2 self-start pt-0.5 text-xs leading-4 text-muted">
                      {ago(notice.at)}
                      {wereNew.has(notice.id) && (
                        <span
                          role="img"
                          aria-label="New"
                          className="h-2 w-2 rounded-full bg-ink"
                        />
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 pb-3 pt-1 text-sm leading-6 text-muted">
              Nothing yet. Friends who come online or write to you, what they
              recommend, and new chapters and episodes of your library show up
              here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
