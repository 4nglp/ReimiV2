import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { inProgress, progress } from '../../lib/store';
import { chapterLabel } from '../../lib/text';

const MAX_ITEMS = 6;

/** Series with a chapter in progress, most recent first */
export default function ContinueReading({ source }: { source?: string }) {
  const items = inProgress(progress.use())
    .filter(([key]) => !source || key.startsWith(`${source}/`))
    .slice(0, MAX_ITEMS);

  if (items.length === 0) return null;

  return (
    <section className="mb-10">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Continue reading
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(288px,1fr))] gap-4">
        {items.map(([key, item]) => {
          const slash = key.indexOf('/');
          const from = key.slice(0, slash);
          const manga = encodeURIComponent(key.slice(slash + 1));
          const chapter = encodeURIComponent(item.chapterPath);
          return (
            <li key={key}>
              <Link
                to={`/${from}/read/${manga}/${chapter}`}
                className="group relative flex h-[136px] overflow-hidden rounded-lg bg-surface transition-colors duration-200 hover:bg-line"
              >
                <Cover
                  src={item.posterURL}
                  title={item.title}
                  eager
                  className="h-full w-24 !rounded-none [&>img]:group-hover:scale-105"
                />
                <span className="flex min-w-0 flex-1 flex-col px-3.5 pb-3.5 pt-3">
                  <bdi className="line-clamp-3 font-semibold leading-[22px]">
                    {item.title}
                  </bdi>
                  <span className="mt-auto flex justify-between gap-3 text-sm leading-5">
                    <bdi className="truncate font-medium">
                      {chapterLabel(item.chapterTitle)}
                    </bdi>
                    <span className="shrink-0 tabular-nums text-muted">
                      {item.page} / {item.total}
                    </span>
                  </span>
                  {/* Clear of the cover, which can be as white as the bar */}
                  <span
                    aria-hidden
                    className="mt-2 block h-1 shrink-0 overflow-hidden rounded-full bg-control/50"
                  >
                    <span
                      className="block h-full rounded-full bg-ink"
                      style={{ width: `${(item.page / item.total) * 100}%` }}
                    />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
