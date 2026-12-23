import ContinueCard, { continueGrid } from '../ContinueCard';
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
      <ul className={continueGrid}>
        {items.map(([key, item]) => {
          const slash = key.indexOf('/');
          const from = key.slice(0, slash);
          const manga = encodeURIComponent(key.slice(slash + 1));
          const chapter = encodeURIComponent(item.chapterPath);
          return (
            <li key={key}>
              <ContinueCard
                to={`/${from}/read/${manga}/${chapter}`}
                title={item.title}
                posterURL={item.posterURL}
                label={chapterLabel(item.chapterTitle)}
                position={`${item.page} / ${item.total}`}
                share={item.page / item.total}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
