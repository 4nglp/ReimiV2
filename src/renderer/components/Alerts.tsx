import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import NoticeText from './NoticeText';
import { CloseIcon } from './ui/icons';
import { alerts, dismiss, isBusy, seeNotices } from '../lib/notices';
import { Notice } from '../lib/store';

const MOST = 3;
/** As long as `.alert[data-closing]` takes */
const CLOSING = 200;
/** Nobody needs to know who came online while a film was on. */
const OLD = 60_000;

/** Its line runs out unless it is pointed at, which waits */
function Alert({ notice }: { notice: Notice }) {
  const { id, path } = notice;
  const [closing, setClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = () => {
    setClosing(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => dismiss(id), CLOSING);
  };
  return (
    <li
      data-closing={closing || undefined}
      className="alert float relative flex items-center overflow-hidden rounded-[14px]"
    >
      <Link
        to={path}
        onClick={() => {
          seeNotices((one) => one.id === id);
          close();
        }}
        className="flex min-w-0 flex-1 items-center gap-3 p-3 -outline-offset-2"
      >
        <NoticeText notice={notice} />
      </Link>
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="me-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-ink hover:text-paper"
      >
        <CloseIcon aria-hidden className="h-4 w-4" />
      </button>
      <span
        aria-hidden
        onAnimationEnd={close}
        className="drain absolute inset-x-0 bottom-0 h-0.5 bg-ink"
      />
    </li>
  );
}

/** Mounted once: what just happened, at the bottom right for a moment */
export default function Alerts() {
  const all = alerts.use();
  const { pathname } = useLocation();
  const busy = isBusy(pathname);
  useEffect(() => {
    if (busy) return;
    alerts
      .get()
      .filter(({ kind, at }) => kind === 'online' && Date.now() - at > OLD)
      .forEach(({ id }) => dismiss(id));
  }, [busy]);
  return (
    <ul
      role="status"
      aria-label="Notifications"
      data-high={pathname.startsWith('/chat') || undefined}
      className="alerts fixed end-4 z-50 flex w-[340px] flex-col gap-2"
    >
      {!busy &&
        all
          .slice(0, MOST)
          .map((notice) => (
            <Alert key={`${notice.id} ${notice.at}`} notice={notice} />
          ))}
    </ul>
  );
}
