import { useLocation } from 'react-router-dom';
import EpisodeCard from '../../components/anime/EpisodeCard';
import EpisodeCardSkeleton from '../../components/anime/EpisodeCardSkeleton';
import { LoadError, Message } from '../../components/ui/States';
import { getResults } from '../../ext/animerco';
import { useLoad } from '../../lib/load';

export default function SearchPage() {
  const { search } = useLocation();
  const query = new URLSearchParams(search).get('q')?.trim() ?? '';
  const { data, error, retry } = useLoad(
    query ? `search:animerco:${query}` : null,
    () => getResults(encodeURIComponent(query)),
  );

  return (
    <div className="px-8 pb-16 pt-6">
      <h1 className="mb-8 font-heading text-3xl font-semibold">
        Results for “<bdi>{query}</bdi>”
      </h1>
      {error && <LoadError source="Animerco" retry={retry} />}
      {data?.length === 0 && (
        <Message title="No results">Try a single word from the title.</Message>
      )}
      <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6">
        {data?.map((anime) => {
          const type = anime.type.trim();
          const kind = type.toLowerCase() === 'movie' ? 'movies' : 'animes';
          return (
            <EpisodeCard
              key={`${kind}/${anime.path}`}
              to={`/animerco/${kind}/${anime.path}`}
              title={anime.title}
              posterURL={anime.posterURL}
              episode={[type, anime.releaseYear.trim()]
                .filter(Boolean)
                .join(', ')}
            />
          );
        })}
        {!data &&
          !error &&
          Array.from({ length: 6 }, (_, i) => <EpisodeCardSkeleton key={i} />)}
      </div>
    </div>
  );
}
