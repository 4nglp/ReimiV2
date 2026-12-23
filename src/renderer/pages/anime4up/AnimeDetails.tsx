import { Link, useParams } from 'react-router-dom';
import TitlePage, { TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { getAnimeDetails } from '../../ext/anime4up';
import { englishGenre, englishStatus } from '../../lib/english';
import { useLoad } from '../../lib/load';
import { episodeLabel } from '../../lib/text';

export default function AnimeDetailsA4U() {
  const { a = '' } = useParams();
  const { data, error, retry } = useLoad(`details:anime4up/${a}`, () =>
    getAnimeDetails(a),
  );

  if (error) {
    return (
      <div className="px-8">
        <LoadError source="Anime4up" retry={retry} />
      </div>
    );
  }
  if (!data) return <TitlePageSkeleton />;

  return (
    <TitlePage
      item={{
        title: data.title,
        posterURL: data.posterURL,
        path: `/anime4up/anime/${a}`,
      }}
      facts={[
        {
          label: 'Status',
          value: data.status === 'Unknown' ? '' : englishStatus(data.status),
        },
      ]}
      tags={data.genres.map(englishGenre)}
      description={data.description}
    >
      <section aria-label="Episodes" className="min-w-0">
        <h2 className="mb-3 flex min-h-11 items-center text-2xl font-bold">
          Episodes
        </h2>
        {data.episodes.length === 0 && (
          <p className="border-t border-line py-8 text-muted">
            No episodes have been added yet.
          </p>
        )}
        <ol className="border-t border-line">
          {data.episodes.map((episode) => (
            <li key={episode.path} className="border-b border-line">
              <Link
                to={`/anime4up/watch/${episode.path}`}
                className="flex h-[52px] items-center px-4 text-[15px] font-semibold -outline-offset-2 transition-colors duration-150 hover:bg-surface"
              >
                <bdi>{episodeLabel(episode.title)}</bdi>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </TitlePage>
  );
}
