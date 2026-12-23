import { Link, useParams } from 'react-router-dom';
import TitlePage, { TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { getSeason } from '../../ext/animerco';
import { englishGenre, englishStatus } from '../../lib/english';
import { useLoad } from '../../lib/load';
import { episodeLabel } from '../../lib/text';

export default function Seasons() {
  const { s = '' } = useParams();
  const { data, error, retry } = useLoad(`details:animerco/seasons/${s}`, () =>
    getSeason(s),
  );

  if (error) {
    return (
      <div className="px-8">
        <LoadError source="Animerco" retry={retry} />
      </div>
    );
  }
  if (!data) return <TitlePageSkeleton />;

  return (
    <TitlePage
      item={{
        title: data.title,
        posterURL: data.posterURL,
        path: `/animerco/seasons/${s}`,
      }}
      bannerURL={data.bannerURL}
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
        {data.eps.length === 0 && (
          <p className="border-t border-line py-8 text-muted">
            No episodes have been added yet.
          </p>
        )}
        <ol className="border-t border-line">
          {data.eps.map((episode) => (
            <li key={episode.path} className="border-b border-line">
              <Link
                to={`/es/${episode.path}`}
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
