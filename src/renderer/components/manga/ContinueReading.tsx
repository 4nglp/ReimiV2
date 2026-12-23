import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { progress } from '../../lib/store';
import { chapterLabel } from '../../lib/text';

const MAX_ITEMS = 6;

/** Series with a chapter in progress, most recent first */
export default function ContinueReading({ source }: { source?: string }) {
  const items = Object.entries(progress.use())
    .filter(([key]) => !source || key.startsWith(`${source}/`))
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ITEMS);

  if (items.length === 0) return null;

  return (
    <section className="mb-10">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Continue reading
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
        {items.map(([key, item]) => {
          const slash = key.indexOf('/');
          const from = key.slice(0, slash);
          const manga = encodeURIComponent(key.slice(slash + 1));
          const chapter = encodeURIComponent(item.chapterPath);
          return (
            <li key={key}>
              <Link
                to={`/${from}/read/${manga}/${chapter}`}
                className="group flex items-center gap-3 rounded bg-surface p-3"
              >
                <Cover
                  src={item.posterURL}
                  title={item.title}
                  eager
                  className="h-[72px] w-12"
                />
                <span className="min-w-0 flex-1">
                  <bdi className="block truncate font-semibold underline-offset-4 group-hover:underline">
                    {item.title}
                  </bdi>
                  <span className="mt-1 flex justify-between gap-3 text-sm text-muted">
                    <span className="truncate">
                      <bdi>{chapterLabel(item.chapterTitle)}</bdi>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {item.page} / {item.total}
                    </span>
                  </span>
                  <span className="mt-3 block h-1 overflow-hidden rounded-full bg-control/50">
                    <span
                      className="block h-full rounded-full bg-spot"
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
