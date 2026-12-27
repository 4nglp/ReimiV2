import { Navigate, useParams } from 'react-router-dom';
import AnimeGrid, { AnimeGridSkeleton } from '../../components/anime/AnimeGrid';
import { LoadError, Message } from '../../components/ui/States';
import { useLoad } from '../../lib/load';
import { animeSources, getSeasonsOf } from '../../sources/anime';

/** The seasons of a series on Shahiid; with only one, that one's page */
export default function SeriesPage() {
  const { a = '' } = useParams();
  const { data, error, retry } = useLoad(`seasons of:${a}`, () =>
    getSeasonsOf(a),
  );
  if (data?.seasons.length === 1) {
    return <Navigate to={data.seasons[0].to} replace />;
  }
  return (
    <div className="px-8 pb-16 pt-6">
      {data && (
        <h1 className="mb-8 font-heading text-3xl font-semibold">
          <bdi>{data.title}</bdi>
        </h1>
      )}
      {error && <LoadError source={animeSources.shahiid} retry={retry} />}
      {data?.seasons.length === 0 && (
        <Message title="Nothing to watch yet">
          Shahiid has no seasons of it.
        </Message>
      )}
      {!data && !error && <AnimeGridSkeleton count={6} />}
      {data && <AnimeGrid entries={data.seasons} />}
    </div>
  );
}
