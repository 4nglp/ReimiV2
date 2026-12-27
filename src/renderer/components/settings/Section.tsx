import { ReactNode } from 'react';
import { Icon } from '../ui/icons';

/** Its name, and below it what can be set, together in a frame */
export default function Section({
  id,
  title,
  logo: Logo,
  children,
}: {
  /** What the list of sections and `?to=` lead to */
  id: string;
  title: string;
  /** Of the app or site it is about, over its name */
  logo?: Icon;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      data-section
      aria-label={title}
      className="scroll-mt-20 pt-10 first:pt-0"
    >
      <h2 className="mb-4 text-xl font-semibold leading-7">
        {Logo && <Logo aria-hidden className="mb-2 h-7 w-7" />}
        {title}
      </h2>
      <div className="divide-y divide-line rounded-xl border border-line">
        {children}
      </div>
    </section>
  );
}
