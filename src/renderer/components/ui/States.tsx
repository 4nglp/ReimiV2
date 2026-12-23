import { ReactNode } from 'react';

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

export function LoadError({
  source,
  retry,
}: {
  source: string;
  retry: () => void;
}) {
  return (
    <Message
      title={`Can't reach ${source}`}
      action={
        <button type="button" className="btn btn-primary" onClick={retry}>
          Try again
        </button>
      }
    >
      Check your internet connection. If it works, the site itself is down.
    </Message>
  );
}
