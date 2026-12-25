import { ReactNode } from 'react';

export default function Setting({
  title,
  hint,
  start,
  children,
}: {
  title: ReactNode;
  hint: string;
  /** A picture before the title */
  start?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-20 flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      {start}
      <div className="min-w-60 flex-1 pe-4">
        <h3 className="font-medium">{title}</h3>
        <p className="mt-0.5 text-sm leading-6 text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}
