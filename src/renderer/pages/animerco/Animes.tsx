import { useParams } from 'react-router-dom';
import { SeasonPage, WatchButton, toWatch } from './Season';
import EpisodeCard from '../../components/anime/EpisodeCard';
import { useMoveFrom } from '../../components/MoveDialog';
import TitlePage, { TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { anilistPage } from '../../lib/anilist';
import { useLoad } from '../../lib/load';
import { watching } from '../../lib/store';
import { countEpisodes, safeDecode } from '../../lib/text';
import { upNext } from '../../lib/watching';
import { getSeries } from '../../sources/anime';

export default function Animes() {
  const { a = '' } = useParams();
  const move = useMoveFrom(`/animerco/animes/${a}`);
  const saved = watching.use()[`animes/${safeDecode(a)}`];
  const { data, error, retry } = useLoad(`details:animerco/animes/${a}`, () =>
    getSeries(a),
  );

  if (error) {
    return (
      <div className="px-8">
        <LoadError source="Animerco" retry={retry} move={move} />
      </div>
    );
  }
  if (!data) return <TitlePageSkeleton />;
  // A list of one season would only be in the way.
  if (data.seasons.length === 1) {
    return <SeasonPage path={safeDecode(data.seasons[0].path)} />;
  }

  // The season being watched, or else the first
  const next = saved && upNext(saved).path;
  const season =
    data.seasons.find(({ eps }) =>
      eps.some(({ path }) => safeDecode(path) === next),
    ) ?? data.seasons[0];
  const { episode, going } = toWatch(season?.eps ?? [], saved);

  return (
    <TitlePage
      item={{
        title: data.title,
        posterURL: data.posterURL,
        path: `/animerco/animes/${a}`,
      }}
      bannerURL={data.bannerURL}
      altTitle={data.altTitle}
      facts={[
        { label: 'Type', value: data.type },
        { label: 'Studio', value: data.studio },
        { label: 'First aired', value: data.aired },
      ]}
      tags={data.genres}
      description={data.description}
      anilistURL={anilistPage('anime', data.id)}
      action={
        episode && (
          <WatchButton
            episode={episode}
            going={going}
            season={season.label}
            title={`${data.title} ${season.label}`}
            coverURL={season.posterURL}
            series={`/animerco/seasons/${season.path}`}
          />
        )
      }
    >
      <section aria-label="Seasons" className="min-w-0">
        <h2 className="mb-5 flex min-h-11 items-center text-2xl font-bold">
          {data.seasons.length || 'No'} seasons
        </h2>
        <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-4">
          {data.seasons.map(({ path, label, posterURL, ...about }) => (
            <EpisodeCard
              key={path}
              to={`/animerco/seasons/${path}`}
              title={label}
              posterURL={posterURL}
              episode={[
                about.aired,
                about.status !== 'Completed' && about.status,
              ]
                .filter(Boolean)
                .join(', ')}
              note={about.eps.length ? countEpisodes(about.eps.length) : ''}
              badge={going && path === season.path ? 'Watching' : ''}
            />
          ))}
        </div>
      </section>
    </TitlePage>
  );
}
