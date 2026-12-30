import { ReactNode } from 'react';

/**
 * A cover beside a chapter's name: how the reader opens and ends one, and how
 * the player opens an episode
 */
export default function ChapterCard({
  cover,
  above,
  heading,
  name,
  children,
}: {
  cover: ReactNode;
  /** The quiet line over the heading */
  above: ReactNode;
  heading: ReactNode;
  name?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-center gap-12 px-12">
      <div className="relative aspect-[2/3] h-[clamp(240px,52vh,520px)] shrink-0">
        {cover}
      </div>
      <div className="min-w-0 max-w-lg">
        <p className="line-clamp-2 text-lg font-medium text-muted">{above}</p>
        <h1 className="mt-2 text-5xl font-bold leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere]">
          {heading}
        </h1>
        {name && (
          <p className="mt-4 line-clamp-3 text-balance text-2xl leading-relaxed">
            <bdi>{name}</bdi>
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
