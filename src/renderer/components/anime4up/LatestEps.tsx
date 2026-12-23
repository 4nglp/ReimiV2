import { useCallback, useEffect, useRef, useState } from 'react';
import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';
import { LoadError } from '../ui/States';
import { peek, remember } from '../../lib/load';
import { episodeLabel } from '../../lib/text';
import { getLatestEpisodes } from '../../ext/anime4up';
import { LatestEpisode } from '../../ext/anime4up/types';

type Feed = { entries: LatestEpisode[]; page: number; done: boolean };

const emptyFeed: Feed = { entries: [], page: 0, done: false };

const cacheKey = 'latest:anime4up';

export default function LatestEpisodesA4U() {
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
      <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6">
        {feed.entries.map((entry) => (
          <EpisodeCard
            key={entry.path}
            to={`/anime4up/watch/${entry.path}`}
            title={entry.title}
            posterURL={entry.coverURL}
            episode={episodeLabel(entry.episode)}
          />
        ))}
        {!feed.done &&
          !failed &&
          Array.from({ length: feed.page === 0 ? 12 : 6 }, (_, i) => (
            <EpisodeCardSkeleton key={i} />
          ))}
      </div>
      {failed && <LoadError source="Anime4up" retry={loadMore} />}
      <div ref={sentinel} />
    </section>
  );
}
