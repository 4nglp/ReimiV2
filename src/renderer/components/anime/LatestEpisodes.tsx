import { useCallback, useEffect, useRef, useState } from 'react';
import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';
import { LoadError } from '../ui/States';
import { peek, remember } from '../../lib/load';
import { getLatestEpisodes } from '../../ext/animerco';
import { Episode } from '../../ext/animerco/types';
import { englishSeason, episodeLabel, safeDecode } from '../../lib/text';
import { watchPath } from '../../lib/watching';

type Feed = { entries: Episode[]; page: number; done: boolean };

const emptyFeed: Feed = { entries: [], page: 0, done: false };

const cacheKey = 'latest:animerco';

/** The first season goes without saying */
const captionOf = ({ season, episode }: Episode) =>
  [englishSeason(season).replace(/^Season 1$/, ''), episodeLabel(episode)]
    .filter(Boolean)
    .join(', ');

export default function LatestEpisodes() {
  const [feed, setFeed] = useState<Feed>(
    () => peek<Feed>(cacheKey) ?? emptyFeed,
  );
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadMore = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      const page = feed.page + 1;
      const batch = await getLatestEpisodes(page);
      // Episodes move between pages when the site updates while scrolling.
      const seen = new Set(feed.entries.map((entry) => entry.path));
      const fresh = batch.filter((entry) => !seen.has(entry.path));
      const next = {
        entries: [...feed.entries, ...fresh],
        page,
        done: batch.length === 0,
      };
      remember(cacheKey, next);
      if (mounted.current) setFeed(next);
    } catch (err) {
      console.error(err);
      if (mounted.current) setFailed(true);
    } finally {
      busy.current = false;
    }
  }, [feed]);

  useEffect(() => {
    if (!sentinel.current || feed.done || failed) return undefined;
    // The first page can't wait for the sentinel: placeholders push it away.
    if (feed.page === 0) {
      loadMore();
      return undefined;
    }
    // A new observer reports immediately, so a short page keeps loading.
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && loadMore(),
      { root: sentinel.current.closest('main'), rootMargin: '600px' },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [loadMore, feed.done, feed.page, failed]);

  return (
    <section>
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Latest episodes
      </h2>
      <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-4">
        {feed.entries.map((entry) => (
          <EpisodeCard
            key={entry.path}
            to={watchPath('', safeDecode(entry.path))}
            opening={{ title: entry.title, pictureURL: entry.coverURL }}
            title={entry.title}
            posterURL={entry.coverURL}
            episode={captionOf(entry)}
            wide
          />
        ))}
        {!feed.done &&
          !failed &&
          Array.from({ length: feed.page === 0 ? 12 : 6 }, (_, i) => (
            <EpisodeCardSkeleton key={i} wide />
          ))}
      </div>
      {failed && <LoadError source="Animerco" retry={loadMore} />}
      <div ref={sentinel} />
    </section>
  );
}
