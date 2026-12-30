import { useMemo, useState } from 'react';
import EpisodeCard from './EpisodeCard';
import useMarks, { OnMark } from '../ui/useMarks';
import Segmented from '../ui/Segmented';
import { MoreIcon } from '../ui/icons';
import { Ep } from '../../ext/animerco/types';
import { Fan } from '../../lib/circle';
import { ahead, spoilerId, useHidden } from '../../lib/spoilers';
import { Watching, prefs } from '../../lib/store';
import {
  countEpisodes,
  episodeLabel,
  episodeNumber,
  safeDecode,
} from '../../lib/text';
import { upNext, watchPath } from '../../lib/watching';

/** Longer seasons are split into groups of this many */
const GROUP = 48;
/** And very long ones into larger groups, to keep those few */
const LARGE_GROUP = 100;
const VERY_LONG = 400;
/** Shorter ones are quicker to look at than to search */
const SEARCHABLE = 24;

/** `eps` come oldest first */
export default function Episodes({
  eps,
  title,
  coverURL,
  series,
  names = {},
  saved,
  fansAt,
  onMark,
}: {
  eps: Ep[];
  /** Of the season */
  title: string;
  coverURL: string;
  /** The page this is on */
  series: string;
  /** Known names, by episode number */
  names?: Record<string, string>;
  saved?: Watching;
  /** Those one follows who are on an episode, by its label */
  fansAt: (label: string) => Fan[];
  onMark: OnMark;
}) {
  const { episodeOrder } = prefs.use();
  const [filter, setFilter] = useState('');
  const wanted = filter.replace(/\D/g, '');

  const rows = useMemo(
    () =>
      eps.map((ep) => {
        const label = episodeLabel(ep.title);
        return {
          ...ep,
          label,
          key: safeDecode(ep.path),
          number: episodeNumber(label),
        };
      }),
    [eps],
  );
  const ordered = useMemo(
    () => (episodeOrder === 'newest' ? [...rows].reverse() : rows),
    [rows, episodeOrder],
  );
  const watched = new Set(saved?.watched);
  const { rowProps, isPicked, picking, openAll, allOpen, overlays } = useMarks({
    rows,
    done: watched,
    words: { one: 'episode', many: 'episodes', state: 'watched' },
    onMark,
  });
  const watchedCount = rows.filter(({ key }) => watched.has(key)).length;
  const next = saved && upNext(saved);
  const isHidden = useHidden();
  const toCome = ahead(
    rows.map(({ key }) => key),
    watched,
    saved?.path,
  );

  const size = eps.length > VERY_LONG ? LARGE_GROUP : GROUP;
  const groups = Array.from(
    { length: Math.ceil(ordered.length / size) },
    (_, i) => ordered.slice(i * size, (i + 1) * size),
  );
  // Opens where it was left.
  const [group, setGroup] = useState(() =>
    Math.max(
      0,
      groups.findIndex((part) => part.some(({ key }) => key === next?.path)),
    ),
  );
  const visible = wanted
    ? ordered
        .filter(({ number }) => number.startsWith(wanted))
        .sort((a, b) => a.number.length - b.number.length)
        .slice(0, GROUP)
    : (groups[group] ?? []);

  const badgeOf = (key: string) => {
    if (key !== next?.path) return '';
    return next.duration ? 'Watching' : 'Up next';
  };

  return (
    <section
      aria-label="Episodes"
      // Room to scroll the last ones clear of the bar
      className={`min-w-0 ${picking ? 'pb-24' : ''}`}
    >
      <div className="mb-5 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="me-auto text-2xl font-bold">
          {countEpisodes(eps.length)}
          {watchedCount > 0 && (
            <span className="ms-3 text-base font-normal text-muted">
              {watchedCount} watched
            </span>
          )}
        </h2>
        {rows.length > SEARCHABLE && (
          <div className="find relative">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Find an episode"
              placeholder="Episode number"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || !filter) return;
                // Otherwise Escape also leaves the page.
                e.preventDefault();
                setFilter('');
              }}
              className="h-11 w-48 rounded-lg bg-surface px-4 text-[15px] outline-none placeholder:text-muted"
            />
          </div>
        )}
        {rows.length > 1 && (
          <Segmented
            label="Order"
            value={episodeOrder}
            onChange={(order) => {
              prefs.update((all) => ({ ...all, episodeOrder: order }));
              setGroup(0);
            }}
            options={[
              { value: 'oldest', label: 'Oldest' },
              { value: 'newest', label: 'Newest' },
            ]}
          />
        )}
        {rows.length > 1 && (
          <button
            type="button"
            data-menu
            data-tour="mark"
            aria-label="Mark episodes"
            title="Mark episodes"
            aria-haspopup="menu"
            aria-expanded={allOpen}
            onClick={openAll}
            className="btn btn-quiet btn-icon -ms-2"
          >
            <MoreIcon aria-hidden className="h-5 w-5" />
          </button>
        )}
      </div>

      {groups.length > 1 && !wanted && (
        <div
          role="group"
          aria-label="Episode range"
          className="-mx-3 mb-4 flex flex-wrap"
        >
          {groups.map((part, i) => (
            <button
              key={part[0].key}
              type="button"
              aria-pressed={i === group}
              onClick={() => setGroup(i)}
              className={`h-10 rounded-lg px-3 text-sm tabular-nums transition-colors ${
                i === group
                  ? 'font-semibold text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {part[0].number || part[0].label} –{' '}
              {part[part.length - 1].number || part[part.length - 1].label}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="border-t border-line py-8 text-muted">
          {wanted
            ? `There is no episode ${wanted}.`
            : 'No episodes have been added yet.'}
        </p>
      ) : (
        <ol className="grid grid-cols-2 gap-x-5 gap-y-7 lg:grid-cols-3">
          {visible.map((ep) => {
            const current = next?.path === ep.key ? next : undefined;
            return (
              <li
                key={ep.key}
                data-tour="episode"
                className={`rounded-md transition-shadow duration-150 ${isPicked(ep.key) ? 'shadow-[0_0_0_6px_rgb(var(--line)),0_0_0_8px_rgb(var(--ink))]' : ''}`}
                // eslint-disable-next-line react/jsx-props-no-spreading
                {...rowProps(ep.key)}
              >
                <EpisodeCard
                  to={watchPath('', ep.key)}
                  opening={{
                    title,
                    coverURL,
                    pictureURL: ep.coverURL,
                    name: names[ep.number],
                    series,
                  }}
                  title={ep.label}
                  posterURL={ep.coverURL}
                  episode={names[ep.number]}
                  named
                  hidden={
                    isHidden(spoilerId('', ep.key), toCome.has(ep.key)) &&
                    spoilerId('', ep.key)
                  }
                  badge={badgeOf(ep.key)}
                  fans={fansAt(ep.label)}
                  wide
                  watched={watched.has(ep.key)}
                  share={
                    current?.duration ? current.time / current.duration : 0
                  }
                />
              </li>
            );
          })}
        </ol>
      )}
      {overlays}
    </section>
  );
}
