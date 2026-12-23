import { useLocation } from 'react-router-dom';
import EpisodeCard from '../../components/anime4up/EpisodeCard';
import EpisodeCardSkeleton from '../../components/anime4up/EpisodeCardSkeleton';
import { LoadError, Message } from '../../components/ui/States';
import { getResults } from '../../ext/anime4up';
import { useLoad } from '../../lib/load';

export default function SearchPageA4U() {
  const { search } = useLocation();
  const query = new URLSearchParams(search).get('q')?.trim() ?? '';
  const { data, error, retry } = useLoad(
    query ? `search:anime4up:${query}` : null,
    () => getResults(encodeURIComponent(query)),
  );

  return (
    <div className="px-8 pb-16 pt-6">
      <h1 className="mb-8 font-heading text-3xl font-semibold">
        Results for “<bdi>{query}</bdi>”
      </h1>
      {error && <LoadError source="Anime4up" retry={retry} />}
      {data?.length === 0 && (
        <Message title="No results">Try a single word from the title.</Message>
      )}
      <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6">
        {data?.map((anime) => (
          <EpisodeCard
            key={anime.path}
            to={`/anime4up/anime/${anime.path}`}
            title={anime.title}
            posterURL={anime.posterURL}
          />
        ))}
        {!data &&
          !error &&
          Array.from({ length: 6 }, (_, i) => <EpisodeCardSkeleton key={i} />)}
      </div>
    </div>
  );
}
