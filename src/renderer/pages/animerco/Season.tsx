import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Episodes from '../../components/anime/Episodes';
import TitlePage, { Fact, TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { Ep } from '../../ext/animerco/types';
import { nextEpisode } from '../../lib/anilistAnime';
import { useLoad } from '../../lib/load';
import { markEpisodes, syncEpisodes } from '../../lib/marks';
import { Watching, watching } from '../../lib/store';
import { episodeLabel, safeDecode } from '../../lib/text';
import { upNext, watchPath } from '../../lib/watching';
import {
  AnimeSeason,
  animeSources,
  getSeason,
  getShahiid,
} from '../../sources/anime';
import { Opening } from '../../types';

const factsOf = (season: AnimeSeason): Fact[] => [
  { label: 'AniList score', value: season.score },
  { label: 'Type', value: season.type },
  { label: 'Studio', value: season.studio },
  { label: 'Status', value: season.status },
  { label: 'Aired', value: season.aired },
  {
    label: 'Total episodes',
    // Said by the list already once they are all out
    value: season.episodes === String(season.eps.length) ? '' : season.episodes,
  },
  { label: 'Next episode', value: nextEpisode(season.next) },
];

/** The episode to go on with, and whether that is really going on */
export function toWatch(eps: AnimeSeason['eps'], saved?: Watching) {
  const keys = eps.map(({ path }) => safeDecode(path));
  const next = saved ? keys.indexOf(upNext(saved).path) : -1;
  const watched = new Set(saved?.watched);
  if (next >= 0 && !watched.has(keys[next])) {
    return { episode: eps[next], going: true };
  }
  // New ones may have come out since the last was watched.
  const last = keys.reduce((at, key, i) => (watched.has(key) ? i : at), -1);
  return last >= 0 && eps[last + 1]
    ? { episode: eps[last + 1], going: true }
    : { episode: eps[0], going: false };
}

export function WatchButton({
  episode,
  going,
  season = '',
  title,
  coverURL,
}: {
  episode: Ep;
  going: boolean;
  /** Said too where there are several */
  season?: string;
  title: string;
  coverURL: string;
}) {
  return (
    <Link
      to={watchPath('', safeDecode(episode.path))}
      state={
        { title, coverURL, pictureURL: episode.coverURL } satisfies Opening
      }
      className="btn btn-primary"
    >
      {going ? (
        <span>
          Continue {season && `${season}, `}
          <bdi>{episodeLabel(episode.title)}</bdi>
        </span>
      ) : (
        'Start watching'
      )}
    </Link>
  );
}

/** `shahiid` says what kind of page it is there */
export function SeasonPage({
  path,
  shahiid,
}: {
  path: string;
  shahiid?: 'seasons' | 'movies';
}) {
  const { pathname } = useLocation();
  const all = watching.use();
  const { data, error, retry } = useLoad(
    shahiid
      ? `details:shahiid/${shahiid}/${path}`
      : `details:animerco/seasons/${path}`,
    () => (shahiid ? getShahiid(path, shahiid) : getSeason(path)),
  );

  const key = data?.key ?? '';
  // Episodes that came out since, and gaps from before
  useEffect(() => {
    if (data) syncEpisodes(key, data);
  }, [key, data]);

  if (error) {
    return (
      <div className="px-8">
        <LoadError
          source={animeSources[shahiid ? 'shahiid' : 'animerco']}
          retry={retry}
        />
      </div>
    );
  }
  if (!data) return <TitlePageSkeleton />;

  const saved = all[key];
  const { episode, going } = toWatch(data.eps, saved);

  return (
    <TitlePage
      item={{
        title: data.title,
        posterURL: data.posterURL,
        path: safeDecode(pathname),
      }}
      bannerURL={data.bannerURL}
      altTitle={data.altTitle}
      facts={factsOf(data)}
      tags={data.genres}
      description={data.description}
      action={
        episode && (
          <WatchButton
            episode={episode}
            going={going}
            title={data.title}
            coverURL={data.posterURL}
          />
        )
      }
    >
      {shahiid === 'movies' ? null : (
        <Episodes
          key={path}
          eps={data.eps}
          title={data.title}
          coverURL={data.posterURL}
          names={data.names}
          saved={saved}
          onMark={(picked, on) => markEpisodes(key, data, picked, on)}
        />
      )}
    </TitlePage>
  );
}

export function ShahiidPage({ kind }: { kind: 'seasons' | 'movies' }) {
  const { a = '' } = useParams();
  return <SeasonPage key={a} path={a} shahiid={kind} />;
}

export default function Seasons() {
  const { s = '' } = useParams();
  return <SeasonPage path={s} />;
}
