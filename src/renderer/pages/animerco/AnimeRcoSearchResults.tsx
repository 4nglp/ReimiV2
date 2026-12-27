import { useLocation } from 'react-router-dom';
import AnimeGrid, { AnimeGridSkeleton } from '../../components/anime/AnimeGrid';
import { LoadError, Message } from '../../components/ui/States';
import { useLoad } from '../../lib/load';
import { AnimeSource, animeSources, findAnime } from '../../sources/anime';

export default function SearchPage({ source }: { source: AnimeSource }) {
  const { search } = useLocation();
  const query = new URLSearchParams(search).get('q')?.trim() ?? '';
  const { data, error, retry } = useLoad(
    query ? `results:${source}:${query}` : null,
    () => findAnime(source, query),
  );

  return (
    <div className="px-8 pb-16 pt-6">
      <h1 className="mb-8 font-heading text-3xl font-semibold">
        Results for “<bdi>{query}</bdi>”
      </h1>
      {error && <LoadError source={animeSources[source]} retry={retry} />}
      {data?.length === 0 && (
        <Message title="No results">Try a single word from the title.</Message>
      )}
      {!data && !error && <AnimeGridSkeleton count={6} />}
      {data && <AnimeGrid entries={data} />}
    </div>
  );
}
