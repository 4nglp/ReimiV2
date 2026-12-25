import { ReactNode } from 'react';
import { Icon } from '../ui/icons';

/** Its name on the left, and beside it what can be set, together in a frame */
export default function Section({
  title,
  logo: Logo,
  children,
}: {
  title: string;
  /** Of the app or site it is about */
  logo?: Icon;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="mt-8 grid gap-x-10 gap-y-4 lg:grid-cols-[180px_minmax(0,1fr)]"
    >
      <h2 className="flex h-7 items-center gap-3 text-lg font-semibold lg:mt-6">
        {Logo && <Logo aria-hidden className="h-6 w-6 shrink-0" />}
        {title}
      </h2>
      <div className="divide-y divide-line rounded-xl border border-line">
        {children}
      </div>
    </section>
  );
}
