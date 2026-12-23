import EpisodeCard from '../../components/anime/EpisodeCard';
import EpisodeCardSkeleton from '../../components/anime/EpisodeCardSkeleton';
import LatestEpisodes from '../../components/anime/LatestEps';
import { getLatestEpisodes, getPinnedAnimes } from '../../ext/animerco';
import { englishSeason } from '../../lib/text';
import { useLoad } from '../../lib/load';

const watchPath = (episode: string) => `/es/${episode}`;

export default function AnimeRco() {
  const { data, error } = useLoad('pinned:animerco', getPinnedAnimes);

  return (
    <div className="px-8 pb-16 pt-2">
      {/* If this fails the episodes below fail too, and say so once. */}
      {!error && data?.length !== 0 && (
        <section className="mb-10">
          <h2 className="mb-4 font-heading text-2xl font-semibold">
            Featured anime
          </h2>
          <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6">
            {data
              ? data
                  .slice(0, 6)
                  .map((anime) => (
                    <EpisodeCard
                      key={anime.path}
                      to={`/animerco/seasons/${anime.path}`}
                      title={anime.title}
                      posterURL={anime.posterURL}
                      episode={englishSeason(anime.season)}
                    />
                  ))
              : Array.from({ length: 6 }, (_, i) => (
                  <EpisodeCardSkeleton key={i} />
                ))}
          </div>
        </section>
      )}
      <LatestEpisodes
        source="Animerco"
        load={getLatestEpisodes}
        watchPath={watchPath}
        wide
      />
    </div>
  );
}
