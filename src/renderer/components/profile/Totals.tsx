import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { KindStats, Stats } from '../../lib/stats';
import { countSeries } from '../../lib/text';

function Side({
  title,
  most,
  stats,
}: {
  title: string;
  most: string;
  stats: KindStats;
}) {
  const top = stats.most[0]?.done ?? 1;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-sm tabular-nums text-muted">
          {countSeries(stats.titles)}
          {stats.completed > 0 &&
            `, ${stats.completed.toLocaleString('en')} completed`}
        </p>
      </div>
      {stats.most.length > 0 && (
        <ol aria-label={most} className="-mx-2 mt-3">
          {stats.most.map((item) => (
            <li key={item.key}>
              <Link
                to={item.about}
                title={item.title}
                className="flex items-center gap-4 rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-surface"
              >
                <Cover
                  src={item.coverURL}
                  title=""
                  className="h-14 w-10 !rounded"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-4 text-sm">
                    <bdi className="truncate font-medium">{item.title}</bdi>
                    <span className="tabular-nums text-muted">
                      {item.done.toLocaleString('en')}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="mt-2 block h-1.5 rounded-full bg-line"
                  >
                    <span
                      className="block h-full min-w-1.5 rounded-full bg-ink"
                      style={{ width: `${(item.done / top) * 100}%` }}
                    />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** What was watched and read in Reimi, and what of it the most */
export default function Totals({ stats }: { stats: Stats }) {
  const sides = [
    { title: 'Anime', most: 'Most episodes watched', stats: stats.anime },
    { title: 'Manga', most: 'Most chapters read', stats: stats.manga },
    { title: 'Novels', most: 'Most chapters read', stats: stats.novels },
  ].filter(({ stats: { titles } }) => titles > 0);
  if (!sides.length) return null;
  const columns = ['', 'xl:grid-cols-2', 'xl:grid-cols-3'][sides.length - 1];
  return (
    <section aria-label="Statistics" className="mb-14">
      <h2
        data-tour="totals"
        className="mb-5 font-heading text-2xl font-semibold"
      >
        Statistics
      </h2>
      <div className={`grid gap-x-12 gap-y-10 ${columns}`}>
        {sides.map(({ title, most, stats: numbers }) => (
          <Side key={title} title={title} most={most} stats={numbers} />
        ))}
      </div>
    </section>
  );
}
