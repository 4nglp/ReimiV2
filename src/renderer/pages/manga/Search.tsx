import { useLocation, useParams } from 'react-router-dom';
import { EntryGrid, EntryGridSkeleton } from '../../components/manga/EntryCard';
import { LoadError, Message } from '../../components/ui/States';
import { useLoad } from '../../lib/load';
import { countResults } from '../../lib/text';
import { mangaSources } from '../../sources/manga';

export default function SearchPageManga() {
  const { s = '' } = useParams();
  const { search } = useLocation();
  const query = new URLSearchParams(search).get('q')?.trim() ?? '';
  const source = mangaSources[s];
  const find = source?.search;
  const { data, error, retry } = useLoad(
    find && query ? `search:${s}:${query}` : null,
    () => find!(query),
  );

  return (
    <div className="px-8 pb-16 pt-6">
      <div className="mb-8 flex items-baseline gap-4">
        <h1 className="min-w-0 font-heading text-3xl font-semibold">
          Results for “<bdi>{query}</bdi>”
        </h1>
        {!!data?.length && (
          <span className="shrink-0 text-muted">
            {countResults(data.length)}
          </span>
        )}
      </div>

      {!find && (
        <Message title="Search isn't available on this source">
          Pick another source from the sidebar and search again.
        </Message>
      )}
      {error && <LoadError source={source.name} retry={retry} />}
      {data?.length === 0 && (
        <Message title="No results">
          Try a single word from the title, or its Japanese name in English
          letters.
        </Message>
      )}
      {find && !data && !error && <EntryGridSkeleton count={12} />}
      {data && <EntryGrid key={query} entries={data} source={s} />}
    </div>
  );
}
