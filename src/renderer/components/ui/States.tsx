import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { online } from '../../lib/online';

export function Message({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex max-w-xl flex-col items-start gap-3 py-16">
      <h2 className="font-heading text-2xl font-semibold">{title}</h2>
      {children && <p className="leading-7 text-muted">{children}</p>}
      {action && <div className="mt-2 flex gap-3">{action}</div>}
    </div>
  );
}

/** Over a list from the last time, when the new one couldn't be loaded */
export function Outdated({
  source,
  retry,
}: {
  source: string;
  retry: () => void;
}) {
  return (
    <p className="mb-5 flex items-center gap-4 text-sm text-muted">
      Can&apos;t reach {source}. This is from the last time it loaded.
      <button
        type="button"
        className="font-medium text-ink underline-offset-4 hover:underline"
        onClick={retry}
      >
        Try again
      </button>
    </p>
  );
}

export function LoadError({
  source,
  retry,
  move,
}: {
  source: string;
  retry: () => void;
  /** Only where a title is, which others may have too */
  move?: () => void;
}) {
  const isOnline = online.use();
  if (!isOnline) {
    return (
      <Message
        title="This isn't downloaded"
        action={
          <Link to="/downloads" replace className="btn btn-primary">
            Go to downloads
          </Link>
        }
      >
        You&apos;re offline, so only what you downloaded opens. This loads by
        itself once you&apos;re connected again.
      </Message>
    );
  }
  return (
    <Message
      title={`Can't reach ${source}`}
      action={
        <>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Try again
          </button>
          {move && (
            <button type="button" className="btn btn-quiet" onClick={move}>
              Move to another source
            </button>
          )}
        </>
      }
    >
      Check your internet connection. If it works, the site itself is down.
    </Message>
  );
}
