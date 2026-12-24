import { Numbers } from '../../lib/profile';

/** From the brightest part of the bar to the darkest */
const order = [
  ['COMPLETED', 'Completed', 'bg-ink'],
  ['CURRENT', '', 'bg-ink/70'],
  ['REPEATING', 'Repeating', 'bg-ink/55'],
  ['PLANNING', 'Planning', 'bg-ink/40'],
  ['PAUSED', 'Paused', 'bg-ink/25'],
  ['DROPPED', 'Dropped', 'bg-ink/[0.14]'],
] as const;

function Side({
  title,
  current,
  numbers: { count, score, statuses, genres },
}: {
  title: string;
  /** What being in the middle of one is called */
  current: string;
  numbers: Numbers;
}) {
  const parts = order.flatMap(([status, label, tone]) => {
    const found = statuses.find((entry) => entry.status === status);
    return found?.count
      ? { label: label || current, tone, count: found.count }
      : [];
  });
  const most = Math.max(1, ...genres.map((genre) => genre.count));
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-sm tabular-nums text-muted">
          {[`${count.toLocaleString('en')} titles`, score && `average ${score}`]
            .filter(Boolean)
            .join(', ')}
        </p>
      </div>
      <div aria-hidden className="mt-4 flex h-2.5 gap-[3px]">
        {parts.map(({ label, tone, count: n }) => (
          <span
            key={label}
            className={`h-full min-w-[3px] rounded-[2px] ${tone}`}
            style={{ flexGrow: n, flexBasis: 0 }}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {parts.map(({ label, tone, count: n }) => (
          <li key={label} className="flex items-center gap-2">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-[2px] ${tone}`} />
            <span className="text-muted">{label}</span>
            <span className="tabular-nums">{n.toLocaleString('en')}</span>
          </li>
        ))}
      </ul>
      {genres.length > 0 && (
        <ul aria-label={`Most common genres, ${title}`} className="mt-7">
          {genres.map(({ genre, count: n }) => (
            <li
              key={genre}
              className="grid h-9 grid-cols-[116px_minmax(0,1fr)_40px] items-center gap-4 text-sm"
            >
              <span className="truncate">{genre}</span>
              <span aria-hidden className="h-1.5 rounded-full bg-line">
                <span
                  className="block h-full rounded-full bg-ink"
                  style={{ width: `${(n / most) * 100}%` }}
                />
              </span>
              <span className="text-end tabular-nums text-muted">{n}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Two lists side by side, or the only one that has anything on it */
export default function Statistics({
  anime,
  manga,
}: {
  anime: Numbers;
  manga: Numbers;
}) {
  if (!anime.count && !manga.count) return null;
  return (
    <section aria-label="Statistics" className="mb-14">
      <h2 className="mb-5 font-heading text-2xl font-semibold">Statistics</h2>
      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-2">
        {anime.count > 0 && (
          <Side title="Anime" current="Watching" numbers={anime} />
        )}
        {manga.count > 0 && (
          <Side title="Manga" current="Reading" numbers={manga} />
        )}
      </div>
    </section>
  );
}
