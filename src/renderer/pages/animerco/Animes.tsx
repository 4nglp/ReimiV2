import { useParams } from 'react-router-dom';
import EpisodeCard from '../../components/anime/EpisodeCard';
import TitlePage, { TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { getAnimes } from '../../ext/animerco';
import { englishGenre, englishStatus } from '../../lib/english';
import { useLoad } from '../../lib/load';

export default function Animes() {
  const { a = '' } = useParams();
  const { data, error, retry } = useLoad(`details:animerco/animes/${a}`, () =>
    getAnimes(a),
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
        path: `/animerco/animes/${a}`,
      }}
      bannerURL={data.bannerURL}
      facts={[
        { label: 'Type', value: data.type },
        { label: 'Episodes', value: data.eps },
      ]}
      tags={data.genres.map(englishGenre)}
      description={data.description}
    >
      <section aria-label="Seasons" className="min-w-0">
        <h2 className="mb-3 flex min-h-11 items-center text-2xl font-bold">
          Seasons
        </h2>
        {data.seasons.length === 0 && (
          <p className="border-t border-line py-8 text-muted">
            No seasons have been added yet.
          </p>
        )}
        <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-4">
          {data.seasons.map((season) => (
            <EpisodeCard
              key={season.path}
              to={`/animerco/seasons/${season.path}`}
              title={season.title}
              posterURL={season.posterURL}
              episode={season.status && englishStatus(season.status)}
            />
          ))}
        </div>
      </section>
    </TitlePage>
  );
}
