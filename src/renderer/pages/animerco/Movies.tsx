import { Link, useParams } from 'react-router-dom';
import TitlePage, { TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { getMovie } from '../../ext/animerco';
import { englishGenre } from '../../lib/english';
import { useLoad } from '../../lib/load';

export default function Movies() {
  const { a = '' } = useParams();
  const { data, error, retry } = useLoad(`details:animerco/movies/${a}`, () =>
    getMovie(a),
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
        path: `/animerco/movies/${a}`,
      }}
      bannerURL={data.bannerURL}
      facts={[{ label: 'Type', value: 'Movie' }]}
      tags={data.genres.map(englishGenre)}
      description={data.description}
      action={
        <Link to={`/es/movies/${a}`} className="btn btn-primary min-w-44">
          Watch movie
        </Link>
      }
    >
      {null}
    </TitlePage>
  );
}
