import { getPinnedAnimes } from '../../ext/anime4up';
import { useLoad } from '../../lib/load';
import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';

export default function PinnedAnimesA4U() {
  const { data, error } = useLoad('pinned:anime4up', getPinnedAnimes);

  // If this fails the episodes below fail too, and say so once.
  if (error || data?.length === 0) return null;

  return (
    <section className="mb-10">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Featured anime
      </h2>
      <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6">
        {data
          ? data.map((anime) => (
              <EpisodeCard
                key={anime.path}
                to={`/anime4up/anime/${anime.path}`}
                title={anime.title}
                posterURL={anime.posterURL}
              />
            ))
          : Array.from({ length: 6 }, (_, i) => (
              <EpisodeCardSkeleton key={i} />
            ))}
      </div>
    </section>
  );
}
