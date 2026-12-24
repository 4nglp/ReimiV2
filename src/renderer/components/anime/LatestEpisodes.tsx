import { useCallback, useEffect, useRef, useState } from 'react';
import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';
import { LoadError } from '../ui/States';
import { peek, remember } from '../../lib/load';
import * as animerco from '../../ext/animerco';
import { Episode } from '../../ext/animerco/types';
import * as shahiid from '../../ext/shahiid';
import { englishSeason, episodeLabel, safeDecode } from '../../lib/text';
import { watchPath } from '../../lib/watching';
import { AnimeSource, animeSources } from '../../sources/anime';

type Latest = Pick<Episode, 'title' | 'path' | 'coverURL'> & {
  caption: string;
};
type Feed = { entries: Latest[]; page: number; done: boolean };

const emptyFeed: Feed = { entries: [], page: 0, done: false };

/** The first season goes without saying */
const captionOf = ({ season, episode }: Episode) =>
  [englishSeason(season).replace(/^Season 1$/, ''), episodeLabel(episode)]
    .filter(Boolean)
    .join(', ');

const latest: Record<AnimeSource, (page: number) => Promise<Latest[]>> = {
  animerco: async (page) =>
    (await animerco.getLatestEpisodes(page)).map((episode) => ({
      ...episode,
      caption: captionOf(episode),
    })),
  shahiid: async (page) =>
    (await shahiid.getLatestEpisodes(page)).map((episode) => ({
      ...episode,
      caption: episode.label,
    })),
};

export default function LatestEpisodes({ source }: { source: AnimeSource }) {
  const cacheKey = `latest:${source}`;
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
      const batch = await latest[source](page);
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
  }, [feed, cacheKey, source]);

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
            opening={{
              title: entry.title,
              // Shahiid's are covers; the card finds the picture.
              [source === 'shahiid' ? 'coverURL' : 'pictureURL']:
                entry.coverURL,
            }}
            title={entry.title}
            posterURL={entry.coverURL}
            episode={entry.caption}
            wide
          />
        ))}
        {!feed.done &&
          !failed &&
          Array.from({ length: feed.page === 0 ? 12 : 6 }, (_, i) => (
            <EpisodeCardSkeleton key={i} wide />
          ))}
      </div>
      {failed && <LoadError source={animeSources[source]} retry={loadMore} />}
      <div ref={sentinel} />
    </section>
  );
}
