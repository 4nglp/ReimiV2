import { Link, useParams } from 'react-router-dom';
import ReadOn from '../../components/ReadOn';
import useReadOn from '../../components/useReadOn';
import { useMoveFrom } from '../../components/MoveDialog';
import TitlePage, { TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { anilistPage } from '../../lib/anilist';
import { useLoad } from '../../lib/load';
import { resumeTime, playTime } from '../../lib/watching';
import { getMovie } from '../../sources/anime';
import { Opening } from '../../types';

export default function Movies() {
  const { a = '' } = useParams();
  const move = useMoveFrom(`/animerco/movies/${a}`);
  const { data, error, retry } = useLoad(`details:animerco/movies/${a}`, () =>
    getMovie(a),
  );

  const readOn = useReadOn(data?.id, 1);

  if (error) {
    return (
      <div className="px-8">
        <LoadError source="Animerco" retry={retry} move={move} />
      </div>
    );
  }
  if (!data) return <TitlePageSkeleton />;
  const time = resumeTime(a);
  // AniList has some films only as the season they were cut into.
  const cut = data.type === 'TV';

  return (
    <TitlePage
      item={{
        title: data.title,
        posterURL: data.posterURL,
        path: `/animerco/movies/${a}`,
      }}
      bannerURL={data.bannerURL}
      altTitle={data.altTitle}
      facts={[
        { label: 'AniList score', value: data.score },
        { label: 'Type', value: (!cut && data.type) || 'Movie' },
        { label: 'Studio', value: data.studio },
        { label: 'Released', value: data.aired },
        { label: 'Length', value: cut ? '' : data.length },
      ]}
      tags={data.genres}
      description={data.description}
      anilistURL={anilistPage('anime', data.id)}
      aside={<ReadOn readOn={readOn} />}
      action={
        <Link
          to={`/es/movies/${encodeURIComponent(a)}`}
          state={
            {
              title: data.title,
              coverURL: data.posterURL,
              pictureURL: data.bannerURL,
            } satisfies Opening
          }
          data-tour="start"
          className="btn btn-primary"
        >
          {time ? `Continue from ${playTime(time)}` : 'Watch movie'}
        </Link>
      }
    >
      {null}
    </TitlePage>
  );
}
